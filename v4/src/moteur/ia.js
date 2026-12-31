// Royaumes rivaux. Une IA lit la même carte que le joueur et n'agit que par appliquerOrdre ; son seul bonus est dans revenus().
import { missions } from './marine.js';
import { capacite } from './etat.js';
import { MER } from './regles.js';
import { MONDE, DETROIT } from './monde.js';
import { aEcole, refusChef, nombreArmees, refusFormation } from './commandement.js';
import { SAUT, TEMPS, UNITES, TYPES, FORTIFICATIONS, COMBAT, CITE, LOGISTIQUE, OUVRAGES, IA, REGLES } from './regles.js';
import { GENRES } from './genres.js';
import { trouverRoute, franchissable } from './chemins.js';
import { PLACES, ROYAUMES, IDS_PLACES, troupesVides, empreinte, royaumesVivants, placesDe, marchesTriees, marchesDe, effectif, puissance, revenus, lotMax, combatDe, disponibles, enTreve, gardiens, ouvragesDe, emplacement } from './etat.js';
import { prevoirCombat, defenseurs, pasDeRoute, ravitaillee, autonomieRestante, troupesDuCote, ajouterTroupes, prelever } from './marches.js';
import { destinations, equipeLocale } from './infrastructures.js';
import { appliquerOrdre } from './ordres.js';

const { pasParMinute: MINUTE, pasParHeure: HEURE, pasParJour: JOUR } = TEMPS;

// garde et marge multiplient IA.gardeCite et IA.marge ; attente : jours ajoutés à IA.citeAvantJour avant de songer à une cité rivale,
// et jusqu'à HESITATION de plus, tirés par partie et par royaume.
const TEMPERAMENTS = {
  prudent: { garde: 1.2, marge: 1.25, attente: 4, batisseur: true, epargne: 0.5 },   // il borde sa frontière d'ouvrages
  equilibre: { garde: 1, marge: 1, attente: 3 },
  conquerant: { garde: 0.7, marge: 0.85, attente: 2 },
};
const HESITATION = 5;
const COMPOSITION = { infanterie: 0.65, cavalerie: 0.2, artillerie: 0.15 };
const INGENIEURS = 120, INGENIEURS_FRONTIERE = 600;   // ingénieurs entretenus après le premier jour : pour un avant-poste ; pour une section (bâtisseur)
const CAMIONS = 0.2;         // part des forces que le parc doit pouvoir porter
const VIVRES = 0.7;          // part de ses vivres qu'une armée engage dans une campagne ; le reste sert au retour
const AVANCE = 130;          // les ouvrages de frontière se bâtissent à cette distance de la place menacée, vers le rival
const APPROCHE = 125;        // et l'avant-poste d'un siège à cette distance de la cité visée
const LEVEE = 200;           // soldats par levée : de petites levées gardent l'armée équilibrée
const LEVEE_MIN = 50;
const EPARGNE = 0.25;        // part du revenu en fer réservée aux ouvrages
const MINUTES_PALIER = 30;
const MINUTES_SECTION = 140;  // horizon d’épargne avant de préférer un bunker
const GARNISON = 150;        // garnison souhaitée dans une place, par niveau
const MARCHE_MIN = 200;      // en dessous, une armée ne part pas
const BLESSES_MAX = 0.25;    // au-delà de cette part de blessés, une armée rentre les faire soigner
const ALERTE = 320;          // distance à laquelle une marche ennemie menace une cité (moitié pour une autre place)
const RAPPEL = 900;          // les marches plus lointaines ne reviennent pas défendre
const RAYON_COURT = 450;     // pour les camps et les armées ennemies
const FRONTIERE = 450;       // une place est exposée si un rival en tient une à cette distance
const EXAMINEES = 8, ROUTES = 3;    // cibles éprouvées, puis routes calculées, par choix
const PAUSE = 9 * HEURE;            // entre deux conquêtes, le temps d'installer la garnison
const POIDS_RIVAL = 2;       // une place rivale doit être deux fois plus proche qu'une neutre pour être préférée
const PROJET = 6 * HEURE, REPOS = HEURE;   // durée d'un projet, puis pause avant le suivant
const PRUDENCE = 3 * JOUR;   // la chute d'un royaume met tous les autres sur la défensive pendant ce temps
const PORTEE_NEUTRE = 500;   // une place neutre trop forte pour une seule armée peut être l'objet d'un projet à cette distance
const MARGE_CITE = 1.8;      // multiplie la marge exigée contre une cité
const SIEGE = 10 * MINUTE;   // l'artillerie emmenée doit ouvrir les remparts d'une cité dans ce délai
const GARDE_CITE = 3000, GARDE_PAR_JOUR = 600;   // puissance gardée dans une cité tenue, plafonnée par IA.gardeCite

const ecart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const CAMPS = Object.fromEntries(MONDE.camps.map(c => [c.id, c]));
const A_FRONTIERE = Object.fromEntries(MONDE.places.map(p => [p.id, IDS_PLACES.filter(id => id !== p.id && ecart(p, PLACES[id]) < FRONTIERE)]));

