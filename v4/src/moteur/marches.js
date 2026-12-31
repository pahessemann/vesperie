// Déplacements, engagements, combats, prises de places, soins.
import { MONDE } from './monde.js';
import { surRail } from './infrastructures.js';
import { bonus, promouvoir } from './commandement.js';
import { TRAVAUX, TEMPS, UNITES, TYPES, RESSOURCES, COMBAT, CITE, VILLAGES, LOGISTIQUE, OUVRAGES, REGLES } from './regles.js';
import { GENRES } from './genres.js';
import { hasard } from './alea.js';
import { duCetteMinute } from './temps.js';
import { trouverRoute, vitesseEn } from './chemins.js';
import { PLACES, ROYAUMES, IDS_PLACES, troupesVides, rempartsMax, combattants, travailleurs, protegee, combatDe, gardiens, enMarche, chez, posteProche, acheve, ecartOuvrage, batisseur, empreinte, placesDe, marchesTriees, marchesDe, effectif, nomRoyaume, nomPlace, dePlace, majuscule, noter } from './etat.js';

const CAMPS = Object.fromEntries(MONDE.camps.map(c => [c.id, c]));
const SOUS_PAS = 4;   // assez fin pour que deux cavaleries qui se croisent ne se traversent pas
const ATTAQUE = TYPES.map(t => UNITES[t].attaque), DEFENSE = TYPES.map(t => UNITES[t].defense);
const DOMINE = TYPES.map(t => TYPES.indexOf(UNITES[t].domine));   // -1 : ne domine aucun type
const SAPE = TYPES.map(t => UNITES[t].siege || GENRES.sape);      // dégâts aux remparts et aux ouvrages, par soldat et par pas
const N = TYPES.length, AUCUNE = [];
const UN = { avantposte: 'un avant-poste', bunker: 'un bunker', section: 'une section de frontière' };

const ecart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const pres = (a, b, portee) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 <= portee * portee;
const aPortee = (a, b) => pres(a, b, COMBAT.portee);
const enRepli = (state, m) => m.repli >= state.pas;
const visee = (m, genre, id) => m.cible?.genre === genre && m.cible.id === id;
const arreter = m => { m.route = []; m.cible = null; };
export const ajouterTroupes = (a, b) => { for (const t of TYPES) a[t] += b[t]; };
export const retirerTroupes = (a, b) => { for (const t of TYPES) a[t] -= b[t]; };

// Partage un entier au prorata de poids, au plus fort reste : la somme des parts est exactement total.
export function repartir(total, poids) {
  const somme = poids.reduce((a, b) => a + b, 0);
  if (!(somme > 0)) return poids.map(() => 0);
  const exact = poids.map(p => total * p / somme), parts = exact.map(Math.floor);
  const ordre = poids.map((_, i) => i).sort((a, b) => (exact[b] - parts[b]) - (exact[a] - parts[a]) || a - b);
  for (let reste = total - parts.reduce((a, b) => a + b, 0), k = 0; reste > 0; reste--, k++) parts[ordre[k]]++;
  return parts;
}
const parType = parts => ({ infanterie: parts[0], cavalerie: parts[1], artillerie: parts[2], ingenieurs: parts[3], paras: parts[4] });
const enListe = troupes => [troupes.infanterie, troupes.cavalerie, troupes.artillerie, troupes.ingenieurs, troupes.paras];
const somme = liste => liste[0] + liste[1] + liste[2] + liste[3] + liste[4];
export function prelever(troupes, total) {
  return parType(repartir(Math.min(total, effectif(troupes)), enListe(troupes)));
}
// Même partage, à arrondi tiré au sort : les pertes d'un pas sont petites, un arrondi fixe épargnerait toujours les mêmes.
function tirer(state, total, poids) {
  const somme = poids.reduce((a, b) => a + b, 0), u = hasard(state);
  if (!(somme > 0) || !total) return poids.map(() => 0);
  let cumul = 0, avant = 0;
  return poids.map((p, i) => {
    cumul += p;
    const borne = i === poids.length - 1 ? total : Math.min(total, Math.floor(total * cumul / somme + u)), part = borne - avant;
    avant = borne;
    return part;
  });
}

// Les pertes d'une garnison entament d'autant ses soldats bloqués.
export function perdreGarnison(place, pertes) {
  retirerTroupes(place.garnison, pertes);
  for(const fixes of [place.postes,place.auTravail])if(fixes)for(const t of TYPES)fixes[t]=Math.min(fixes[t],place.garnison[t]);
  if (place.blocage) for (const t of TYPES) place.blocage.troupes[t] = Math.max(0, place.blocage.troupes[t] - pertes[t]);
}

// ---------- Lectures ----------

const position = (state, { genre, id }) => (genre === 'marche' ? state.marches[id] : genre === 'place' ? PLACES[id] : CAMPS[id]);
export function royaumeDe(state, { genre, id }) {
  return genre === 'marche' ? state.marches[id].royaume : genre === 'place' ? state.places[id].proprio : 'village';
}
// D'une place, les seuls combattants ; d'un ouvrage, ses gardes.
export function defenseurs(state, { genre, id }) {
  if (genre === 'ouvrage') return sommer(gardiens(state, id).map(m => m.troupes));
  // Une armée visée peut avoir disparu depuis que la cible a été choisie.
  return genre === 'marche' ? state.marches[id]?.troupes ?? troupesVides() : genre === 'place' ? combattants(state, id) : state.camps[id].troupes;
}
// Marche dont ce sont les troupes : ses camions, ses vivres et son abri comptent dans les estimations.
function marcheAux(state, troupes) {
  for (const id in state.marches) if (state.marches[id].troupes === troupes) return state.marches[id];
  return null;
}

