import test from 'node:test';
import assert from 'node:assert/strict';
import { MONDE } from '../src/moteur/monde.js';
import { TEMPS, TYPES, RESSOURCES, IA, REGLES, CITE } from '../src/moteur/regles.js';
import { PLACES, ROYAUMES, nouvellePartie, placesDe, marchesDe, effectif, ouvragesDe, chantierActif, chez } from '../src/moteur/etat.js';
import { franchissable, trouverRoute } from '../src/moteur/chemins.js';
import { avancer } from '../src/moteur/pas.js';
import { jouerIA } from '../src/moteur/ia.js';
import { appliquerOrdre } from '../src/moteur/ordres.js';
import { partie, poser, troupes, soldats, autour } from './aides.mjs';

const IDS = MONDE.royaumes.map(r => r.id);

function verifier(state) {
  for (const id of IDS) {
    const r = state.royaumes[id];
    assert.ok(RESSOURCES.every(c => r.ressources[c] >= 0), 'ressource négative');
    assert.ok(new Set(r.recrutements.map(l => l.type)).size === r.recrutements.length && effectif(r.hopital) <= CITE.hopitalMax);
    assert.ok(marchesDe(state, id).length <= REGLES.marchesMax);
  }
  const listes = [...Object.values(state.places).flatMap(p => [p.garnison, p.blesses]), ...Object.values(state.marches).flatMap(m => [m.troupes, m.blesses])];
  assert.ok(listes.every(t => TYPES.every(type => Number.isInteger(t[type]) && t[type] >= 0)), 'effectif négatif ou fractionnaire');
  for (const m of Object.values(state.marches)) {
    assert.ok(effectif(m.troupes) > 0, 'marche vide');
    assert.ok(franchissable(m.x, m.y), 'marche sur une case infranchissable');
  }
}

test('les IA s’étendent, emmènent de l’artillerie, laissent des garnisons et ne violent aucune règle', () => {
  const state = nouvellePartie({ graine: 5, joueur: null });
  let artillerie = 0;
  while (state.pas < TEMPS.pasParJour && !state.fin) {
    avancer(state);
    if (state.pas % TEMPS.pasParMinute) continue;
    verifier(state);
    for (const m of Object.values(state.marches)) if (m.cible?.genre === 'place' && state.places[m.cible.id].proprio !== m.royaume && m.troupes.artillerie) artillerie++;
  }
  const tenues = IDS.map(id => placesDe(state, id));
  assert.ok(tenues.filter(t => t.length > 1).length >= 4, 'des royaumes restent dans leur cité : ' + tenues.map(t => t.length));
  assert.ok(tenues.flat().length >= 15, 'trop peu de places prises');
  assert.ok(artillerie > 0, 'aucune artillerie contre les remparts');
  const conquises = tenues.flat().filter(id => PLACES[id].genre !== 'cite');
  assert.ok(conquises.filter(id => effectif(state.places[id].garnison) > 0).length > conquises.length / 2, 'conquêtes laissées vides');
});

test('une IA rappelle ses marches quand sa cité est menacée', () => {
  const state = partie({ joueur: 'r1' }), cite = PLACES[ROYAUMES.r2.cite];
  const voisine = MONDE.places.filter(p => p !== cite).sort((a, b) => Math.hypot(a.x - cite.x, a.y - cite.y) - Math.hypot(b.x - cite.x, b.y - cite.y))[0];
  const { points } = trouverRoute(voisine, cite);
  state.places[cite.id].garnison = troupes(300);
  poser(state, 'r1', [voisine.x, voisine.y], troupes(6000, 1000, 800), { genre: 'place', id: cite.id }, points);
  const defenseur = poser(state, 'r2', points[0], troupes(1500, 300));
  jouerIA(state, 'r2');
  assert.ok(['place', 'marche'].includes(defenseur.cible?.genre));
  if (defenseur.cible.genre === 'place') assert.equal(defenseur.cible.id, cite.id);
});