export function jouerIA(state, royaume) {
  const r = state.royaumes[royaume];
  if (state.fin || !r.vivant) return;
  if (!r.memoire.temperament) {
    const noms = Object.keys(TEMPERAMENTS);
    Object.assign(r.memoire, {
      temperament: noms[Math.floor(empreinte(state, 'temperament ' + royaume) * noms.length)], departs: {}, projet: null, repos: 0,
      vivants: royaumesVivants(state).length, conquete: 0, epargne: 0, hesitation: HESITATION * empreinte(state, 'hesitation ' + royaume),
    });
  }
  r.memoire.missions ??= {};   // marche → ouvrage qu'elle va bâtir et garder
  const s = { state, royaume, r, memoire: r.memoire, caractere: TEMPERAMENTS[r.memoire.temperament], cite: PLACES[ROYAUMES[royaume].cite] };
  s.ordre = (type, champs) => appliquerOrdre(state, { type, royaume, ...champs });
  s.miennes = placesDe(state, royaume);
  s.forces = forces(s);
  s.puissance = puissance(s.forces);
  s.menaces = releverMenaces(s);
  s.alerte = citeEnDanger(s);
  s.voulu = ouvrageVoulu(s);
  recruter(s);
  amenager(s);
  // Les travaux ne doivent pas absorber la réserve de défense.
  if(!s.alerte && r.ressources.fer>=900 && r.ressources.bois>=1000 && state.pas>JOUR){
    for(const place of s.miennes){
      if(state.places[place].projet || equipeLocale(state,place)<50)continue;
      const liste=['caserne','mine','port','usine','ferme'];
      if(!aEcole(state,royaume))liste.unshift('ecole');
      if(!s.miennes.some(id=>state.places[id].batiments?.aerodrome))liste.splice(1,0,'aerodrome');
      if(revenus(state,royaume).ble<40)liste.unshift('ferme');
      if(liste.some(batiment=>s.ordre('amenager',{place,batiment}).ok)) break;
      if(destinations(state,place).some(destination=>s.ordre('amenager',{place,batiment:'rail',destination}).ok))break;
    }
  }
  amiraute(s);
  suivreProjet(s);
  conduireMarches(s);
  leverMarches(s);
}

function amiraute({state:s,royaume,r,ordre,cite,memoire,alerte}){
  const ia=MER.ia;
  if(alerte||s.pas<ia.debut||s.pas<(memoire.mer||0))return;
  memoire.mer=s.pas+IA.pas;
  const place=cite.id,argent=r.ressources,ports=Object.keys(MER.marches);
  const achat=argent.ble<ia.reserve;
  if(achat&&argent.bois<ia.bois&&argent.fer<ia.fer&&argent.or<ia.or)return;
  const groupe=missions(s,royaume);
  const max=capacite(s,royaume);
  const taux=id=>{const k=MER.marches[id].cle;return argent[k]/max[k];};
  ports.sort((a,b)=>taux(a)-taux(b));
  if(!achat&&s.pas>=ia.expedition&&!memoire.expedition&&!groupe.some(c=>c.mission!=='course')){
    const destination=ports.find(id=>!s.places[id].proprio&&!combatDe(s,'place',id)&&
      !Object.values(s.convois).some(c=>c.destination===id&&c.troupes));
    if(destination&&disponibles(s,place).infanterie>=ia.contingent*2&&
       ordre('envoyer',{place,troupes:{infanterie:ia.contingent},cible:{genre:'place',id:destination}}).ok){
      memoire.expedition=true;return;
    }
  }
  if(argent.bois>ia.bois&&argent.fer>ia.fer&&argent.or>ia.or&&!r.flotte.chantier){
    const premier=empreinte(s,royaume+'mer')<.5?'corsaire':'croiseur';
    const navire=[premier,'corsaire','croiseur'].find(n=>!r.flotte[n]);
    if(navire)ordre('navire',{navire});
  }
  const cible=Object.values(s.convois).find(c=>c.mission==='commerce'&&!c.escorte&&c.royaume!==royaume&&c.debut+c.duree>=s.pas+MER.chasse);
  if(r.flotte.corsaire&&cible)ordre('mer',{place,mission:'course',destination:cible.destination});
  if(achat){
    if(revenus(s,royaume).ble>=0)return;
    ports.reverse();
  }else if(s.pas<(memoire.echange||0)||argent.ble+revenus(s,royaume).ble*ia.intervalle/MINUTE<ia.reserve+MER.ble)return;
  for(const destination of ports){
    const menace=Object.values(s.convois).some(c=>c.royaume!==royaume&&c.destination===destination&&c.mission==='course'&&!c.prise);
    const escorte=r.flotte.croiseur&&argent.or>=MER.escorte&&(achat||menace||taux(destination)<ia.urgence);
    if((achat||taux(destination)<1)&&ordre('mer',{place,destination,mission:'commerce',escorte,achat}).ok){
      memoire.echange=s.pas+ia.intervalle;break;
    }
  }
}

// ---------- Lecture de la situation ----------

const marge = s => IA.marge * s.caractere.marge;
const garnisonVoulue = id => GARNISON * PLACES[id].niveau;
const bouge = (m, cible) => m.cible?.genre === cible.genre && m.cible.id === cible.id;
const exposee = ({ state, royaume }, id) => A_FRONTIERE[id].some(v => state.places[v].proprio && state.places[v].proprio !== royaume);