export function plusLente(troupes) {
  let lente=null;
  for(const t of TYPES)if(troupes[t]>0 && (!lente||UNITES[t].vitesse<UNITES[lente].vitesse))lente=t;
  return lente;
}
const vitesseDe = troupes => UNITES[plusLente(troupes)]?.vitesse ?? Infinity;
// Sections de frontière achevées : elles ralentissent les marches ennemies.
function sections(state) {
  let liste = null;
  for (const id in state.ouvrages) if (state.ouvrages[id].genre === 'section' && acheve(state.ouvrages[id])) (liste ??= []).push(state.ouvrages[id]);
  return liste ?? AUCUNE;
}
// Multiplicateur d'allure dans son territoire, selon la part de l'armée que portent ses camions.
const moteur = (camions, soldats) => 1 + (LOGISTIQUE.camion.allure - 1) * (soldats > 0 ? Math.min(1, camions * LOGISTIQUE.camion.soldats / soldats) : 0);
const moteurDe = m => moteur(m.camions, effectif(m.troupes) + effectif(m.blesses));
const elan = m => vitesseDe(m.troupes) * (1+bonus(m,'vega')) * (m.vivres === 0 ? LOGISTIQUE.disette.allure : 1);
function facteurEn(state, royaume, x, y, motorisation, barrages) {
  const f = vitesseEn(x, y) * (chez(state, royaume, x, y) ? REGLES.dansSonTerritoire * motorisation * (surRail(state,royaume,x,y) ? TRAVAUX.rail.allure : 1) : 1);
  for (const o of barrages) if (o.royaume !== royaume && ecartOuvrage(o, x, y) <= OUVRAGES.section.epaisseur) return f * OUVRAGES.section.ralentissement;
  return f;
}
// Unités de carte par pas.
export const allure = (state, m, barrages = sections(state)) => elan(m) * facteurEn(state, m.royaume, m.x, m.y, moteurDe(m), barrages);

// troupes : celles d'une marche en campagne (ses camions, ses blessés et sa disette comptent) ou d'une armée à former, avec ses camions.
export function pasDeRoute(state, royaume, troupes, depart, points, camions = 0) {
  const m = marcheAux(state, troupes), motorisation = m ? moteurDe(m) : moteur(camions, effectif(troupes)), barrages = sections(state);
  let [x, y] = Array.isArray(depart) ? depart : [depart.x, depart.y], duree = 0;
  for (const [px, py] of points) {
    const longueur = Math.hypot(px - x, py - y), n = Math.ceil(longueur / MONDE.maille);
    for (let k = 0; k < n; k++) {
      const f = (k + 0.5) / n;
      duree += longueur / n / facteurEn(state, royaume, x + (px - x) * f, y + (py - y) * f, motorisation, barrages);
    }
    [x, y] = [px, py];
  }
  return duree / (m ? elan(m) : vitesseDe(troupes));
}

// ---------- Ravitaillement ----------

const sourceDe = (state, m) => (chez(state, m.royaume, m.x, m.y) ? 'territoire' : posteProche(state, m.royaume, m.x, m.y) ? 'avantposte' : null);
export function ravitaillee(state, marche) {
  const source = sourceDe(state, enMarche(state, marche));
  return { ok: source !== null, source };
}
// Pas avant la disette.
export function autonomieRestante(state, marche) {
  const m = enMarche(state, marche);
  return sourceDe(state, m) ? Infinity : Math.max(0, Math.ceil(m.vivres * LOGISTIQUE.autonomiePas - 1e-6));
}

// Chaque pas : le plein se refait là où l'on est ravitaillé, les vivres baissent ailleurs ; à vide, l'armée se défait d'heure en heure.
export function ravitailler(state) {
  for (const id in state.marches) {
    const m = state.marches[id];
    if (sourceDe(state, m)) {
      if (m.vivres < 1) {
        m.vivres = Math.min(1, m.vivres + 1 / LOGISTIQUE.rechargePas);
        delete m.disette;
      }
    } else if (m.vivres > 0) {
      m.vivres -= 1 / LOGISTIQUE.autonomiePas;
      if (m.vivres > 1e-9) continue;
      m.vivres = 0;
      m.disette = state.pas;
      noter(state, 'vivres', 'Une armée de ' + nomRoyaume(m.royaume) + ' est à court de vivres ' + lieuDe(m) + '.', [m.royaume]);
    } else if (state.pas > (m.disette ??= state.pas) && (state.pas - m.disette) % TEMPS.pasParHeure === 0) deserter(state, m);
  }
}

function deserter(state, m) {
  retirerTroupes(m.troupes, prelever(m.troupes, Math.ceil(effectif(m.troupes) * LOGISTIQUE.disette.pertesParHeure)));
  limiterButin(m);
  if (effectif(m.troupes)) return;
  hospitaliser(state, m.royaume, m.blesses);
  quitter(state, m);
  delete state.marches[m.id];
}

