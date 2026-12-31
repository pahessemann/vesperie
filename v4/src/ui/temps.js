// Écoulement du temps réel : joue les pas dus à l'horloge, en présence du joueur ou en rattrapage de son absence.
import { RESSOURCES, FORTIFICATIONS, CITE, REGLES, TEMPS } from '../moteur/regles.js';
import { MONDE } from '../moteur/monde.js';
import { avancer } from '../moteur/pas.js';
import { rattraper } from '../moteur/temps.js';
import { nomRoyaume, effectif, troupesVides } from '../moteur/etat.js';
import { ui, choisir, message, sauver, situer, cleBataille, proprietaire, armeesDe, citeDe, nomOuvrage, chantierEnCours } from './jeu.js';
import { compterBataille } from './sauvegarde.js';
import { de } from './texte.js';

const TRANCHE = 2000;      // pas joués par image pendant un rattrapage
const BUDGET_MS = 12;      // la carte doit rester réactive, même pendant le rattrapage mobile
const MINUTE_MS = 60000;

export const dureePas = () => TEMPS.secondesParPas * 1000 / ui.vitesse; // millisecondes réelles

const total = p => p.morts + p.blesses;
// Les listes de l'état sont tronquées par le début : on repart du dernier élément déjà vu.
const nouveaux = (liste, dernier) => (liste.at(-1) === dernier ? [] : liste.slice(liste.lastIndexOf(dernier) + 1));

function tomberEnPanne(e) {
  ui.abimee = ui.sale = true;
  ui.panne = e.message;
}

/* Un pas en présence du joueur : tout ce qui bouge est relevé pour l'affichage */

function envolerPertes(x, y, camp, nombre, mien) {
  if (nombre >= 1) ui.pertes.push({ x, y, camp, nombre, mien, debut: performance.now() / 1000 });
}

function suivreMouvements(avant) {
  const anciens = ui.mouvements;
  ui.mouvements = new Map(Object.values(ui.state.marches).map(m => {
    const [x, y] = avant.get(m.id) ?? [m.x, m.y];
    const ancien = anciens.get(m.id);
    const passe = ancien?.trace ?? [];
    const bouge = x !== m.x || y !== m.y;
    const trace = bouge ? [...passe, [x, y]].slice(-80) : m.combat ? passe : [];
    return [m.id, { x, y, cap: ancien?.cap ?? null, trace }];
  }));
}

function suivreCombats(avant, batailles) {
  const { combats, joueur, pas } = ui.state;
  for (const k of Object.values(combats)) {
    const connu = avant.get(k.id);
    const miens = k.camps.map(camp => camp.some(p => proprietaire(p) === joueur));
    k.pertes.forEach((p, i) => envolerPertes(k.x, k.y, i, total(p) - (connu?.pertes[i] ?? 0), miens[i]));
    if (connu || !miens.includes(true)) continue;
    const adverses = k.camps[miens[0] ? 1 : 0];
    const royaume = adverses.map(proprietaire).find(Boolean);
    const nom = royaume ? `les troupes ${de(nomRoyaume(royaume))}` : adverses.some(p => p.genre === 'camp') ? 'la milice du village' : 'une garnison neutre';
    message(`Combat engagé contre ${nom}.`, { genre: 'combat', pas, x: k.x, y: k.y });
  }
  for (const b of batailles) {
    const connu = [...avant.values()].find(k => k.cle === cleBataille(b));
    b.camps.forEach((c, i) => envolerPertes(b.x, b.y, i, total(c) - (connu?.pertes[i] ?? 0), c.royaume === joueur));
    compterBataille(ui.bilan, b, joueur);
  }
  ui.pertes = ui.pertes.slice(-60);
}

// Rend false si le pas n'a pas pu être joué.
export function avancerPas(absent = false) {
  const s = ui.state;
  if (s.fin || ui.abimee) return false;
  const positions = new Map(Object.values(s.marches).map(m => [m.id, [m.x, m.y]]));
  const combats = new Map(Object.values(s.combats).map(k => [k.id, { cle: cleBataille(k), pertes: k.pertes.map(total) }]));
  const bataille = s.batailles.at(-1);
  const ligne = s.journal.at(-1);
  ui.sale = true;
  try {
    avancer(s, absent);
  } catch (e) {
    tomberEnPanne(e);
    return false;
  }
  suivreMouvements(positions);
  suivreCombats(combats, nouveaux(s.batailles, bataille));
  for (const e of nouveaux(s.journal, ligne)) {
    if (e.type === 'chute' || e.royaumes?.includes(s.joueur)) message(e.texte, { genre: e.type, pas: e.pas, ...situer(e) });
  }
  return true;
}