// Marches ennemies proches d'une place du royaume, ou dont la route visible y mène.
function releverMenaces({ state, royaume, miennes }) {
  const menaces = [];
  for (const m of marchesTriees(state)) {
    if (m.royaume === royaume) continue;
    const [x, y] = m.route.at(-1) ?? [m.x, m.y];
    const visee = miennes.find(id => ecart({ x, y }, PLACES[id]) <= COMBAT.portee && ecart(m, PLACES[id]) < RAPPEL)
      ?? miennes.find(id => ecart(m, PLACES[id]) < (PLACES[id].genre === 'cite' ? ALERTE : ALERTE / 2));
    if (visee) menaces.push({ marche: m, place: visee });
  }
  return menaces;
}

function citeEnDanger({ state, cite, menaces }) {
  const assaut = troupesVides();
  for (const { marche, place } of menaces) if (place === cite.id) ajouterTroupes(assaut, marche.troupes);
  return effectif(assaut) > 0 && prevoirCombat(state, assaut, { genre: 'place', id: cite.id }).issue !== 'defavorable';
}

function forces({ state, royaume, miennes }) {
  const total = troupesVides();
  for (const id of miennes) ajouterTroupes(total, state.places[id].garnison);
  for (const m of marchesDe(state, royaume)) ajouterTroupes(total, m.troupes);
  for(const c of missions(state,royaume))if(c.troupes)ajouterTroupes(total,c.troupes);
  return total;
}

// Troupes qu'une place peut céder sans se dégarnir, artillerie d'abord : elle sert mieux contre des remparts.
function surplus(s, id) {
  const { garnison } = s.state.places[id], cite = PLACES[id].genre === 'cite';
  if ((id === s.cite.id ? s.alerte : s.menaces.some(m => m.place === id)) || combatDe(s.state, 'place', id)) return troupesVides();
  const libres = disponibles(s.state, id);
  libres.ingenieurs = 0;   // ils ne partent que pour bâtir
  let reste = Math.min(puissance(garnison) - (cite ? gardeCite(s) : garnisonVoulue(id) * 1.2), puissance(libres));
  if (reste <= 0) return troupesVides();
  const valeur = (UNITES.artillerie.attaque + UNITES.artillerie.defense) / 2;
  const artillerie = Math.min(libres.artillerie, Math.floor(reste / valeur));
  reste -= artillerie * valeur;
  const mobiles = { ...libres, artillerie: 0 }, part = effectif(mobiles) ? Math.min(1, reste / puissance(mobiles)) : 0;
  return { infanterie: Math.floor(libres.infanterie * part), cavalerie: Math.floor(libres.cavalerie * part), artillerie, ingenieurs: 0, paras: Math.floor(libres.paras*part) };
}

function gardeCite(s) {
  // La part gardée se partage entre les cités tenues, sinon un royaume qui en a trois n'aurait plus d'armée.
  const cites = s.miennes.filter(id => PLACES[id].genre === 'cite').length;
  return Math.min(IA.gardeCite * s.caractere.garde * s.puissance / cites, GARDE_CITE + GARDE_PAR_JOUR * s.state.pas / JOUR);
}

// ---------- Recrutement, travail, fortifications ----------

function recruter(s) {
  const { r, state, royaume } = s, total = { ...s.forces }, gains = revenus(state, royaume);
  // Une part du fer est mise de côté pour les ouvrages, sinon les levées prendraient tout.
  s.memoire.epargne = Math.min(r.ressources.fer, s.memoire.epargne + (s.caractere.epargne ?? EPARGNE) * gains.fer * IA.pas / MINUTE);
  for (const { type, nombre } of r.recrutements) total[type] += nombre;
  const voulus = state.pas < JOUR ? 0 : s.caractere.batisseur && state.pas > 3 * JOUR ? INGENIEURS_FRONTIERE : INGENIEURS;
  // Seuls comptent les ingénieurs de la cité et des marches : ceux qu'une campagne a dispersés dans les autres places n'en sortiront plus.
  const disperses = s.miennes.reduce((n, id) => n + (id === s.cite.id ? 0 : state.places[id].garnison.ingenieurs), 0);
  let ble = gains.ble - r.recrutements.reduce((n, l) => n + l.nombre * UNITES[l.type].entretien, 0);
  const pistes=s.miennes.filter(p=>state.places[p].batiments?.aerodrome);
  const cibles=pistes.length?{...COMPOSITION,paras:.1}:COMPOSITION;
  for (;;) {
    // On attend de pouvoir lever le type qui manque le plus, sinon l'infanterie prendrait tout le fer.
    const unite = total.ingenieurs - disperses < voulus ? 'ingenieurs' : Object.keys(cibles).sort((a,b)=>total[a]/cibles[a]-total[b]/cibles[b])[0], { cout, entretien } = UNITES[unite];
    const payable = cle => Math.floor((r.ressources[cle] - (cle === 'fer' ? s.memoire.epargne : 0)) / cout[cle]);
    const nombre = Math.min(LEVEE, lotMax(state, royaume), ...Object.keys(cout).map(payable));
    if (nombre < LEVEE_MIN || (ble < nombre * entretien && r.ressources.ble < 20 * -ble + 4000)) return;
    // Renforcer en priorité une ville du front si elle dispose du bâtiment adapté.
    const avance=unite==='paras'?pistes[0]:unite!=='ingenieurs'&&s.miennes.find(id=>id!==s.cite.id &&
      !refusFormation(state,royaume,id,unite) && exposee(s,id) && effectif(state.places[id].garnison)<garnisonVoulue(id)*2);
    if(!s.ordre('recruter',{unite,nombre,place:avance||s.cite.id}).ok)return;
    total[unite] += nombre;
    ble -= nombre * entretien;
  }
}