// Le village ne change pas de propriétaire. Le butin voyage avec la colonne.
export function trajetRetour(state,m){
  // Une route n'est jamais plus courte que le vol d'oiseau : on cesse de chercher dès qu'il dépasse la meilleure.
  const places = placesDe(state, m.royaume).map(id => ({ id, d: ecart(m, PLACES[id]) })).sort((a, b) => a.d - b.d);
  let choix = null, min = Infinity;
  for (const { id, d } of places) {
    if (d >= min) break;
    const route = trouverRoute(m, PLACES[id]);
    if (route && route.longueur < min) { min = route.longueur; choix = { ok: true, cible: { genre: 'place', id }, route: route.points }; }
  }
  return choix ?? {ok:false,raison:'Aucune place où rentrer.'};
}
function retourVide(state,m){
  noter(state,'camp','Village déjà visité ou attaqué. La colonne rentre à vide.',[m.royaume]);
  revenir(state,m);
}
function revenir(state,m){
  const retour=trajetRetour(state,m);
  if(!retour.ok)return arreter(m);
  m.cible=retour.cible;
  m.route=retour.route;
}
export function repartitionButin(nombre){
  const parts=repartir(nombre,RESSOURCES.map(r=>VILLAGES.parts[r]));
  return Object.fromEntries(RESSOURCES.map((r,i)=>[r,parts[i]]));
}
function collecter(state,id,mode,colonnes){
  const village=state.camps[id], regle=VILLAGES[mode];
  const porteurs=colonnes.map(m=>effectif(m.troupes));
  const n=Math.min(regle.stock*CAMPS[id].niveau,porteurs.reduce((a,b)=>a+b,0));
  const parts=repartir(n,porteurs);
  village.retour=state.pas+regle.delai;
  if(mode==='piller')village.troupes=troupesVides();
  colonnes.forEach((m,i)=>{
    if(!parts[i])return;
    m.butin=parts[i];
    revenir(state,m);
    noter(state,'camp',(mode==='taxer'?'Taxe perçue':'Village pillé')+' · '+parts[i]+' ressources en route.',[m.royaume]);
  });
}
export function livrerButin(state,m,id){
  if(!m.butin)return;
  const n=Math.min(m.butin,effectif(m.troupes)), lots=repartitionButin(n);
  for(const r of RESSOURCES)state.royaumes[m.royaume].ressources[r]+=lots[r];
  delete m.butin;
  noter(state,'camp',n+' ressources livrées à '+PLACES[id].nom+'.',[m.royaume]);
}
export function limiterButin(m){
  if(m.butin)m.butin=Math.min(m.butin,effectif(m.troupes));
}

// ---------- Déplacements ----------

export function avancerMarches(state) {
  let marches = null;
  for (const id in state.marches) {
    const m = state.marches[id];
    if (!m.combat && (m.cible || m.route.length)) (marches ??= []).push(m);
  }
  if (!marches) return;
  marches.sort((a, b) => (a.id < b.id ? -1 : 1));
  const barrages = sections(state);
  for (const m of marches) suivreCible(state, m);
  for (let k = 0; k < SOUS_PAS; k++) {
    // Contacts relevés avant tout mouvement : l'ordre des marches ne joue pas.
    const mobiles = marches.filter(m => m.route.length && !auContact(state, m));
    for (const m of mobiles) deplacer(state, m, 1 / SOUS_PAS, barrages);
  }
  for (const m of marches) {
    if (m.route.length || !m.cible) continue;
    if (m.cible.genre === 'point') m.cible = null;
    else if (m.cible.genre === 'place' && state.places[m.cible.id].proprio === m.royaume && !combatDe(state, 'place', m.cible.id)) entrer(state, m);
    else if (m.cible.genre === 'ouvrage' && state.ouvrages[m.cible.id]?.royaume === m.royaume) m.cible = null;   // elle venait le garder
  }
}

function suivreCible(state, m) {
  if(m.butin && m.cible?.genre==='place' && state.places[m.cible.id].proprio!==m.royaume)return revenir(state,m);
  if(m.cible?.genre==='camp' && state.camps[m.cible.id].retour!==null)return retourVide(state,m);
  if (m.cible?.genre === 'place' && m.royaume !== state.joueur && protegee(state, m.cible.id)) arreter(m);
  if (m.cible?.genre === 'ouvrage') {
    const o = state.ouvrages[m.cible.id];
    if (!o || (o.royaume !== m.royaume && protegee(state, o))) arreter(m);
  }
  if (m.cible?.genre !== 'marche') return;
  const proie = state.marches[m.cible.id];
  if (!proie) return arreter(m);
  const but = m.route.at(-1);
  if (but && (state.pas % COMBAT.pasPoursuite || (but[0] === proie.x && but[1] === proie.y))) return;
  const route = trouverRoute(m, proie);
  if (route) m.route = route.points;
  else arreter(m);
}

function auContact(state, m) {
  if (enRepli(state, m)) return false;
  const o = m.cible?.genre === 'ouvrage' && state.ouvrages[m.cible.id];
  if (o && o.royaume !== m.royaume && ecartOuvrage(o, m.x, m.y) <= COMBAT.portee) return true;
  if (m.cible?.genre === 'place' && aPortee(m, PLACES[m.cible.id])
    && (state.places[m.cible.id].proprio !== m.royaume || combatDe(state, 'place', m.cible.id))) return true;
  for (const id in state.marches) {
    const n = state.marches[id];
    if (n.royaume !== m.royaume && aPortee(m, n) && !enRepli(state, n)) return true;
  }
  return m.cible?.genre==='camp' && aPortee(m,CAMPS[m.cible.id]);
}

function deplacer(state, m, duree, barrages) {
  while (duree > 1e-9 && m.route.length) {
    const [px, py] = m.route[0], reste = Math.hypot(px - m.x, py - m.y), vitesse = allure(state, m, barrages);
    const trajet = Math.min(vitesse * duree, MONDE.maille / 2);   // l'allure est relue à chaque demi-case
    if (reste <= trajet) {
      m.x = px; m.y = py;
      m.route.shift();
      duree -= reste / vitesse;
    } else {
      m.x += (px - m.x) * trajet / reste;
      m.y += (py - m.y) * trajet / reste;
      duree -= trajet / vitesse;
    }
  }
}

