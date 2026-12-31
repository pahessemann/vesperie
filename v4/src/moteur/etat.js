// Création de partie, lectures de l'état, journal, fin de partie. Une place, un royaume se désignent par leur identifiant.
import { MONDE, LEVANT } from './monde.js';
import { ENTREPOTS, TRAVAUX, VERSION_REGLES, UNITES, TYPES, RESSOURCES, FORTIFICATIONS, COMBAT, CITE, REVENUS, VILLAGES, LOGISTIQUE, OUVRAGES, REGLES, DIFFICULTES } from './regles.js';
import { GENRES } from './genres.js';
import { zoneEn } from './chemins.js';

const parId = liste => Object.fromEntries(liste.map(o => [o.id, o]));
export const PLACES = parId(MONDE.places);
export const TERRITOIRES = parId(MONDE.territoires);
export const ROYAUMES = parId(MONDE.royaumes);
export const IDS_PLACES = Object.keys(PLACES).sort();
export const IDS_ROYAUMES = Object.keys(ROYAUMES).sort();

export const troupesVides = () => ({ infanterie: 0, cavalerie: 0, artillerie: 0, ingenieurs: 0, paras: 0 });
const multiplier = (troupes, n) => Object.fromEntries(TYPES.map(t => [t, (troupes[t] ?? 0) * n]));
export const troupesDuCamp = camp => multiplier(VILLAGES.troupes, camp.niveau);

const flotteInitiale=()=>({croiseur:false,corsaire:false,chantier:null});
export function nouvellePartie({ graine = 1, joueur = 'r1', difficulte = 'normal' } = {}) {
  return {
    version: VERSION_REGLES, graine, rng: graine >>> 0, pas: 0, veille: 0, joueur, difficulte, prochainId: 1, fin: null,
    royaumes: Object.fromEntries(IDS_ROYAUMES.map(id => [id, {
      id, flotte:flotteInitiale(), vivant: true, ressources: { ...REGLES.depart }, hopital: troupesVides(), production: 1,
      recrutements: [], palier: 1, elevation: null,   // une levée par ville et type ; palier de la cité
      camions: 0, fabrication: null,                  // parc de camions ; une fabrication au plus
      faim: 0,   // minutes consécutives sans blé
      memoire: {},
    }])),
    places: Object.fromEntries(MONDE.places.map(p => [p.id, {
      proprio: p.royaume, garnison: multiplier(GENRES[p.genre].garnison, p.niveau), blesses: troupesVides(),
      remparts: GENRES[p.genre].remparts * p.niveau, fortification: 0, chantier: null, blocage: null, travail: 0, rappel: null,
      auTravail: null,   // travailleurs surpris par un combat : ils ne le rejoignent pas à mesure que les combattants tombent
    }])),
    marches: {}, convois: {},
    camps: Object.fromEntries(MONDE.camps.map(c => [c.id, { troupes: troupesDuCamp(c), retour: null }])),
    ouvrages: {}, combats: {}, batailles: [], journal: [],
  };
}