// Ouvrage de campagne auquel le royaume réserve son fer : l'avant-poste d'un siège de cité, sinon la frontière d'un bâtisseur.
function ouvrageVoulu(s) {
  const { state, royaume, memoire } = s, compte = genre => ouvragesDe(state, royaume).filter(id => state.ouvrages[id].genre === genre).length;
  if (memoire.projet && PLACES[memoire.projet.cible].genre === 'cite') return compte('avantposte') < OUVRAGES.avantposte.max ? 'avantposte' : null;
  if (!s.caractere.batisseur || state.pas < JOUR || !frontiere(s)) return null;
  // Une section si l'économie peut la financer, sinon un bunker. Alterner les deux.
  const riche = s.caractere.epargne * revenus(state, royaume).fer * MINUTES_SECTION >= OUVRAGES.section.cout.fer;
  const genres = riche && compte('bunker') >= compte('section') ? ['section', 'bunker'] : ['bunker', 'section'];
  return genres.find(genre => compte(genre) < OUVRAGES[genre].max && (genre === 'bunker' || riche)) ?? null;
}
function abordable({ r, memoire }, genre, ingenieurs) {
  const { cout, ingenieurs: requis } = OUVRAGES[genre];
  return ingenieurs >= requis && memoire.epargne >= cout.fer && r.ressources.bois >= cout.bois && r.ressources.or >= (cout.or ?? 0);
}

// Place du royaume la plus proche d'une place rivale, et cette rivale : la frontière la plus menacée.
function frontiere({ state, royaume, miennes }) {
  let choix = null;
  for (const id of miennes) for (const vers of A_FRONTIERE[id]) {
    const rival = state.places[vers].proprio, d = ecart(PLACES[id], PLACES[vers]);
    if (rival && rival !== royaume && !(choix && choix.d <= d)) choix = { d, frontiere: id, vers };
  }
  return choix;
}
// Prochain emplacement libre de la ligne d'ouvrages, en avant de la place et face au rival.
function prochainSite(s, { frontiere: id, vers }, ingenieurs) {
  const genre = s.voulu, F = PLACES[id], d = ecart(F, PLACES[vers]), ux = (PLACES[vers].x - F.x) / d, uy = (PLACES[vers].y - F.y) / d;
  if (!genre || genre === 'avantposte' || !abordable(s, genre, ingenieurs)) return null;
  for (const k of [0, 1, -1, 2, -2]) {
    const x = F.x + ux * AVANCE - uy * k * OUVRAGES.section.longueur, y = F.y + uy * AVANCE + ux * k * OUVRAGES.section.longueur;
    if (franchissable(x, y) && !emplacement(s.state, s.royaume, genre, x, y)) return { genre, x, y };
  }
  return null;
}
// Emplacement de l'avant-poste d'un siège : sur la route, devant la cité visée.
function sitePoste(s, base, cible) {
  const C = PLACES[cible], route = trouverRoute(PLACES[base], C);
  if (disponibles(s.state, base).ingenieurs < INGENIEURS || !abordable(s, 'avantposte', INGENIEURS) || !route) return null;
  const [px, py] = route.points.at(-2) ?? [PLACES[base].x, PLACES[base].y], d = Math.hypot(px - C.x, py - C.y);
  const x = C.x + (px - C.x) * APPROCHE / d, y = C.y + (py - C.y) * APPROCHE / d;
  return d > APPROCHE && franchissable(x, y) && !emplacement(s.state, s.royaume, 'avantposte', x, y) ? { x, y } : null;
}