function entrer(state, m) {
  livrerButin(state,m,m.cible.id);
  const place = state.places[m.cible.id];
  ajouterTroupes(place.garnison, m.troupes);
  ajouterTroupes(place.blesses, m.blesses);
  state.royaumes[m.royaume].camions += m.camions;
  delete state.marches[m.id];
}

// ---------- Engagements ----------

// Lecture sans allocation ni tri : la plupart des pas s'arrêtent là.
function contactPossible(state, liste) {
  for (const k in state.combats) if (state.combats[k]) return true;
  for (let i = 0; i < liste.length; i++) {
    const m = liste[i];
    if (enRepli(state, m)) continue;
    if (m.cible?.genre === 'place' && aPortee(m, PLACES[m.cible.id]) && state.places[m.cible.id].proprio !== m.royaume) return true;
    for (let j = i + 1; j < liste.length; j++) if (liste[j].royaume !== m.royaume && aPortee(m, liste[j]) && !enRepli(state, liste[j])) return true;
    if(m.cible?.genre==='camp' && aPortee(m,CAMPS[m.cible.id]))return true;
  }
  return false;
}

export function engager(state) {
  const presentes = Object.values(state.marches);
  if (!presentes.length || !contactPossible(state, presentes)) return;
  for (const k in state.combats) for (const p of state.combats[k].camps.flat()) if (p.genre === 'place') rallier(state, p.id);
  const marches = marchesTriees(state).filter(m => !enRepli(state, m)), contacts = [];
  const relever = (m, genre, id, ou) => {
    if (aPortee(m, ou)) contacts.push({ m, genre, id, d: ecart(m, ou), cle: empreinte(state, m.id + genre + id) });
  };
  for (const m of marches) {
    for (const n of marches) if (m.id < n.id && m.royaume !== n.royaume && !(m.combat && n.combat)) relever(m, 'marche', n.id, n);
    if (m.combat) continue;
    if (m.cible?.genre === 'place' && !(m.royaume !== state.joueur && protegee(state, m.cible.id))) relever(m, 'place', m.cible.id, PLACES[m.cible.id]);
    if(m.cible?.genre==='camp')relever(m,'camp',m.cible.id,CAMPS[m.cible.id]);
  }
  // La place visée passe avant les marches rencontrées : l'armée à ses portes se bat alors avec la garnison.
  contacts.sort((a, b) => (b.genre === 'place') - (a.genre === 'place') || a.d - b.d || a.cle - b.cle);
  for (const { m, genre, id } of contacts) {
    // Une prise dans cette même boucle peut faire disparaître des marches.
    if (!state.marches[m.id] || (genre === 'marche' && !state.marches[id])) continue;
    if (genre === 'marche') {
      const n = state.marches[id];
      if (m.combat && n.combat) continue;
      if (m.combat) rejoindre(state, state.combats[m.combat], n, { genre, id: m.id });
      else if (n.combat) rejoindre(state, state.combats[n.combat], m, { genre, id });
      else ouvrir(state, m, { genre, id });
      continue;
    }
    if (m.combat) continue;
    const combat = combatDe(state, genre, id);
    if(genre==='camp'){
      if(state.camps[id].retour!==null || (combat && m.cible.mode==='taxer')){retourVide(state,m);continue;}
      if(m.cible.mode==='taxer'){collecter(state,id,'taxer',[m]);continue;}
    }
    if (combat) rejoindre(state, combat, m, { genre, id });
    else if (genre === 'camp') ouvrir(state, m, { genre, id });
    else if (state.places[id].proprio === m.royaume) continue;
    else if (effectif(combattants(state, id)) || gardiens(state, id).length) {
      ouvrir(state, m, { genre, id });
      rallier(state, id);
    } else prendre(state, id, m.royaume, [m]);
  }
}

// Les marches aux portes d'une place attaquée rejoignent sa garnison.
function rallier(state, id) {
  const combat = combatDe(state, 'place', id);
  for (const m of gardiens(state, id)) if (!m.combat) rejoindre(state, combat, m, { genre: 'place', id });
}

function ouvrir(state, m, adverse) {
  const ou = position(state, adverse), id = 'k' + state.prochainId++;
  if (adverse.genre === 'place') state.places[adverse.id].auTravail = travailleurs(state, adverse.id);
  state.combats[id] = {
    id, x: (m.x + ou.x) / 2, y: (m.y + ou.y) / 2, debut: state.pas, camps: [[{ genre: 'marche', id: m.id }], [adverse]],
    engages: [effectif(m.troupes), effectif(defenseurs(state, adverse))],
    pertes: [{ morts: 0, blesses: 0 }, { morts: 0, blesses: 0 }],
  };
  m.combat = id;
  if (adverse.genre !== 'marche') return;
  ou.combat = id;
  lier(state, state.combats[id], m, ou);
}

// Le combat d'une marche contre un garde de l'ouvrage qu'elle vise est celui de l'ouvrage : ses autres gardes y accourent.
function lier(state, combat, a, b) {
  for (const [m, garde] of [[a, b], [b, a]]) {
    const o = m.cible?.genre === 'ouvrage' && state.ouvrages[m.cible.id];
    if (!o || o.royaume !== garde.royaume || ecartOuvrage(o, garde.x, garde.y) > COMBAT.porteeGarde) continue;
    combat.ouvrage = o.id;
    const sujet = (o.chantier ? "Le chantier d'" + UN[o.genre] : majuscule(UN[o.genre])) + ' de ' + nomRoyaume(o.royaume);
    return noter(state, 'ouvrage', sujet + ' est attaqué ' + lieuDe(o) + '.', [o.royaume, m.royaume]);
  }
}