/* Rattrapage : des milliers de pas d'affilée, dont on ne relève que la matière du résumé */

// Blessés guéris : toute baisse, d'un pas à l'autre, des blessés d'une place restée au joueur ou de son hôpital.
function compterSoins(R) {
  const s = ui.state;
  let i = 0;
  for (const p of MONDE.places) {
    const place = s.places[p.id];
    const blesses = place.proprio === s.joueur ? effectif(place.blesses) : 0;
    if (place.proprio === s.joueur && blesses < R.soins[i]) R.gueris += R.soins[i] - blesses;
    R.soins[i++] = blesses;
  }
  const hopital = effectif(s.royaumes[s.joueur].hopital);
  if (s.royaumes[s.joueur].vivant && hopital < R.soins[i]) R.gueris += R.soins[i] - hopital;
  R.soins[i] = hopital;
}

// absent : le joueur n'était pas là (jeu fermé, onglet en veille) ; false pour une simple avance rapide d'essai.
export function partir(absent) {
  const s = ui.state;
  const miennes = MONDE.places.filter(p => s.places[p.id].proprio === s.joueur);
  ui.retour = {
    absent, joues: 0, reste: 0, fini: false, montre: false, resume: null,
    depart: {
      ressources: { ...s.royaumes[s.joueur].ressources },
      fortifications: Object.fromEntries(miennes.map(p => [p.id, s.places[p.id].fortification])),
      palier: s.royaumes[s.joueur].palier,
      fabrication: s.royaumes[s.joueur].fabrication?.nombre ?? 0,
      // Le nom est pris au départ : un ouvrage détruit n'est plus là pour le donner.
      ouvrages: Object.fromEntries(Object.values(s.ouvrages).filter(o => o.royaume === s.joueur)
        .map(o => [o.id, { nom: nomOuvrage(o), chantier: Boolean(o.chantier) }])),
      armees: armeesDe(s.joueur).length,
    },
    formes: troupesVides(), batailles: [], journal: [], evenements: 0, soins: [], gueris: 0,
  };
  compterSoins(ui.retour);
  ui.sale = true;
}

function avancerVite(R) {
  const s = ui.state;
  if (s.fin || ui.abimee) return false;
  const bataille = s.batailles.at(-1);
  const ligne = s.journal.at(-1);
  try {
    avancer(s, R.absent);
  } catch (e) {
    tomberEnPanne(e);
    return false;
  }
  for (const b of nouveaux(s.batailles, bataille)) {
    compterBataille(ui.bilan, b, s.joueur);
    const mien = b.camps.find(c => c.royaume === s.joueur);
    if (mien) R.batailles.push({ cle: cleBataille(b), lieu: b.lieu, x: b.x, y: b.y, victoire: b.vainqueur === s.joueur, morts: mien.morts, blesses: mien.blesses });
  }
  for (const e of nouveaux(s.journal, ligne)) {
    if (!e.royaumes?.includes(s.joueur)) continue;
    if(e.type==='recrue')R.formes[e.unite]+=e.nombre;
    R.evenements += 1;
    R.journal.push(e);
    if (R.journal.length > 40) R.journal.shift();
  }
  compterSoins(R);
  return true;
}