// Au travail à l'arrière, sous les armes à la frontière ; les ouvrages vont à la cité et aux places exposées.
function amenager(s) {
  const { state, r, royaume, miennes, cite, memoire } = s, jours = state.pas / JOUR;
  const batir = (type, champs, fer) => {
    if (s.ordre(type, champs).ok) memoire.epargne = Math.max(0, memoire.epargne - fer);
  };
  // La cité s'élève quand le palier coûte moins de quelques jours de revenus ; les autres dépenses attendent alors leur tour.
  const palier = CITE.paliers[r.palier], gains = revenus(state, royaume);
  const reserve = s.voulu ? OUVRAGES[s.voulu].cout.fer : 0;   // le fer d'un ouvrage de campagne passe avant le reste
  const elever = palier && !r.elevation && !reserve && ['bois', 'fer', 'or'].every(c => palier.cout[c] <= r.ressources[c] + MINUTES_PALIER * gains[c]);
  if (elever) batir('elever', {}, palier.cout.fer);
  // Des camions pour la défense et les renforts : la moitié de l'épargne au plus.
  const { cout, lot, soldats } = LOGISTIQUE.camion, enRoute = marchesDe(state, royaume).reduce((n, m) => n + m.camions, 0);
  const camions = Math.min(Math.ceil(CAMIONS * effectif(s.forces) / soldats) - r.camions - enRoute, lot * r.palier,
    Math.floor((memoire.epargne - reserve) / 2 / cout.fer), Math.floor(r.ressources.bois / cout.bois));
  if (!elever && !r.fabrication && camions >= 10) batir('fabriquer', { nombre: camions }, camions * cout.fer);
  for (const id of miennes) {
    const place = state.places[id], front = exposee(s, id), garnison = effectif(place.garnison);
    // Les travailleurs ne partent pas en armée : seule travaille la garnison qui doit rester, et la cité seulement si le blé manque.
    const utile = id === cite.id ? (gains.ble < 0 ? 0.5 : 0) : Math.min(GENRES.travailMax, Math.floor(10 * garnisonVoulue(id) * 1.2 / (garnison || 1)) / 10);
    const part = s.menaces.some(m => m.place === id) ? 0 : front ? Math.min(0.2, utile) : utile;
    if (part !== (place.rappel?.part ?? place.travail)) s.ordre('affecter', { place: id, part });
    const voulu = id === cite.id ? 1 + jours / 2 : front ? 1 + jours / 4 : 0, suivant = FORTIFICATIONS[place.fortification];
    const permis = suivant && !place.chantier && place.fortification + 1 <= voulu && (!reserve || memoire.epargne - suivant.cout.fer >= reserve);
    if (!elever && permis) batir('fortifier', { place: id }, suivant.cout.fer);
  }
}

// ---------- Choix d'une cible ----------

// Plus petite part des troupes qui l'emporte nettement, ou null.
function suffisant(s, troupes, cible, parts) {
  const place = cible.genre === 'place' ? s.state.places[cible.id] : null, cite = place && PLACES[cible.id].genre === 'cite';
  const renforts = place ? gardiens(s.state, cible.id) : [];   // defenseurs() compte déjà les gardes d'un ouvrage
  const defense = renforts.reduce((n, m) => n + puissance(m.troupes), puissance(defenseurs(s.state, cible)));
  const exigence = marge(s) * (cite ? MARGE_CITE : 1) * defense;
  for (const part of parts) {
    const envoi = part === 1 ? troupes : Object.fromEntries(TYPES.map(t => [t, Math.floor(troupes[t] * part)]));
    if (effectif(envoi) < MARCHE_MIN || puissance(envoi) < exigence) continue;
    if (cite && envoi.artillerie * UNITES.artillerie.siege * SIEGE < place.remparts) continue;
    if (prevoirCombat(s.state, envoi, cible).issue === 'favorable') return envoi;
  }
  return null;
}

function cibles(s, ou) {
  const { state, royaume } = s, liste = [];
  const prises = marchesDe(state, royaume).filter(m => m !== ou).map(m => m.cible).filter(Boolean);
  const proposer = (genre, id, lieu, rayon, poids) => {
    if((ou.x>=DETROIT)!==(lieu.x>=DETROIT))return;
    const d = ecart(ou, lieu);
    if (d < rayon && !prises.some(c => c.genre === genre && c.id === id)) liste.push({ genre, id, x: lieu.x, y: lieu.y, poids, note: d * poids });
  };
  // Une conquête à la fois : il faut le temps d'installer la garnison. Une cité ne se prend que par un projet.
  if (state.pas >= s.memoire.conquete) for (const id of IDS_PLACES) {
    const { proprio } = state.places[id];
    if (proprio !== royaume && PLACES[id].genre !== 'cite' && !enTreve(state, id)) proposer('place', id, PLACES[id], Infinity, (proprio ? POIDS_RIVAL : 1) - 0.1 * PLACES[id].niveau);
  }
  const reserve=capacite(state,royaume);
  if(s.r.ressources.ble<IA.bleUrgent||Object.keys(reserve).filter(k=>s.r.ressources[k]<reserve[k]*IA.besoinVillage).length>=2)
    for (const id in CAMPS) if (state.camps[id].retour === null) proposer('camp', id, CAMPS[id], RAYON_COURT, 1);
  for (const { marche } of s.menaces) proposer('marche', marche.id, marche, RAYON_COURT, 0.5);
  // Chantiers et ouvrages ennemis à sa portée : ceux qui gênent, pourvu qu'ils soient assez mal gardés pour ses troupes.
  for (const id in state.ouvrages) {
    const o = state.ouvrages[id];
    if (o.royaume !== royaume && !enTreve(state, o)) proposer('ouvrage', id, o, RAYON_COURT, 1);
  }
  return liste.sort((a, b) => a.note - b.note || empreinte(state, royaume + a.genre + a.id) - empreinte(state, royaume + b.genre + b.id)).slice(0, EXAMINEES);
}