// Du côté des siens s'ils y sont, sinon contre sa cible, sinon contre l'ennemi rencontré.
function rejoindre(state, combat, m, rencontre) {
  const cote = test => combat.camps.findIndex(c => c.some(test));
  let camp = cote(p => royaumeDe(state, p) === m.royaume);
  if (camp < 0) {
    const contre = cote(p => visee(m, p.genre, p.id));
    camp = 1 - (contre >= 0 ? contre : cote(p => p.genre === rencontre.genre && p.id === rencontre.id));
  }
  combat.camps[camp].push({ genre: 'marche', id: m.id });
  combat.engages[camp] += effectif(m.troupes);
  m.combat = combat.id;
}

// ---------- Ouvrages de campagne ----------

// Un chantier avance d'un pas tant qu'une marche de son royaume y travaille.
export function avancerChantiers(state) {
  for (const id in state.ouvrages) {
    const o = state.ouvrages[id];
    if (!o.chantier || !batisseur(state, o)) continue;
    const { solidite } = OUVRAGES[o.genre];
    o.chantier.fait += 1;
    o.solidite = Math.min(solidite, solidite * o.chantier.fait / o.chantier.total);
    if (o.chantier.fait < o.chantier.total) continue;
    o.chantier = null;
    noter(state, 'ouvrage', majuscule(nomRoyaume(o.royaume)) + ' achève ' + UN[o.genre] + ' ' + lieuDe(o) + '.', [o.royaume]);
  }
}

// Une marche arrivée devant l'ouvrage ennemi qu'elle vise affronte d'abord ses gardes ; sans garde, elle le sape.
export function assaillirOuvrages(state) {
  for (const k in state.combats) if (state.combats[k].ouvrage) {
    for (const garde of gardiens(state, state.combats[k].ouvrage)) if (!garde.combat) rejoindre(state, state.combats[k], garde, null);
  }
  for (const id in state.marches) {
    const m = state.marches[id];
    if (m.cible?.genre !== 'ouvrage' || m.combat || enRepli(state, m)) continue;
    const o = state.ouvrages[m.cible.id];
    if (!o || o.royaume === m.royaume || ecartOuvrage(o, m.x, m.y) > COMBAT.portee) continue;
    const combat = combatDe(state, 'ouvrage', o.id), gardes = gardiens(state, o);
    const garde = combat?.camps.flat().find(p => p.genre === 'marche' && state.marches[p.id].royaume === o.royaume);
    if (garde) rejoindre(state, combat, m, garde);
    else if (!gardes.length) saper(state, o, m);
    else {
      ouvrir(state, m, { genre: 'marche', id: gardes.reduce((a, g) => (ecart(g, m) < ecart(a, m) ? g : a)).id });
      for (const g of gardes) if (!g.combat) rejoindre(state, state.combats[m.combat], g, null);
    }
  }
}

function saper(state, o, m) {
  o.solidite -= breche(enListe(m.troupes));
  if (o.chantier) o.chantier.fait = Math.max(0, o.chantier.total * o.solidite / OUVRAGES[o.genre].solidite);
  if (o.solidite > 0) return;
  delete state.ouvrages[o.id];
  noter(state, 'ouvrage', majuscule(nomRoyaume(m.royaume)) + ' détruit ' + UN[o.genre] + ' de ' + nomRoyaume(o.royaume) + ' ' + lieuDe(o) + '.', [m.royaume, o.royaume]);
  for (const k in state.marches) if (visee(state.marches[k], 'ouvrage', o.id)) arreter(state.marches[k]);
}

// Part des pertes que subit une marche : la meilleure protection parmi les ouvrages achevés de son royaume, sans cumul.
function couvert(state, m) {
  let part = 1;
  for (const id in state.ouvrages) {
    const o = state.ouvrages[id], regle = OUVRAGES[o.genre];
    if (o.royaume === m.royaume && regle.pertes < part && acheve(o) && ecartOuvrage(o, m.x, m.y) <= (regle.epaisseur ?? regle.rayon)) part = regle.pertes;
  }
  return part*(1-bonus(m,'sorel'));
}
const attaqueDe = m => (1+bonus(m,'arden'))*(m.vivres === 0 ? LOGISTIQUE.disette.attaque : 1);

// ---------- Règles de l'échange ----------

// Soldats que l'attaquant met hors de combat en un pas, avant tout abri. Effectifs en listes, dans l'ordre de TYPES.
function degats(a, d, alea) {
  const n = somme(d);
  if (!(somme(a) > 0) || !(n > 0)) return 0;
  let force = 0, garde = 0;
  for (let t = 0; t < N; t++) {
    force += a[t] * ATTAQUE[t] * (1 + (DOMINE[t] < 0 ? 0 : (COMBAT.avantage - 1) * d[DOMINE[t]] / n));
    garde += d[t] * DEFENSE[t] / n;
  }
  return Math.min(n, Math.max(COMBAT.pertesMin, force * COMBAT.taux * alea / garde));
}
function breche(a) {
  let total = 0;
  for (let t = 0; t < N; t++) total += a[t] * SAPE[t];
  return total;
}
const sommer = listes => listes.reduce((s, t) => { ajouterTroupes(s, t); return s; }, troupesVides());