// Fin du rattrapage : dresse le résumé du retour en comparant l'état à celui du départ.
function revenir() {
  const R = ui.retour, s = ui.state, { depart } = R;
  ui.mouvements = new Map(); // les armées ont bougé hors de vue : aucune glissade à l'écran
  ui.pertes = [];
  R.fini = ui.sale = true;
  if (!R.absent) ui.retour = null;
  else {
    if(ui.assaut||ui.vise||ui.envoi)choisir(null);
    ui.messages = []; // le résumé remplace les messages d'avant le départ
    const chantiers = [], prises = [], perdues = [], acheves = [], interrompus = [], detruits = [];
    for (const [id, avant] of Object.entries(depart.ouvrages)) {
      const o = s.ouvrages[id];
      if (!o) detruits.push(avant.nom);
      else if (!o.chantier) { if (avant.chantier) acheves.push(avant.nom); }
      else if (!chantierEnCours(o)) interrompus.push(avant.nom);
    }
    for (let k = depart.palier; k < s.royaumes[s.joueur].palier; k++) chantiers.push(`${citeDe(s.joueur).nom} (${CITE.paliers[k].nom.toLowerCase()})`);
    for (const p of MONDE.places) {
      const { proprio, fortification } = s.places[p.id];
      const avant = depart.fortifications[p.id];
      if (proprio === s.joueur && avant === undefined) prises.push(p.nom);
      else if (proprio !== s.joueur && avant !== undefined) perdues.push(p.nom);
      else for (let k = avant; k < fortification; k++) chantiers.push(`${p.nom} (${FORTIFICATIONS[k].nom.toLowerCase()})`);
    }
    R.resume = {
      pas: R.joues, veille: s.veille, chantiers, prises, perdues, acheves, interrompus, detruits,
      citeTombee: s.places[citeDe(s.joueur).id].proprio !== s.joueur,
      camions: s.royaumes[s.joueur].fabrication ? 0 : depart.fabrication,
      disette: armeesDe(s.joueur).filter(m => m.vivres <= 0).length,
      ressources: Object.fromEntries(RESSOURCES.map(r => [r, s.royaumes[s.joueur].ressources[r] - depart.ressources[r]])),
      formes: R.formes,
      gueris: R.gueris,
      // Des blessés arrivés dans le même pas qu'une guérison la masquent : le compte est alors un minimum.
      auMoins: R.batailles.length > 0 || armeesDe(s.joueur).length < depart.armees,
      enSoin: R.soins.reduce((a, b) => a + b, 0),
    };
  }
  sauver();
}

/* L'horloge */

export function ecouler(maintenant) {
  const s = ui.state;
  if (s.fin || ui.abimee) {
    if (ui.retour && !ui.retour.fini) {
      if (ui.abimee) ui.retour = null;
      else revenir();
    }
    ui.horloge = ui.vu = maintenant; // partie arrêtée : le temps ne s'accumule plus
    ui.fraction = 1;
    return;
  }
  const r = rattraper(ui.horloge, maintenant, ui.vitesse);
  if (r.recul) {
    ui.horloge = r.horloge;
    ui.vu = maintenant;
    message('L\'horloge de l\'appareil a reculé : la partie reprend d\'ici, sans rien perdre.');
    sauver();
    return;
  }
  const libre = !ui.retour || ui.retour.fini;
  if (libre && r.pas > 0 && maintenant - ui.vu > REGLES.absenceSeuilSecondes * 1000) partir(true);
  ui.vu = maintenant;
  const R = ui.retour && !ui.retour.fini ? ui.retour : null;
  const prevus = R ? Math.min(r.pas, TRANCHE) : r.pas;
  const limite = performance.now() + BUDGET_MS;
  let joues = 0;
  while (joues < prevus && (R ? avancerVite(R) : avancerPas())) {
    joues += 1;
    if ((!R || joues % 32 === 0) && performance.now() > limite) break;
  }
  // L'horloge n'avance que des pas réellement joués : à tout instant, elle et l'état disent la même chose.
  ui.horloge = joues === r.pas ? r.horloge : ui.horloge + joues * dureePas();
  if (R) {
    R.joues += joues;
    R.reste = r.pas - joues;
    ui.sale = true;
    if (!R.reste || s.fin) revenir();
  } else if (joues < r.pas && ui.vitesse > 1 && !ui.abimee) {
    ui.horloge = maintenant; // vitesse d'essai que la machine ne suit pas : le retard est abandonné
  }
  ui.fraction = ui.retour && !ui.retour.fini ? 1 : Math.min(1, (maintenant - ui.horloge) / dureePas());
  if (maintenant - ui.sauveA >= MINUTE_MS) sauver();
}

/* Mode développement */

export function changerVitesse(vitesse) {
  const maintenant = Date.now();
  ui.horloge = maintenant - (maintenant - ui.horloge) * ui.vitesse / vitesse; // le pas entamé garde sa part écoulée
  ui.vitesse = vitesse;
}

// Recule l'horloge d'autant de pas : ils seront rattrapés comme n'importe quel temps écoulé.
export function sauter(pas) {
  ui.horloge -= pas * dureePas();
  if (!ui.retour || ui.retour.fini) partir(ui.absenceDev);
}