function choisirCible(s, ou, troupes, divisible) {
  let choix = null, routes = 0;
  for (const c of cibles(s, ou)) {
    // L'artillerie ralentit la marche et ne sert que contre des remparts.
    const dispo = divisible && c.genre !== 'place' ? { ...troupes, artillerie: 0 } : troupes;
    const envoi = suffisant(s, dispo, c, divisible ? [0.4, 0.7, 1] : [1]);
    const route = envoi && trouverRoute(ou, c);
    if (!route) continue;
    const trajet = pasDeRoute(s.state, s.royaume, envoi, ou, route.points), note = trajet * c.poids;
    // Aller, combattre, et garder de quoi revenir : sinon la cible est hors d'atteinte.
    if (trajet + prevoirCombat(s.state, envoi, c).pas > VIVRES * LOGISTIQUE.autonomiePas * (ou.vivres ?? 1)) continue;
    if (!choix || note < choix.note) choix = { note, troupes: envoi, cible: { genre: c.genre, id: c.id } };
    if (++routes === ROUTES) break;
  }
  if(choix?.cible.genre==='camp')choix.cible.mode=s.caractere.batisseur?'taxer':'piller';
  if (choix?.cible.genre === 'place') s.memoire.conquete = s.state.pas + PAUSE;
  return choix;
}

function convoiSur(ou, id) {
  return trouverRoute(ou, PLACES[id]);
}

// ---------- Projet : réunir les forces dans la place la plus proche d'une cité rivale, puis l'assaillir d'un bloc ----------

function suivreProjet(s) {
  const { state, royaume, memoire, miennes } = s;
  const vivants = royaumesVivants(state).length;
  if (vivants < memoire.vivants) { memoire.projet = null; memoire.repos = state.pas + PRUDENCE; }
  memoire.vivants = vivants;
  const { projet } = memoire;
  if (projet) {
    const perdu = state.places[projet.base].proprio !== royaume || state.places[projet.cible].proprio === royaume || enTreve(state, projet.cible);
    if (perdu || s.alerte || state.pas - projet.depuis > PROJET) abandonner(s);
    return;
  }
  if (s.alerte || state.pas < memoire.repos) return;
  const reunies = troupesVides();
  const armees = [...miennes.map(id => surplus(s, id)), ...marchesDe(state, royaume).filter(m => !m.combat).map(m => m.troupes)];
  for (const troupes of armees) ajouterTroupes(reunies, troupes);
  const forte = armees.reduce((a, b) => (puissance(b) > puissance(a) ? b : a));
  const voisines = MONDE.places.filter(p => p.genre !== 'cite' && !state.places[p.id].proprio && miennes.some(id => ecart(p, PLACES[id]) < PORTEE_NEUTRE)
    && !suffisant(s, forte, { genre: 'place', id: p.id }, [1]));
  const base = cible => miennes.filter(id=>!id.startsWith("l")).reduce((a, b) => (ecart(PLACES[b], cible) < ecart(PLACES[a], cible) ? b : a));
  const cites = state.pas < (IA.citeAvantJour + s.caractere.attente + memoire.hesitation) * JOUR ? []
    : MONDE.places.filter(p => p.genre === 'cite' && state.places[p.id].proprio !== royaume && !enTreve(state, p.id));
  const buts = [...cites, ...voisines]
    .filter(p=>!p.id.startsWith("l"))
    .map(p => ({ id: p.id, base: base(p), cle: empreinte(state, royaume + 'projet' + p.id) }))
    .map(p => ({ ...p, d: ecart(PLACES[p.base], PLACES[p.id]) }))
    .sort((a, b) => a.d - b.d || a.cle - b.cle);
  const but = buts.find(p => suffisant(s, reunies, { genre: 'place', id: p.id }, [1]));
  if (but) memoire.projet = { cible: but.id, base: but.base, depuis: state.pas };
  else memoire.repos = state.pas + REPOS;
}

function abandonner({ memoire, state }) {
  memoire.projet = null;
  memoire.repos = state.pas + REPOS;
}

// ---------- Conduite des marches ----------

function conduireMarches(s) {
  const { state, royaume, memoire } = s, enCampagne = marchesDe(state, royaume);
  memoire.departs = Object.fromEntries(enCampagne.map(m => [m.id, memoire.departs[m.id] ?? effectif(m.troupes)]));
  for (const id in memoire.missions) if (!state.marches[id]) delete memoire.missions[id];
  for (const m of enCampagne) {
    if (m.combat) rompreSiPerdu(s, m);
    else if (s.alerte && ecart(m, s.cite) < RAPPEL) {
      delete memoire.missions[m.id];
      defendre(s, m);
    } else if (memoire.missions[m.id]) conduireMission(s, m, memoire.missions[m.id]);
    else conduire(s, m);
  }
}

// Mission : bâtir un ouvrage et le garder le temps du chantier. suite : cible à attaquer ensuite ; frontiere, vers : ligne à poursuivre.
function conduireMission(s, m, mission) {
  const { state, memoire } = s, fin = () => { delete memoire.missions[m.id]; };
  if (m.route.length || state.ouvrages[mission.ouvrage]?.chantier) return;   // en chemin, ou au chantier
  if (mission.ouvrage) mission.ouvrage = mission.genre = null;               // achevé, ou détruit
  if (mission.genre) {
    const { ok, ouvrage } = s.ordre('batir', { marche: m.id, ouvrage: mission.genre });
    if (ok) {
      memoire.epargne = Math.max(0, memoire.epargne - OUVRAGES[mission.genre].cout.fer);
      mission.ouvrage = ouvrage;
      return;
    }
    mission.genre = null;
    if (!mission.suite) return fin();
  }
  if (mission.suite) {
    fin();
    if (suffisant(s, m.troupes, mission.suite, [1])) s.ordre('marcher', { marche: m.id, cible: mission.suite });
    return;
  }
  // Ligne de frontière : l'ouvrage suivant tant que le rival est en face ; faute de moyens, la marche garde le dernier.
  const rival = state.places[mission.vers].proprio;
  if (!rival || rival === s.royaume || state.places[mission.frontiere].proprio !== s.royaume) return fin();
  const site = prochainSite(s, mission, m.troupes.ingenieurs);
  if (site && s.ordre('marcher', { marche: m.id, cible: { genre: 'point', x: site.x, y: site.y } }).ok) mission.genre = site.genre;
}