// marche : celle qui attaquerait, si elle existe déjà (par défaut, celle dont ce sont les troupes) ; sa disette et son abri comptent.
export function prevoirCombat(state, troupes, cible, marche = marcheAux(state, troupes)) {
  const place = cible.genre === 'place', ouvrage = cible.genre === 'ouvrage' ? state.ouvrages[cible.id] : null;
  const a = enListe(troupes), g = enListe(place ? combattants(state, cible.id) : cible.genre === 'camp' ? state.camps[cible.id].troupes : troupesVides());
  // Marches adverses, hors des remparts : leur disette et leur abri pèsent selon leur effectif.
  const adverses = cible.genre === 'camp' ? AUCUNE : cible.genre === 'marche' ? [state.marches[cible.id]].filter(Boolean) : gardiens(state, cible.id);
  const v = Array(N).fill(0), armesV = Array(N).fill(0);
  let abriV = 0;
  for (const m of adverses) {
    abriV += couvert(state, m) * effectif(m.troupes);
    for (let t = 0; t < N; t++) { v[t] += m.troupes[TYPES[t]]; armesV[t] += m.troupes[TYPES[t]] * attaqueDe(m); }
  }
  const totalG = somme(g), totalV = somme(v), debutA = somme(a), debutD = totalG + totalV;
  abriV = totalV ? abriV / totalV : 1;
  const abriA = marche ? couvert(state, marche) : 1, forceA = marche ? attaqueDe(marche) : 1;
  const seuilA = Math.max(0.5, COMBAT.deroute * debutA), seuilD = place ? 0.5 : Math.max(0.5, COMBAT.deroute * debutD);
  const ouverture = breche(a), ici = [...a], d = [...a], armesD = [...a];
  // Chaque groupe garde sa composition : il suffit de suivre la part qui en reste.
  let remparts = place ? state.places[cible.id].remparts : 0, pas = 0, partA = 1, partG = 1, partV = 1, reste = debutD;
  while (debutA * partA >= seuilA && reste >= seuilD) {
    for (let t = 0; t < N; t++) {
      ici[t] = a[t] * partA;
      d[t] = g[t] * partG + v[t] * partV;
      armesD[t] = g[t] * partG + armesV[t] * partV;
    }
    const surD = degats(ici, d, forceA) / reste, surA = degats(armesD, ici, 1) / (debutA * partA);
    partG *= 1 - surD * (remparts > 0 ? GENRES.abri : 1);
    partV *= 1 - surD * abriV;
    remparts -= ouverture * partA;
    partA *= 1 - surA * abriA;
    reste = totalG * partG + totalV * partV;
    pas++;
  }
  const perdu = !(debutA * partA >= seuilA);
  // Les gardes vaincus, il reste à saper l'ouvrage.
  if (ouvrage && !perdu && ouverture > 0) pas += Math.ceil(ouvrage.solidite / (ouverture * partA));
  return {
    issue: perdu ? 'defavorable' : partA > 0.5 ? 'favorable' : 'incertaine',
    pertes: Math.round(debutA * (1 - partA)), pertesAdverses: Math.round(debutD - reste), pas,
  };
}

// ---------- Combats ----------

export const troupesDuCote = (state, participants) => sommer(participants.map(p => defenseurs(state, p)));

export function resoudreCombats(state) {
  let ids = null;
  for (const id in state.combats) (ids ??= []).push(id);
  if (!ids) return;
  for (const id of ids.sort()) {
    const combat = state.combats[id];
    if (combat.camps.some(c => !c.length)) clore(state, combat);   // un royaume tombé ailleurs a quitté le champ
    else livrer(state, combat);
  }
}

function livrer(state, combat) {
  const chefs = combat.camps.map(c => chef(state, c));
  const royaumes = [...new Set(combat.camps.flat().map(p => royaumeDe(state, p)))].filter(r => ROYAUMES[r]).sort();
  const forces = combat.camps.map(c => enListe(troupesDuCote(state, c))), armes = combat.camps.map((c, i) => armesDuCote(state, c, forces[i]));
  const pertes = combat.camps.map((c, i) => {
    const alea = 1 + (2 * hasard(state) - 1) * COMBAT.alea;
    return ventiler(state, c, Math.round(degats(armes[1 - i], forces[i], alea)));
  });
  combat.camps.forEach((c, i) => {
    for (const p of c) if (p.genre === 'place') {
      const place = state.places[p.id];
      place.remparts = Math.max(0, place.remparts - Math.ceil(breche(forces[1 - i])));
    }
    c.forEach((p, k) => subir(state, p, pertes[i][k], combat.pertes[i]));
  });

  combat.camps.forEach((c, i) => {
    for (const { genre, id } of [...c]) {
      const m = genre === 'marche' && state.marches[id];
      if (!m) continue;
      if (!effectif(m.troupes)) disperser(state, m, combat.pertes[i]);
      else if (m.rupture) {
        // Ses survivants ne comptent plus dans l'effectif engagé, sinon leur départ mettrait les autres en déroute.
        if (c.length > 1) combat.engages[i] -= effectif(m.troupes);
        quitter(state, m);
        delete m.rupture;
        // Une rupture en plaine doit laisser le temps de sortir du contact.
        m.repli = state.pas + Math.ceil(COMBAT.portee / elan(m));
      }
    }
  });
  const battus = combat.camps.map((c, i) => {
    const valides = effectif(troupesDuCote(state, c));
    return !valides || (!c.some(p => p.genre === 'place') && valides < COMBAT.deroute * combat.engages[i]);
  });
  if (battus[0] || battus[1]) terminer(state, combat, chefs, royaumes, battus);
}

// Les marches à court de vivres frappent moins fort.
function armesDuCote(state, participants, forces) {
  if (!participants.some(p => p.genre === 'marche' && attaqueDe(state.marches[p.id]) !== 1)) return forces;
  const armes = Array(N).fill(0);
  for (const p of participants) {
    const troupes = enListe(defenseurs(state, p)), f = p.genre === 'marche' ? attaqueDe(state.marches[p.id]) : 1;
    for (let t = 0; t < N; t++) armes[t] += troupes[t] * f;
  }
  return armes;
}