test('une IA attaque une marche faible qui s’en prend à elle', () => {
  const state = partie({ joueur: 'r1' }), cite = PLACES[ROYAUMES.r2.cite];
  const intrus = poser(state, 'r1', [cite.x + 60, cite.y], troupes(200));
  for (let h = 0; h < TEMPS.pasParHeure && state.marches[intrus.id]; h++) avancer(state);
  assert.equal(state.marches[intrus.id], undefined);
  assert.equal(state.places[cite.id].proprio, 'r2');
});

test('jouer une IA ne crée ni ne perd aucun soldat et ne touche pas aux autres royaumes', () => {
  const state = nouvellePartie({ graine: 8, joueur: null });
  while (state.pas < 2000) avancer(state);
  for (const id of IDS) {
    const avant = IDS.map(r => soldats(state, r)), autres = JSON.stringify(IDS.filter(r => r !== id).map(r => state.royaumes[r]));
    jouerIA(state, id);
    assert.deepEqual(IDS.map(r => soldats(state, r)), avant);
    assert.equal(JSON.stringify(IDS.filter(r => r !== id).map(r => state.royaumes[r])), autres);
  }
});

test('à situation égale, une IA décide de même que son voisin soit le joueur ou une IA', () => {
  const state = nouvellePartie({ graine: 9, joueur: null });
  while (state.pas < 2400) avancer(state);
  for (const id of ['r2', 'r3', 'r4', 'r5']) {
    const sans = structuredClone(state), avec = { ...structuredClone(state), joueur: 'r1' };
    jouerIA(sans, id);
    jouerIA(avec, id);
    assert.deepEqual({ ...avec, joueur: null }, sans);
  }
});

test('les tempéraments varient d’une partie à l’autre', () => {
  const vus = new Set();
  for (let graine = 1; graine <= 12; graine++) {
    const state = nouvellePartie({ graine, joueur: null });
    jouerIA(state, 'r2');
    vus.add(state.royaumes.r2.memoire.temperament);
  }
  assert.equal(vus.size, 3);
});

test('une IA ne vise une cité rivale qu’après IA.citeAvantJour', () => {
  // Un projet lancé aussitôt n'est plus en mémoire : on regarde aussi les marches parties.
  const viseUneCite = jour => {
    const state = partie({ joueur: null });
    state.pas = jour * TEMPS.pasParJour;
    state.places[ROYAUMES.r2.cite].garnison = troupes(40000, 10000, 10000);
    for (const p of Object.values(state.places)) p.proprio ??= 'r3';
    jouerIA(state, 'r2');
    const visees = [state.royaumes.r2.memoire.projet?.cible, ...marchesDe(state, 'r2').map(m => m.cible.id)];
    return visees.some(id => PLACES[id]?.genre === 'cite');
  };
  assert.equal(viseUneCite(IA.citeAvantJour - 0.1), false);
  assert.equal(viseUneCite(20), true);
});

test('une IA met l’arrière au travail, le rappelle devant une menace, fortifie et élève sa cité', () => {
  const state = partie({ joueur: 'r1' }), { cite } = ROYAUMES.r2, loin = p => Math.hypot(p.x - PLACES[cite].x, p.y - PLACES[cite].y);
  const arriere = MONDE.places.filter(p => !p.royaume).sort((a, b) => loin(a) - loin(b))[0];
  Object.assign(state.places[arriere.id], { proprio: 'r2', garnison: troupes(150) });
  Object.assign(state.royaumes.r2.ressources, { ble: 1e5, bois: 1e5, fer: 1e5, or: 1e5 });
  jouerIA(state, 'r2');
  assert.ok(state.places[arriere.id].travail > 0);
  assert.equal(state.places[cite].travail, 0, 'la cité garde ses soldats sous les armes pour ses armées');
  assert.ok(state.royaumes.r2.elevation, 'cité élevée');
  jouerIA(state, 'r2');
  assert.ok(state.places[cite].chantier, 'cité fortifiée');
  // L'ennemi approche par le côté opposé à la cité.
  const d = loin(arriere);
  poser(state, 'r1', [arriere.x + 100 * (arriere.x - PLACES[cite].x) / d, arriere.y + 100 * (arriere.y - PLACES[cite].y) / d], troupes(3000));
  jouerIA(state, 'r2');
  assert.equal(state.places[arriere.id].rappel?.part, 0);
});