function rompreSiPerdu(s, m) {
  const { state } = s, combat = state.combats[m.combat];
  if (m.rupture || (s.alerte && ecart(m, s.cite) < ALERTE)) return;
  const camp = combat.camps.findIndex(c => c.some(p => p.genre === 'marche' && p.id === m.id));
  const adverses = combat.camps[1 - camp];
  if (!adverses.length) return;
  const principal = adverses.find(p => p.genre === 'place') ?? adverses[0];
  const nous = troupesDuCote(state, combat.camps[camp]), eux = troupesDuCote(state, adverses);
  const prevision = prevoirCombat(state, nous, principal);
  // Un combat qui durerait bien au-delà de ses vivres se rompt avant la disette.
  const affamee = !ravitaillee(state, m).ok && autonomieRestante(state, m) + 20 * MINUTE < prevision.pas;
  if (prevision.issue === 'defavorable' || puissance(nous) * 2 < puissance(eux) || affamee) s.ordre('rentrer', { marche: m.id });
}

function defendre(s, m) {
  const menace = s.menaces.filter(x => x.place === s.cite.id).sort((a, b) => ecart(m, a.marche) - ecart(m, b.marche))[0];
  const cible = suffisant(s, m.troupes, { genre: 'marche', id: menace.marche.id }, [1])
    ? { genre: 'marche', id: menace.marche.id } : { genre: 'place', id: s.cite.id };
  if (!bouge(m, cible)) s.ordre('marcher', { marche: m.id, cible });
}

function conduire(s, m) {
  const { state, royaume, memoire } = s;
  const chezSoi = m.cible?.genre === 'place' && state.places[m.cible.id].proprio === royaume;
  if (chezSoi || m.repli >= state.pas || m.cible?.mode==='taxer') return;
  if(m.butin)return void s.ordre('rentrer',{marche:m.id});
  const valides = effectif(m.troupes);
  const faible = valides < Math.max(IA.repli * memoire.departs[m.id], MARCHE_MIN / 2) || effectif(m.blesses) > BLESSES_MAX * valides;
  // Elle rentre avant la disette : le temps du retour, compté large.
  const retour = 3 * IA.pas + 2 * Math.min(...s.miennes.map(id => ecart(m, PLACES[id]))) / UNITES.artillerie.vitesse;
  if (faible || (!ravitaillee(state, m).ok && autonomieRestante(state, m) < retour)) return void s.ordre('rentrer', { marche: m.id });
  if (m.cible && m.cible.genre !== 'point') {
    const proie = m.cible.genre === 'marche' ? state.marches[m.cible.id] : null;
    const perdue = m.cible.genre === 'marche' && !(proie && ecart(m, proie) <= RAYON_COURT);
    if (!perdue && prevoirCombat(state, m.troupes, m.cible).issue !== 'defavorable') return;
    s.ordre('arreter', { marche: m.id });
  }
  laisserGarnison(s, m);
  const choix = !memoire.projet && choisirCible(s, m, m.troupes, false);
  if (choix) s.ordre('marcher', { marche: m.id, cible: choix.cible });
  else if (memoire.projet && convoiSur(m, memoire.projet.base)) s.ordre('marcher', { marche: m.id, cible: { genre: 'place', id: memoire.projet.base } });
  else s.ordre('rentrer', { marche: m.id });
}

function laisserGarnison(s, m) {
  const id = s.miennes.find(p => ecart(m, PLACES[p]) <= COMBAT.portee);
  if (!id) return;
  const manque = garnisonVoulue(id) - effectif(s.state.places[id].garnison);
  if (manque <= 0) return;
  const troupes = prelever({ ...m.troupes, artillerie: 0, ingenieurs: 0 }, Math.min(manque, Math.floor(effectif(m.troupes) / 4)));
  if (s.ordre('garnir', { marche: m.id, troupes }).ok) s.memoire.departs[m.id] -= effectif(troupes);
}

// ---------- Nouvelles marches ----------