// Pertes par participant ; une garnison derrière ses remparts, une marche près d'un bunker ou d'une section n'en subissent qu'une part.
function ventiler(state, participants, total) {
  const parts = tirer(state, total, participants.flatMap(p => enListe(defenseurs(state, p))));
  return participants.map((p, i) => {
    const perdus = parts.slice(N * i, N * i + N);
    const part = p.genre === 'marche' ? couvert(state, state.marches[p.id]) : p.genre === 'place' && state.places[p.id].remparts > 0 ? GENRES.abri : 1;
    return parType(part < 1 ? tirer(state, Math.ceil(somme(perdus) * part), perdus) : perdus);
  });
}

function subir(state, p, perdus, bilan) {
  const total = effectif(perdus), royaume = royaumeDe(state, p);
  if (p.genre === 'place') perdreGarnison(state.places[p.id], perdus);
  else retirerTroupes(defenseurs(state, p), perdus);
  if (!ROYAUMES[royaume]) { bilan.morts += total; return; }
  const [morts, legers] = tirer(state, total, [COMBAT.partMorts, COMBAT.partLegers, 1 - COMBAT.partMorts - COMBAT.partLegers]);
  const blesses = { ...perdus };
  retirerTroupes(blesses, prelever(perdus, morts));
  if (p.genre === 'marche') {
    limiterButin(state.marches[p.id]);
    const suivent = prelever(blesses, legers);
    ajouterTroupes(state.marches[p.id].blesses, suivent);
    retirerTroupes(blesses, suivent);
  }
  const refuses = hospitaliser(state, royaume, blesses);
  bilan.morts += morts + refuses;
  bilan.blesses += total - morts - refuses;
}

// Rend le nombre de blessés morts faute de place.
function hospitaliser(state, royaume, blesses) {
  const { hopital } = state.royaumes[royaume], admis = prelever(blesses, Math.max(0, CITE.hopitalMax - effectif(hopital)));
  ajouterTroupes(hopital, admis);
  return effectif(blesses) - effectif(admis);
}

function quitter(state, m) {
  const combat = state.combats[m.combat];
  if (combat) combat.camps = combat.camps.map(c => c.filter(p => p.genre !== 'marche' || p.id !== m.id));
  m.combat = null;
}

// Marche vaincue : une part des valides et les blessés légers gagnent l'hôpital, le reste est perdu.
function disperser(state, m, bilan) {
  const valides = effectif(m.troupes), rescapes = prelever(m.troupes, Math.floor(valides * COMBAT.rescapes));
  const sauves = effectif(rescapes);
  const refuses = hospitaliser(state, m.royaume, rescapes), legersRefuses = hospitaliser(state, m.royaume, m.blesses);
  bilan.morts += valides - sauves + refuses + legersRefuses;
  bilan.blesses = Math.max(0, bilan.blesses + sauves - refuses - legersRefuses);
  quitter(state, m);
  delete state.marches[m.id];
}

// Soldats de chaque royaume présent dans un camp.
function presents(state, participants) {
  const total = {};
  for (const p of participants) {
    const r = royaumeDe(state, p);
    if (ROYAUMES[r]) total[r] = (total[r] ?? 0) + effectif(defenseurs(state, p));
  }
  return Object.keys(total).sort((a, b) => total[b] - total[a] || empreinte(state, a) - empreinte(state, b)).map(r => [r, total[r]]);
}

// Qui mène un camp, pour le bilan et le journal.
function chef(state, participants) {
  const place = participants.find(p => p.genre === 'place'), village = participants.some(p => p.genre === 'camp');
  const royaume = presents(state, participants)[0]?.[0] ?? (village ? 'village' : null);
  return {
    royaume, place: place?.id ?? null,
    nom: ROYAUMES[royaume]?.court ?? (village ? 'Milice locale' : 'Garnison ' + dePlace(place.id)),
    sujet: place ? nomPlace(place.id) : royaume === 'village' ? 'la milice du village' : nomRoyaume(royaume),
  };
}

const lieuDe = ou => 'près ' + dePlace(MONDE.places.reduce((a, b) => (ecart(b, ou) < ecart(a, ou) ? b : a)).id);

function clore(state, combat) {
  delete state.combats[combat.id];
  for (const p of combat.camps.flat()) {
    if (p.genre === 'place') state.places[p.id].auTravail = null;
    if (p.genre !== 'marche') continue;
    state.marches[p.id].combat = null;
    delete state.marches[p.id].rupture;
  }
}

function terminer(state, combat, chefs, royaumes, battus) {
  const gagnant = battus[0] && battus[1] ? -1 : battus[0] ? 1 : 0, lieu = lieuDe(combat);
  const vainqueurs = gagnant < 0 ? [] : presents(state, combat.camps[gagnant]);
  if(gagnant>=0)for(const p of combat.camps[gagnant])if(p.genre==='marche')promouvoir(state,state.marches[p.id]);
  const vaincus = combat.camps.flatMap((c, i) => (battus[i] ? c.map(p => ({ ...p, i })) : []));
  clore(state, combat);
  for (const { genre, id, i } of vaincus) if (genre === 'marche') disperser(state, state.marches[id], combat.pertes[i]);
  state.batailles.push({
    x: combat.x, y: combat.y, lieu, debut: combat.debut, fin: state.pas, vainqueur: gagnant < 0 ? null : chefs[gagnant].royaume,
    camps: chefs.map((c, i) => ({ nom: c.nom, royaume: c.royaume, engages: combat.engages[i], ...combat.pertes[i] })),
  });
  if (state.batailles.length > REGLES.batailles) state.batailles.shift();

  const place = vaincus.find(p => p.genre === 'place'), camps = vaincus.filter(p => p.genre === 'camp');
  if (!(place && vainqueurs.length)) raconter(state, chefs, royaumes, gagnant, camps.length > 0, lieu);
  for(const {id} of camps){
    const presentes=gagnant<0?[]:combat.camps[gagnant].filter(p=>p.genre==='marche').map(p=>state.marches[p.id])
      .filter(m=>m && !m.butin && visee(m,'camp',id));
    collecter(state,id,'piller',presentes);
  }
  for(const m of marchesTriees(state)){
    if(camps.some(p=>visee(m,'camp',p.id)))revenir(state,m);
    if(m.cible?.genre==='marche' && !state.marches[m.cible.id])arreter(m);
  }
  if (place && vainqueurs.length) {
    const [preneur] = vainqueurs[0], presentes = combat.camps[gagnant].map(p => state.marches[p.id]);
    prendre(state, place.id, preneur, presentes.filter(m => m.royaume === preneur));
  }
}