test('une IA s’en prend au chantier mal gardé qui la gêne', () => {
  const state = partie({ joueur: 'r1' }), m = poser(state, 'r1', autour(ROYAUMES.r2.cite), troupes(100, 0, 0, 100));
  for (const id of ['r3', 'r4', 'r5']) state.royaumes[id].vivant = false;
  Object.assign(state.royaumes.r1.ressources, { bois: 5000, fer: 5000 });
  const { ouvrage } = appliquerOrdre(state, { type: 'batir', royaume: 'r1', marche: m.id, ouvrage: 'avantposte' });
  assert.ok(ouvrage);
  for (let k = 0; k < 2 * TEMPS.pasParHeure && state.ouvrages[ouvrage]; k++) avancer(state);
  assert.equal(state.ouvrages[ouvrage], undefined);
  assert.ok(state.journal.some(j => j.type === 'ouvrage' && /détruit un avant-poste/.test(j.texte)));
});

test('un royaume prudent borde d’ouvrages sa frontière menacée, et ses ingénieurs gardent le chantier', () => {
  const state = partie({ joueur: null }), loin = (p, q) => Math.hypot(p.x - q.x, p.y - q.y), libres = MONDE.places.filter(p => !p.royaume);
  // Le royaume dont la cité a la voisine la plus proche : elle passe à un rival, bien gardée.
  const [{ r, voisine }] = MONDE.royaumes.map(x => ({ r: x, voisine: [...libres].sort((a, b) => loin(a, PLACES[x.cite]) - loin(b, PLACES[x.cite]))[0] }))
    .sort((a, b) => loin(a.voisine, PLACES[a.r.cite]) - loin(b.voisine, PLACES[b.r.cite]));
  for (const x of MONDE.royaumes) state.royaumes[x.id].vivant = x.id === r.id;
  Object.assign(state.places[voisine.id], { proprio: MONDE.royaumes.find(x => x.id !== r.id).id, garnison: troupes(50000, 0, 5000) });
  jouerIA(state, r.id);
  const royaume = state.royaumes[r.id];
  Object.assign(royaume.memoire, { temperament: 'prudent', epargne: 5000 });
  Object.assign(royaume.ressources, { ble: 1e5, bois: 1e5, fer: 1e5, or: 1e5 });
  state.places[r.cite].garnison.ingenieurs = 700;
  state.pas = 4 * TEMPS.pasParJour;
  let garde = false;
  for (let k = 0; k < 3 * TEMPS.pasParHeure && !ouvragesDe(state, r.id).some(id => !state.ouvrages[id].chantier); k++) {
    avancer(state);
    garde ||= ouvragesDe(state, r.id).some(id => chantierActif(state, id));
  }
  const batis = ouvragesDe(state, r.id).map(id => state.ouvrages[id]);
  assert.ok(garde, 'aucun chantier gardé');
  assert.ok(batis.some(o => !o.chantier && o.genre === 'bunker'), 'aucun bunker achevé : ' + JSON.stringify(batis));
  assert.ok(batis.every(o => chez(state, r.id, o.x, o.y)));
});

test('une IA ramène dans les murs une marche chargée de blessés', () => {
  const state = partie({ joueur: 'r1' }), cite = PLACES[ROYAUMES.r2.cite], m = poser(state, 'r2', [cite.x + 60, cite.y], troupes(1000));
  m.blesses = troupes(500);
  jouerIA(state, 'r2');
  assert.deepEqual(m.cible, { genre: 'place', id: cite.id });
});

test('en trois jours, un joueur présent mais passif garde sa cité et aucune IA ne laisse une armée à court de vivres', () => {
  const state = nouvellePartie({ graine: 2, joueur: 'r3' });
  while (state.pas < 3 * TEMPS.pasParJour && !state.fin) {
    avancer(state);
    if (state.pas % TEMPS.pasParMinute === 0) for (const m of Object.values(state.marches)) assert.ok(m.vivres > 0, 'disette de ' + m.royaume + ' au pas ' + state.pas);
  }
  assert.equal(state.fin, null);
  assert.equal(state.journal.filter(j => j.type === 'vivres').length, 0);
});