// Nombre stable entre 0 et 1 tiré de la graine et d'un identifiant : départage les égalités sans avantager un rang.
export function empreinte(state, cle) {
  let h = 2166136261 ^ state.graine;
  for (let i = 0; i < cle.length; i++) h = Math.imul(h ^ cle.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const estIA = (state, royaume) => royaume !== state.joueur;
// Taille maximale d'une levée, selon le palier de la cité.
export const lotMax = (state, royaume) => CITE.paliers[state.royaumes[royaume].palier - 1].lot;
export const royaumesVivants = state => IDS_ROYAUMES.filter(id => state.royaumes[id].vivant);
export const placesDe = (state, royaume) => IDS_PLACES.filter(id => state.places[id].proprio === royaume);
export const marchesTriees = state => Object.keys(state.marches).sort().map(id => state.marches[id]);
export const marchesDe = (state, royaume) => marchesTriees(state).filter(m => m.royaume === royaume);
export const territoiresDe = (state, royaume) => MONDE.territoires.filter(t => state.places[t.place].proprio === royaume).map(t => t.id);
export const effectif = troupes => troupes.infanterie + troupes.cavalerie + troupes.artillerie + troupes.ingenieurs + troupes.paras;
export const puissance = troupes => TYPES.reduce((s, t) => s + troupes[t] * (UNITES[t].attaque + UNITES[t].defense) / 2, 0);

// Le combat d'un ouvrage est celui que ses gardes livrent pour lui (champ ouvrage du combat).
export function combatDe(state, genre, id) {
  if (genre === 'marche') return state.combats[state.marches[id].combat] ?? null;
  for (const k in state.combats) {
    const combat = state.combats[k];
    if (genre === 'ouvrage' ? combat.ouvrage === id : combat.camps.some(c => c.some(p => p.genre === genre && p.id === id))) return combat;
  }
  return null;
}

// ---------- Places ----------

// La moitié de l'équipe de production reste mobilisable. L'autre moitié tient les postes jusqu'au rappel.
export function postes(garnison,part){
  const fixes=troupesVides();
  let cumul=0, places=0;
  for(const t of TYPES){
    cumul+=garnison[t];
    const n=Math.floor(Math.round(cumul*part)/2);
    fixes[t]=n-places;
    places=n;
  }
  return fixes;
}
export function travailleurs(state,id){
  const p=state.places[id];
  if(p.auTravail)return p.auTravail;
  const fixes=postes(p.garnison,p.travail);
  if(p.postes)for(const t of TYPES)fixes[t]=Math.min(p.garnison[t],Math.max(fixes[t],p.postes[t]));
  return fixes;
}
export function combattants(state,id){
  const garnison=state.places[id].garnison, fixes=travailleurs(state,id);
  return Object.fromEntries(TYPES.map(t=>[t,Math.max(0,garnison[t]-fixes[t])]));
}
export function productionGarnison(state,id,part){
  const {niveau,territoire,genre}=PLACES[id], {ressource}=TERRITOIRES[territoire], p=state.places[id];
  const palier=genre==='cite' && p.proprio ? state.royaumes[p.proprio].palier : 1;
  const minimum=part===undefined||part>=p.travail ? effectif(travailleurs(state,id)) : 0;
  const fixes=part===undefined ? minimum : Math.max(minimum,effectif(postes(p.garnison,part)));
  const presents=effectif(p.garnison), affectes=Math.min(presents,Math.max(fixes,Math.round(presents*(part??p.travail))));
  const plafond=GENRES.travailleursMax*niveau;
  const gain=Math.round(Math.min(affectes,plafond)*GENRES.rendement[ressource]);
  const facteur=1+(palier-1)*REVENUS.parPalier;
  const base=Math.round((REVENUS[ressource]*niveau+(genre==='cite'?REVENUS.cite[ressource]:0))*facteur);
  return {ressource,base,gain,parMinute:base+gain,fixes,affectes,plafond,facteur};
}
export function rempartsMax(state, id) {
  let total = GENRES[PLACES[id].genre].remparts * PLACES[id].niveau;
  for (let k = 0; k < state.places[id].fortification; k++) total += FORTIFICATIONS[k].remparts;
  return total;
}
export const blocageRestant = (state, id) => Math.max(0, (state.places[id].blocage?.fin ?? 0) - state.pas);
// Ni les soldats bloqués ni ceux qui travaillent ne partent en armée.
export function disponibles(state, id) {
  const { garnison, blocage } = state.places[id], bloquee = blocageRestant(state, id) > 0, armes = combattants(state, id);
  return Object.fromEntries(TYPES.map(t => [t, Math.min(armes[t], bloquee ? Math.max(0, garnison[t] - blocage.troupes[t]) : garnison[t])]));
}

// Trêve d'absence, sur une place ou un ouvrage du joueur : sa cité pendant toute l'absence, le reste pendant les premières heures.
export function enTreve(state, cible) {
  if (!state.veille || !state.joueur) return false;
  const place = Object.hasOwn(PLACES, cible) ? cible : null;
  if ((place ? state.places[place].proprio : ouvrageDe(state, cible)?.royaume) !== state.joueur) return false;
  return place === ROYAUMES[state.joueur].cite || state.veille <= REGLES.treveAbsencePas;
}
// La trêve n'empêche que les attaques nouvelles : un combat engagé avant le départ se poursuit, cité comprise, et peut être rejoint.
export function protegee(state, cible) {
  if (!enTreve(state, cible)) return false;
  const place = Object.hasOwn(PLACES, cible);
  return !combatDe(state, place ? 'place' : 'ouvrage', place ? cible : ouvrageDe(state, cible).id);
}

// Seuls les surplus de production passive s'arrêtent. Commerce et butin restent acquis.
export function capacite(state,royaume,territoires=placesDe(state,royaume).length){
  const n=state.royaumes[royaume].palier+Math.max(0,territoires-1)/10;
  return Object.fromEntries(RESSOURCES.map(k=>[k,Math.round(ENTREPOTS[k]*n)]));
}
// Par minute, entretien déduit.
export function revenus(state, royaume) {
  const total = { ble: 0, bois: 0, fer: 0, or: 0 };
  let entretien = 0, territoires=0;
  const nourrir = (troupes, ration) => { for (const t of TYPES) entretien += troupes[t] * UNITES[t].entretien * ration; };
  for (const id of IDS_PLACES) {
    const place = state.places[id];
    if (place.proprio !== royaume) continue;
    territoires++;
    const { ressource, parMinute, facteur } = productionGarnison(state, id);
    total[ressource] += parMinute;
    if (PLACES[id].genre === 'cite') for (const r of RESSOURCES) if(r!==ressource)total[r] += Math.round(REVENUS.cite[r]*facteur);
    if(place.batiments){
      for(const type of ['ferme','mine','port']){
        if(!place.batiments[type]) continue;
        const cle=type==='mine'?place.batiments.mine:type==='ferme'?'ble':'or';
        total[cle]+=TRAVAUX[type].revenu[cle];
      }
    }
    nourrir(place.garnison, 1);
    nourrir(place.blesses, 1);
  }
  for (const id in state.marches) if (state.marches[id].royaume === royaume) {
    nourrir(state.marches[id].troupes, LOGISTIQUE.rationCampagne);
    nourrir(state.marches[id].blesses, LOGISTIQUE.rationCampagne);
  }
  for(const id in state.vols)if(state.vols[id].royaume===royaume)entretien+=state.vols[id].nombre*UNITES.paras.entretien*LOGISTIQUE.rationCampagne;
  for(const id in state.convois){
    const c=state.convois[id];
    if(c.royaume===royaume&&c.troupes)nourrir(c.troupes,LOGISTIQUE.rationCampagne);
  }
  const capacites=capacite(state,royaume,territoires);
  const facteur = state.royaumes[royaume].production * (estIA(state, royaume) ? DIFFICULTES[state.difficulte].revenusIA : 1);
  for (const r of RESSOURCES) {
    const net=Math.round(total[r]*facteur-(r==='ble'?entretien:0));
    total[r]=Math.min(net,Math.max(0,capacites[r]-state.royaumes[royaume].ressources[r]));
  }
  return total;
}

// ---------- Ouvrages de campagne ----------

// Une marche, un ouvrage se désignent par leur identifiant ou par l'objet lui-même.
export const enMarche = (state, m) => (typeof m === 'string' ? state.marches[m] : m);
const ouvrageDe = (state, o) => (typeof o === 'string' ? state.ouvrages[o] : o);
const refus = raison => ({ ok: false, raison });
// Les revenus tombent par fractions : la marge couvre leurs arrondis binaires, jamais une unité entière.
export const manque = (ressources, cout) => RESSOURCES.some(r => ressources[r] + 1e-6 < (cout[r] ?? 0));

export const ouvragesDe = (state, royaume) => Object.keys(state.ouvrages).filter(id => state.ouvrages[id].royaume === royaume);
export const acheve = o => !o.chantier && o.solidite > 0;
export function segmentDe(o) {
  const dx = Math.cos(o.angle) * OUVRAGES.section.longueur / 2, dy = Math.sin(o.angle) * OUVRAGES.section.longueur / 2;
  return [[o.x - dx, o.y - dy], [o.x + dx, o.y + dy]];
}
// Distance d'un point à l'ouvrage : à son segment pour une section, à son centre sinon.
export function ecartOuvrage(o, x, y) {
  if (o.genre !== 'section') return Math.hypot(o.x - x, o.y - y);
  const ux = Math.cos(o.angle), uy = Math.sin(o.angle), demi = OUVRAGES.section.longueur / 2;
  const t = Math.max(-demi, Math.min(demi, (x - o.x) * ux + (y - o.y) * uy));
  return Math.hypot(o.x + ux * t - x, o.y + uy * t - y);
}

export function chez(state, royaume, x, y) {
  const zone = zoneEn(x, y);
  return zone !== null && state.places[TERRITOIRES[zone].place].proprio === royaume;
}
export function posteProche(state, royaume, x, y) {
  for (const id in state.ouvrages) {
    const o = state.ouvrages[id];
    if (o.genre === 'avantposte' && o.royaume === royaume && acheve(o) && Math.hypot(o.x - x, o.y - y) <= OUVRAGES.avantposte.rayon) return true;
  }
  return false;
}

// Raison qui interdit ce genre d'ouvrage en ce point, ou null.
export function emplacement(state, royaume, genre, x, y) {
  const proche = MONDE.places.find(p => Math.hypot(p.x - x, p.y - y) < OUVRAGES.ecart);
  if (proche) return 'Trop près ' + dePlace(proche.id) + '.';
  for (const id in state.ouvrages) if (Math.hypot(state.ouvrages[id].x - x, state.ouvrages[id].y - y) < OUVRAGES.ecart) return "Trop près d'un autre ouvrage.";
  const chezSoi = chez(state, royaume, x, y);
  if (genre === 'avantposte') return chezSoi ? 'Un avant-poste se bâtit hors de vos territoires.' : null;
  if (genre === 'section') return chezSoi ? null : 'Une section de frontière se bâtit dans vos territoires.';
  return chezSoi || posteProche(state, royaume, x, y) ? null : "Un bunker se bâtit dans vos territoires ou près d'un de vos avant-postes.";
}

export function peutBatir(state, marche, genre) {
  const m = enMarche(state, marche), regle = Object.hasOwn(OUVRAGES, genre) && typeof OUVRAGES[genre] === 'object' ? OUVRAGES[genre] : null;
  if (!m) return refus('Armée inconnue.');
  if (!regle) return refus('Ouvrage inconnu.');
  if (m.combat) return refus("L'armée est au combat.");
  if (m.route.length) return refus("L'armée doit être arrêtée.");
  if (m.troupes.ingenieurs < regle.ingenieurs) return refus('Il faut ' + regle.ingenieurs + ' ingénieurs valides sur place.');
  const batis = ouvragesDe(state, m.royaume).filter(id => state.ouvrages[id].genre === genre).length;
  if (batis >= regle.max) return refus('Votre royaume tient déjà ' + regle.max + ' ouvrages de ce genre.');
  const lieu = emplacement(state, m.royaume, genre, m.x, m.y);
  if (lieu) return refus(lieu);
  return manque(state.royaumes[m.royaume].ressources, regle.cout) ? refus('Ressources insuffisantes.') : { ok: true };
}

// Marche qui fait avancer le chantier : arrêtée, hors combat, avec les ingénieurs requis, au centre de l'ouvrage.
export function batisseur(state, o) {
  for (const k in state.marches) {
    const m = state.marches[k];
    if (m.royaume === o.royaume && !m.combat && !m.route.length && m.troupes.ingenieurs >= OUVRAGES[o.genre].ingenieurs
      && Math.hypot(m.x - o.x, m.y - o.y) <= COMBAT.portee) return m;
  }
  return null;
}
export function chantierActif(state, ouvrage) {
  const o = ouvrageDe(state, ouvrage);
  return Boolean(o?.chantier && batisseur(state, o));
}

// Marches qui défendent une place (armée aux portes) ou un ouvrage : libres, ou déjà engagées dans son combat.
export function gardiens(state, cible) {
  const place = Object.hasOwn(PLACES, cible) ? cible : null, o = place ? null : ouvrageDe(state, cible), liste = [];
  const royaume = place ? state.places[place].proprio : o?.royaume;
  if (!royaume) return liste;
  const combat = combatDe(state, place ? 'place' : 'ouvrage', place ?? o.id)?.id;
  for (const k in state.marches) {
    const m = state.marches[k];
    if (m.royaume !== royaume || m.repli >= state.pas || (m.combat && m.combat !== combat)) continue;
    if ((place ? Math.hypot(m.x - PLACES[place].x, m.y - PLACES[place].y) : ecartOuvrage(o, m.x, m.y)) <= COMBAT.porteeGarde) liste.push(m);
  }
  return liste.sort((a, b) => (a.id < b.id ? -1 : 1));
}
// Marches ennemies qui visent l'ouvrage ou s'en approchent.
export function menaces(state, ouvrage) {
  const o = ouvrageDe(state, ouvrage), liste = [];
  if (o) for (const k in state.marches) {
    const m = state.marches[k];
    if (m.royaume !== o.royaume && ((m.cible?.genre === 'ouvrage' && m.cible.id === o.id) || ecartOuvrage(o, m.x, m.y) < OUVRAGES.alerte)) liste.push(m);
  }
  return liste;
}

// ---------- Sauvegardes ----------

// Les nouvelles troupes sont initialisées dans toutes les réserves, y compris les blocages.
export function migrer(state) {
  if (state?.version === VERSION_REGLES) return state;
  if (![5,6,7,8,9].includes(state?.version) || !state.places || !state.royaumes) return null;
  const initiales=nouvellePartie().places;
  for(const p of LEVANT)state.places[p.id]??=initiales[p.id];
  state.convois??={};
  const completer = troupes => { if(troupes){troupes.ingenieurs ??= 0;troupes.paras ??= 0;} };
  for (const r of Object.values(state.royaumes)) {
    r.flotte??=flotteInitiale();
    completer(r.hopital);
    r.camions ??= 0;
    r.fabrication ??= null;
  }
  for (const p of Object.values(state.places)) [p.garnison, p.blesses, p.blocage?.troupes, p.auTravail, p.postes].forEach(completer);
  for (const m of Object.values(state.marches)) {
    completer(m.troupes);
    completer(m.blesses);
    if(m.cible?.genre==='camp')m.cible.mode??='piller';
    m.vivres ??= 1;
    m.camions ??= 0;
  }
  for (const c of Object.values(state.camps)) completer(c.troupes);
  for (const p of Object.values(state.places)) {
    if(p.rappel)p.rappel.fin=Math.min(p.rappel.fin,state.pas+GENRES.rappelPas);
  }
  state.ouvrages ??= {};
  state.version = VERSION_REGLES;
  return state;
}

// ---------- Textes, journal, fin ----------

export function nomRoyaume(id) {
  const { article, court } = ROYAUMES[id];
  return /['’]$/.test(article) ? article + court : article.trim() + ' ' + court;
}
export const majuscule = texte => texte[0].toUpperCase() + texte.slice(1);
// « Brumeval », « le fort de Brumeval » ; « de Brumeval », « du fort de Brumeval ».
export const nomPlace = id => PLACES[id].nom.replace(/^(Fort|Col) /, (_, genre) => 'le ' + genre.toLowerCase() + ' ');
export function dePlace(id) {
  const nom = nomPlace(id);
  return nom.startsWith('le ') ? 'du ' + nom.slice(3) : (/^[aeiouyàâéèêëîïôûœ]/i.test(nom) ? "d'" : 'de ') + nom;
}

export function noter(state, type, texte, royaumes, levee) {
  state.journal.push({ pas: state.pas, type, texte, royaumes, ...levee });
  if (state.journal.length > REGLES.journal) state.journal.shift();
}

export function verifierFin(state) {
  if (state.fin) return;
  const tenant = state.places[ROYAUMES[IDS_ROYAUMES[0]].cite].proprio;
  if (state.joueur && !state.royaumes[state.joueur].vivant) {
    state.fin = { vainqueur: state.places[ROYAUMES[state.joueur].cite].proprio, raison: 'chute', pas: state.pas };
  } else if (tenant && IDS_ROYAUMES.every(id => state.places[ROYAUMES[id].cite].proprio === tenant)) {
    state.fin = { vainqueur: tenant, raison: 'conquete', pas: state.pas };
  } else return;
  const { vainqueur, raison } = state.fin;
  noter(state, 'fin', raison === 'chute' ? 'Votre cité est tombée. La campagne est perdue.'
    : majuscule(nomRoyaume(vainqueur)) + ' tient toutes les cités du continent.', [vainqueur]);
}