function chefLibre(s,priorite){
  if(!aEcole(s.state,s.royaume))return null;
  return [priorite,'arden','sorel','vega'].find(id=>!refusChef(s.state,s.royaume,id));
}
function leverMarches(s) {
  const { state, royaume, r, memoire, cite } = s;
  if (nombreArmees(state, royaume) >= REGLES.marchesMax) return;
  if(!s.alerte && !memoire.projet && state.pas>=memoire.conquete){
    for(const place of s.miennes){
      if(!state.places[place].batiments?.aerodrome)continue;
      const paras=surplus(s,place).paras;
      if(paras<MARCHE_MIN)continue;
      const troupes={...troupesVides(),paras};
      const but=cibles(s,PLACES[place]).find(c=>c.genre==='place' && ecart(c,PLACES[place])<=SAUT.portee && suffisant(s,troupes,c,[1]));
      if(but&&s.ordre('envoyer',{place,troupes,cible:{genre:'place',id:but.id},saut:true,general:chefLibre(s,'arden')}).ok){
        memoire.conquete=state.pas+PAUSE;
        return;
      }
    }
  }
  lancerFrontiere(s);
  if (memoire.projet && s.voulu === 'avantposte') amenerIngenieurs(s);
  const sources = s.miennes.map(id => ({ id, troupes: surplus(s, id), cle: empreinte(state, 'source' + id) }))
    .filter(p => effectif(p.troupes) >= MARCHE_MIN)
    .sort((a, b) => puissance(b.troupes) - puissance(a.troupes) || a.cle - b.cle).slice(0, 3);
  for (const { id, troupes } of sources) {
    if (nombreArmees(state, royaume) >= REGLES.marchesMax) return;
    const { projet } = memoire;
    // Les marches de défense et de renfort roulent en camion, tant que le parc y suffit.
    const envoyer = (cible, envoi, motorisee = false, mission = null) => {
      if (cible.genre === 'place' && !convoiSur(PLACES[id], cible.id)) return;
      const camions = motorisee ? Math.min(r.camions, Math.ceil(effectif(envoi) / LOGISTIQUE.camion.soldats)) : 0;
      const { marche } = s.ordre('envoyer', { place: id, troupes: envoi, cible, camions,general:chefLibre(s,motorisee?'vega':s.alerte?'sorel':'arden') });
      if (!marche) return;
      memoire.departs[marche] = effectif(envoi);
      if (mission) memoire.missions[marche] = mission;
    };
    if (s.alerte) envoyer({ genre: 'place', id: cite.id }, troupes, true);
    else if (projet && id !== projet.base) envoyer({ genre: 'place', id: projet.base }, troupes, true);
    else if (projet) {
      const cible = { genre: 'place', id: projet.cible };
      if (!suffisant(s, troupes, cible, [1]) || (s.voulu === 'avantposte' && convoiVers(s, id))) continue;
      // Devant une cité, l'armée bâtit d'abord l'avant-poste qui ravitaillera le siège.
      const site = s.voulu === 'avantposte' && sitePoste(s, id, projet.cible);
      if (site) envoyer({ genre: 'point', x: site.x, y: site.y }, { ...troupes, ingenieurs: INGENIEURS }, false, { genre: 'avantposte', ouvrage: null, suite: cible });
      else envoyer(cible, troupes);
      abandonner(s);
    } else {
      const choix = choisirCible(s, PLACES[id], troupes, true);
      if (choix) envoyer(choix.cible, choix.troupes);
      else if (id !== cite.id && effectif(troupes) >= 2 * MARCHE_MIN) envoyer({ genre: 'place', id: cite.id }, troupes, true);
    }
  }
}

// Dès qu'une cité est visée, les ingénieurs de l'avant-poste rejoignent la base en camion ; l'assaut attend ce convoi.
const convoiVers = (s, base) => marchesDe(s.state, s.royaume).some(m => m.troupes.ingenieurs >= INGENIEURS && bouge(m, { genre: 'place', id: base }));
function amenerIngenieurs(s) {
  const { state, r, memoire } = s, { base } = memoire.projet;
  if (disponibles(state, base).ingenieurs >= INGENIEURS || convoiVers(s, base)) return;
  const source = s.miennes.find(id => id !== base && disponibles(state, id).ingenieurs >= INGENIEURS);
  const camions = Math.min(r.camions, Math.ceil(INGENIEURS / LOGISTIQUE.camion.soldats));
  if (source) s.ordre('envoyer', { place: source, troupes: { ...troupesVides(), ingenieurs: INGENIEURS }, cible: { genre: 'place', id: base }, camions });
}

// Un royaume bâtisseur envoie ses ingénieurs, escortés, border la frontière la plus menacée ; ils gardent leurs chantiers.
function lancerFrontiere(s) {
  const { state, memoire, miennes } = s, front = s.voulu && s.voulu !== 'avantposte' && frontiere(s);
  if (!front || s.alerte || Object.values(memoire.missions).some(mission => mission.frontiere)) return;
  const id = miennes.reduce((a, b) => (disponibles(state, b).ingenieurs > disponibles(state, a).ingenieurs ? b : a));
  const ingenieurs = Math.min(INGENIEURS_FRONTIERE, disponibles(state, id).ingenieurs), site = prochainSite(s, front, ingenieurs);
  if (!site) return;
  const escorte = surplus(s, id), envoi = { ...Object.fromEntries(TYPES.map(t => [t, Math.floor(escorte[t] / 3)])), ingenieurs };
  const { marche } = s.ordre('envoyer', { place: id, troupes: envoi, cible: { genre: 'point', x: site.x, y: site.y } });
  if (!marche) return;
  memoire.departs[marche] = effectif(envoi);
  memoire.missions[marche] = { genre: site.genre, ouvrage: null, frontiere: front.frontiere, vers: front.vers };
}