function raconter(state, chefs, royaumes, gagnant, campVaincu, lieu) {
  if (gagnant < 0) return noter(state, 'combat', "Personne ne l'emporte " + lieu + '.', royaumes);
  const { royaume, place, sujet } = chefs[gagnant], perdant = chefs[1 - gagnant];
  if (place) noter(state, 'combat', majuscule(sujet) + ' repousse ' + perdant.sujet + '.', royaumes);
  else if (royaume === 'village') noter(state, 'combat', 'La milice met ' + perdant.sujet + ' en déroute ' + lieu + '.', royaumes);
  else if (campVaincu) noter(state, 'camp', majuscule(sujet) + ' défait la milice ' + lieu + '.', royaumes);
  else noter(state, 'combat', majuscule(sujet) + ' bat ' + perdant.sujet + ' ' + lieu + '.', royaumes);
}

// ---------- Prises ----------

// Une part de l'armée victorieuse entre en garnison et y reste bloquée ; le reste stationne aux portes.
function prendre(state, id, royaume, marches) {
  const place = state.places[id], ancien = place.proprio, garnison = troupesVides(), blesses = troupesVides();
  if (ancien) {
    hospitaliser(state, ancien, place.blesses);
    const r=state.royaumes[ancien];
    r.recrutements=r.recrutements.filter(l=>l.place!==id);
  }
  const effectifs = marches.map(m => effectif(m.troupes)), valides = effectifs.reduce((a, b) => a + b, 0);
  // Le retrait évite qu'un arrondi binaire (0,1 × 70) compte un soldat de trop.
  const parts = repartir(Math.max(1, Math.ceil(valides * GENRES.garnisonPrise - 1e-9)), effectifs);
  marches.forEach((m, i) => {
    const entrants = prelever(m.troupes, parts[i]);
    retirerTroupes(m.troupes, entrants);
    ajouterTroupes(garnison, entrants);
    if (effectif(m.troupes)) return;
    ajouterTroupes(blesses, m.blesses);
    state.royaumes[royaume].camions += m.camions;
    delete state.marches[m.id];
  });
  delete place.postes;
  delete place.projet;
  Object.assign(place, {
    proprio: royaume, garnison, blesses, travail: 0, rappel: null, chantier: null, auTravail: null,
    blocage: { fin: state.pas + GENRES.blocagePas, troupes: { ...garnison } },
  });
  for (const m of marchesDe(state, royaume)) if (visee(m, 'place', id) && aPortee(m, PLACES[id])) arreter(m);
  noter(state, 'prise', majuscule(nomRoyaume(royaume)) + ' prend ' + nomPlace(id) + '.', ancien ? [royaume, ancien] : [royaume]);
  if (ancien && ROYAUMES[ancien].cite === id) tomber(state, ancien, royaume);
}

function tomber(state, royaume, preneur) {
  const r = state.royaumes[royaume];
  r.vivant = false;
  for(const id in state.convois)if(state.convois[id].royaume===royaume)delete state.convois[id];
  r.flotte.chantier=null;
  for(const id in state.vols)if(state.vols[id].royaume===royaume)delete state.vols[id];
  r.recrutements = [];
  r.elevation = null;
  r.fabrication = null;
  r.camions = 0;
  for (const id in state.ouvrages) if (state.ouvrages[id].royaume === royaume) delete state.ouvrages[id];
  r.hopital = troupesVides();
  for (const m of marchesDe(state, royaume)) {
    quitter(state, m);
    delete state.marches[m.id];
  }
  for (const id of placesDe(state, royaume)) {
    delete state.places[id].projet;
    Object.assign(state.places[id], { postes:null, proprio: null, blocage: null, travail: 0, rappel: null, chantier: null, auTravail: null });
  }
  noter(state, 'chute', majuscule(nomRoyaume(royaume)) + " s'effondre : " + nomRoyaume(preneur) + ' tient sa cité.', [royaume, preneur]);
}

// ---------- Soins et réparations, chaque minute réelle ----------

export function soigner(state) {
  const guerir = (blesses, garnison, nombre) => {
    if (!nombre || !effectif(blesses)) return;
    const gueris = prelever(blesses, nombre);
    retirerTroupes(blesses, gueris);
    ajouterTroupes(garnison, gueris);
  };
  const releve = duCetteMinute(state.pas, GENRES.reparationParHeure), sorties = duCetteMinute(state.pas, CITE.soinsParHeure);
  for (const id of IDS_PLACES) {
    const place = state.places[id];
    if (PLACES[id].genre === 'cite' && place.proprio) guerir(state.royaumes[place.proprio].hopital, place.garnison, sorties);
    if (combatDe(state, 'place', id)) continue;
    guerir(place.blesses, place.garnison, duCetteMinute(state.pas, GENRES.soinsParHeure * PLACES[id].niveau));
    const max = rempartsMax(state, id);
    if (place.remparts < max) place.remparts = Math.min(max, place.remparts + releve);
  }
}
