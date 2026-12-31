import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMPS, UNITES, TYPES, FORTIFICATIONS, COMBAT, CITE } from '../src/moteur/regles.js';
import { GENRES } from '../src/moteur/genres.js';
import { PLACES, TERRITOIRES, ROYAUMES, effectif, revenus, combattants, travailleurs, productionGarnison, rempartsMax, blocageRestant, disponibles, lotMax } from '../src/moteur/etat.js';
import { defenseurs, prevoirCombat } from '../src/moteur/marches.js';
import { avancer } from '../src/moteur/pas.js';
import { seul, poser, troupes, passer, soldats, neutres, cible, devant, refuse, accepte, CLAIRIERE } from './aides.mjs';

const MIENNE = ROYAUMES.r1.cite, { id: VILLE } = neutres[0], HEURE = TEMPS.pasParHeure;

const jusqua = (state, pas) => { while (state.pas < pas) avancer(state); };
function prise(...armees) {
  const state = seul(), [x, y] = devant(VILLE);
  Object.assign(state.places[VILLE], { garnison: troupes(), remparts: 0 });
  const marches = armees.map((t, k) => poser(state, 'r1', [x, y + k], t, cible('place', VILLE)));
  passer(state);
  assert.equal(state.places[VILLE].proprio, 'r1');
  return { state, marches };
}

// ---------- Prise et blocage ----------

test('à la prise, un dixième de l’armée arrondi au-dessus entre en garnison, le reste demeure aux portes', () => {
  for (const [n, entrent] of [[1, 1], [5, 1], [9, 1], [10, 1], [11, 2], [70, 7], [2800, 280]]) {
    const { state, marches: [m] } = prise(troupes(n));
    assert.equal(effectif(state.places[VILLE].garnison), entrent, n + ' soldats');
    assert.deepEqual(state.places[VILLE].blocage.troupes, state.places[VILLE].garnison);
    if (n === entrent) assert.equal(state.marches[m.id], undefined);
    else assert.equal(effectif(m.troupes), n - entrent);
  }
});

test('la garnison se répartit entre les types au prorata', () => {
  const { state } = prise(troupes(1000, 500, 100));
  assert.deepEqual(state.places[VILLE].garnison, troupes(100, 50, 10));
});

test('toutes les marches du preneur présentes au combat y contribuent, les alliés non', () => {
  const state = seul(), [x, y] = devant(VILLE);
  Object.assign(state.places[VILLE], { garnison: troupes(1), remparts: 0 });
  const a = poser(state, 'r1', [x, y], troupes(2000), cible('place', VILLE)), b = poser(state, 'r1', [x, y + 5], troupes(1000), cible('place', VILLE));
  const allie = poser(state, 'r3', [x, y - 5], troupes(500), cible('place', VILLE));
  passer(state);
  assert.equal(state.places[VILLE].proprio, 'r1');
  const garnison = effectif(state.places[VILLE].garnison), restent = effectif(a.troupes) + effectif(b.troupes);
  assert.equal(garnison, Math.ceil((garnison + restent) * GENRES.garnisonPrise));
  assert.ok(Math.abs(effectif(a.troupes) / effectif(b.troupes) - 2) < 0.02);
  assert.ok(effectif(allie.troupes) > 490);
});

test('la garnison est bloquée 120 heures, l’excédent reste disponible', () => {
  const { state, marches: [m] } = prise(troupes(1000)), envoi = n => ({ type: 'envoyer', royaume: 'r1', place: VILLE, troupes: troupes(n), cible: cible('place', MIENNE) });
  assert.equal(blocageRestant(state, VILLE), 120 * HEURE);
  assert.deepEqual(disponibles(state, VILLE), troupes());
  refuse(state, envoi(1), /rétablit l'ordre encore 5 j\./);
  accepte(state, { type: 'garnir', royaume: 'r1', marche: m.id, troupes: troupes(50) });
  assert.deepEqual(disponibles(state, VILLE), troupes(50));
  refuse(state, envoi(51), /rétablit l'ordre/);
  accepte(state, envoi(50));
  const { fin } = state.places[VILLE].blocage;
  state.pas = fin - 1;
  assert.equal(blocageRestant(state, VILLE), 1);
  refuse(state, envoi(100), /encore 5 s/);
  state.pas = fin;
  assert.equal(blocageRestant(state, VILLE), 0);
  accepte(state, envoi(100));
  assert.equal(blocageRestant(state, MIENNE), 0, 'une place tenue au départ est libre');
});

test('les pertes réduisent les soldats bloqués, une nouvelle prise renouvelle le blocage', () => {
  const { state, marches: [m] } = prise(troupes(20000));
  delete state.marches[m.id];
  const { garnison, blocage } = state.places[VILLE], { fin } = blocage;
  poser(state, 'r2', devant(VILLE), troupes(3000), cible('place', VILLE));
  passer(state, 3);
  assert.ok(effectif(garnison) < 2000);
  assert.deepEqual(blocage.troupes, garnison);
  poser(state, 'r2', devant(VILLE), troupes(200000), cible('place', VILLE));
  passer(state, 10);
  assert.equal(state.places[VILLE].proprio, 'r2');
  assert.ok(state.places[VILLE].blocage.fin > fin);
});

// ---------- L'armée aux portes ----------

test('l’armée aux portes se bat sans l’abri dont jouit la garnison', () => {
  const state = seul(), { x, y } = PLACES[VILLE];
  Object.assign(state.places[VILLE], { proprio: 'r2', garnison: troupes(5000), remparts: 1e6 });
  const garde = poser(state, 'r2', [x - 60, y], troupes(5000));
  poser(state, 'r1', devant(VILLE), troupes(20000), cible('place', VILLE));
  passer(state, 5);
  const abrites = 5000 - effectif(state.places[VILLE].garnison), exposes = 5000 - effectif(garde.troupes);
  assert.ok(Math.abs(abrites / exposes - GENRES.abri) < 0.05, abrites + ' et ' + exposes);
});

test('une place vide ne tombe pas tant qu’une armée est à ses portes', () => {
  const state = seul(), { x, y } = PLACES[VILLE];
  Object.assign(state.places[VILLE], { proprio: 'r2', garnison: troupes() });
  const garde = poser(state, 'r2', [x - COMBAT.porteeGarde, y], troupes(800));
  poser(state, 'r1', devant(VILLE), troupes(5000), cible('place', VILLE));
  while (state.marches[garde.id]) {
    assert.equal(state.places[VILLE].proprio, 'r2');
    passer(state);
    assert.ok(state.pas < 500);
  }
  assert.equal(state.places[VILLE].proprio, 'r1');
});

// ---------- Travail ----------

test('une moitié des affectés produit en poste fixe, l’autre peut se battre', () => {
  const state = seul(), { niveau, territoire } = PLACES[MIENNE], { ressource } = TERRITOIRES[territoire];
  state.places[MIENNE].garnison = troupes(1000);
  const avant = revenus(state, 'r1')[ressource];
  accepte(state, { type: 'affecter', royaume: 'r1', place: MIENNE, part: 0.8 });
  assert.deepEqual([combattants(state, MIENNE), travailleurs(state, MIENNE)], [troupes(600), troupes(400)]);
  assert.deepEqual(defenseurs(state, cible('place', MIENNE)), troupes(600));
  assert.equal(productionGarnison(state, MIENNE).gain, 800 * GENRES.rendement[ressource]);
  assert.equal(revenus(state, 'r1')[ressource], avant + 800 * GENRES.rendement[ressource]);
  state.places[MIENNE].garnison = troupes(100000);
  assert.equal(productionGarnison(state, MIENNE).gain, GENRES.travailleursMax * niveau * GENRES.rendement[ressource]);
  refuse(state, { type: 'affecter', royaume: 'r1', place: MIENNE, part: GENRES.travailMax + 0.01 }, /invalide/);
  refuse(state, { type: 'affecter', royaume: 'r1', place: MIENNE, part: NaN }, /invalide/);
  refuse(state, { type: 'affecter', royaume: 'r1', place: VILLE, part: 0.1 }, /pas à vous/);
});

test('seuls les postes fixes attendent le rappel', () => {
  const state = seul(), envoi = n => ({ type: 'envoyer', royaume: 'r1', place: MIENNE, troupes: troupes(n), cible: cible('place', VILLE) });
  state.places[MIENNE].garnison = troupes(1000);
  accepte(state, { type: 'affecter', royaume: 'r1', place: MIENNE, part: 0.6 });
  assert.deepEqual(disponibles(state, MIENNE), troupes(700));
  refuse(state, envoi(701), /travaillent : rappelez-les/);
  accepte(state, { type: 'affecter', royaume: 'r1', place: MIENNE, part: 0 });
  refuse(state, envoi(701), /travaillent/);
  jusqua(state, GENRES.rappelPas);
  assert.deepEqual(disponibles(state, MIENNE), troupes(1000));
  accepte(state, envoi(701));
});

test('le rappel des travailleurs prend deux minutes, leur envoi au travail aucun délai', () => {
  const state = seul(), ordre = part => ({ type: 'affecter', royaume: 'r1', place: MIENNE, part });
  accepte(state, ordre(0.6));
  assert.equal(state.places[MIENNE].travail, 0.6);
  accepte(state, ordre(0.2));
  assert.deepEqual([state.places[MIENNE].travail, state.places[MIENNE].rappel], [0.6, { part: 0.2, fin: GENRES.rappelPas }]);
  jusqua(state, GENRES.rappelPas - 1);
  assert.equal(state.places[MIENNE].travail, 0.6);
  avancer(state);
  assert.deepEqual([state.places[MIENNE].travail, state.places[MIENNE].rappel], [0.2, null]);
});

test('attaquée, la place tombe quand ses combattants sont vaincus et perd ses travailleurs', () => {
  const state = seul(), place = state.places[VILLE];
  Object.assign(place, { proprio: 'r2', garnison: troupes(2000), remparts: 0, travail: 0.8 });
  const m = poser(state, 'r1', devant(VILLE), troupes(3000), cible('place', VILLE));
  assert.equal(prevoirCombat(state, m.troupes, m.cible).pertesAdverses, 1200);
  passer(state);
  assert.equal(effectif(travailleurs(state, VILLE)), 800);
  refuse(state, { type: 'affecter', royaume: 'r2', place: VILLE, part: 0 }, /n'existe plus/);
  state.royaumes.r2.vivant = true;
  refuse(state, { type: 'affecter', royaume: 'r2', place: VILLE, part: 0 }, /attaquée/);
  while (place.proprio === 'r2') { passer(state); assert.ok(state.pas < 500); }
  assert.deepEqual(state.batailles[0].camps[1].engages, 1200);
  assert.equal(place.travail, 0);
  assert.ok(effectif(place.garnison) <= 300, 'les travailleurs ne changent pas de camp');
});

// ---------- Fortifications ----------

test('fortifier : coût au lancement, durée, remparts, refus', () => {
  const state = seul(), { ressources } = state.royaumes.r1, place = state.places[MIENNE], ordre = { type: 'fortifier', royaume: 'r1', place: MIENNE };
  const [premier] = FORTIFICATIONS, base = rempartsMax(state, MIENNE), { bois } = ressources;
  accepte(state, ordre);
  assert.equal(ressources.bois, bois - premier.cout.bois);
  assert.deepEqual(place.chantier, { fin: premier.pas });
  refuse(state, ordre, /déjà en cours/);
  jusqua(state, premier.pas - 1);
  assert.equal(place.fortification, 0);
  avancer(state);
  assert.deepEqual([place.fortification, place.chantier], [1, null]);
  assert.equal(rempartsMax(state, MIENNE), base + premier.remparts);
  assert.equal(state.journal.at(-1).type, 'chantier');
  assert.ok(place.remparts < rempartsMax(state, MIENNE), 'les remparts se relèvent peu à peu');
  jusqua(state, premier.pas + 6 * HEURE);
  assert.equal(place.remparts, rempartsMax(state, MIENNE));
  ressources.bois = 0;
  refuse(state, ordre, /Ressources/);
  place.fortification = FORTIFICATIONS.length;
  refuse(state, ordre, /achevées/);
});

test('une place prise garde ses fortifications et perd son chantier ; aucun chantier sous l’assaut', () => {
  const state = seul(), place = state.places[VILLE];
  Object.assign(place, { proprio: 'r1', garnison: troupes(300), remparts: 0, fortification: 2, chantier: { fin: 1e6 } });
  poser(state, 'r2', devant(VILLE), troupes(3000), cible('place', VILLE));
  passer(state);
  place.chantier = null;
  refuse(state, { type: 'fortifier', royaume: 'r1', place: VILLE }, /attaquée/);
  place.chantier = { fin: 1e6 };
  while (place.proprio === 'r1') { passer(state); assert.ok(state.pas < 500); }
  assert.deepEqual([place.fortification, place.chantier], [2, null]);
});

// ---------- Soins ----------

test('aucun soin en campagne ; dans les murs, au rythme de la place', () => {
  const state = seul(), m = poser(state, 'r1', CLAIRIERE, troupes(500));
  m.blesses = troupes(200, 100);
  passer(state, HEURE);
  assert.deepEqual([m.blesses, m.troupes], [troupes(200, 100), troupes(500)]);

  Object.assign(state.places[VILLE], { proprio: 'r1', garnison: troupes(10) });
  [m.x, m.y] = devant(VILLE);
  accepte(state, { type: 'garnir', royaume: 'r1', marche: m.id, troupes: troupes(100) });
  assert.deepEqual([m.blesses, state.places[VILLE].blesses], [troupes(), troupes(200, 100)]);
  const avant = soldats(state, 'r1');
  passer(state, HEURE / 2);
  assert.equal(effectif(state.places[VILLE].blesses), 300 - Math.min(300, GENRES.soinsParHeure * PLACES[VILLE].niveau / 2));
  passer(state, 3 * HEURE);
  assert.equal(effectif(state.places[VILLE].blesses), 0);
  assert.equal(effectif(state.places[VILLE].garnison), 410);
  assert.equal(soldats(state, 'r1'), avant);
});

test('la cité soigne l’hôpital de son royaume, une marche qui rentre y amène ses blessés', () => {
  const state = seul(), m = poser(state, 'r1', devant(MIENNE), troupes(100), cible('place', MIENNE));
  m.blesses = troupes(1000);
  state.royaumes.r1.hopital = troupes(500, 500);
  passer(state);
  assert.equal(state.marches[m.id], undefined);
  assert.equal(state.places[MIENNE].blesses.infanterie, 1000);
  passer(state, HEURE);
  assert.equal(effectif(state.royaumes.r1.hopital), 1000 - CITE.soinsParHeure);
});

// ---------- Formation et palier de la cité ----------

test('former : une levée par type, en parallèle, dans la limite du palier', () => {
  const state = seul(), r = state.royaumes.r1, ordre = (unite, nombre) => ({ type: 'recruter', royaume: 'r1', unite, nombre });
  Object.assign(r.ressources, { ble: 1e6, bois: 1e6, fer: 1e6, or: 1e6 });
  const max = lotMax(state, 'r1'), garnison = { ...state.places[MIENNE].garnison };
  assert.equal(max, CITE.paliers[0].lot);
  refuse(state, ordre('infanterie', max + 1), /au plus 5000 soldats par levée \(palier 1\)/);
  refuse(state, ordre('infanterie', 0), /invalide/);
  refuse(state, ordre('infanterie', 1.5), /invalide/);
  refuse(state, ordre('dragon', 10), /inconnue/);
  refuse(state, { type: 'danser', royaume: 'r1' }, /inconnu/);
  accepte(state, ordre('infanterie', max));
  assert.equal(r.ressources.ble, 1e6 - max * UNITES.infanterie.cout.ble);
  refuse(state, ordre('infanterie', 1), /Une levée d'infanterie est déjà en cours \(encore /);
  state.places[MIENNE].batiments={aerodrome:true};
  for (const type of TYPES.slice(1)) accepte(state, ordre(type, 100));
  assert.deepEqual(r.recrutements.map(l => [l.type, l.nombre, l.fin]),
    TYPES.map((type, k) => [type, k ? 100 : max, (k ? 1 : max / 100) * UNITES[type].pasPar100]));
  jusqua(state, UNITES.artillerie.pasPar100);
  assert.deepEqual(state.places[MIENNE].garnison, { ...garnison, cavalerie: garnison.cavalerie + 100, artillerie: garnison.artillerie + 100, ingenieurs: 100, paras:100 });
  assert.equal(r.recrutements.length, 1);
  accepte(state, ordre('cavalerie', 1));
  r.ressources.or = 0;
  refuse(state, ordre('artillerie', 100), /Ressources/);
});

test('élever la cité : coût, durée, levées plus grandes, refus', () => {
  const state = seul(), r = state.royaumes.r1, ordre = { type: 'elever', royaume: 'r1' }, [, deux] = CITE.paliers;
  refuse(state, ordre, /Ressources/);
  Object.assign(r.ressources, { bois: 1e6, fer: 1e6, or: 1e6 });
  accepte(state, ordre);
  assert.equal(r.ressources.or, 1e6 - deux.cout.or);
  assert.deepEqual(r.elevation, { fin: deux.pas });
  refuse(state, ordre, /déjà en travaux/);
  jusqua(state, deux.pas - 1);
  assert.equal(r.palier, 1);
  avancer(state);
  assert.deepEqual([r.palier, r.elevation, lotMax(state, 'r1')], [2, null, deux.lot]);
  assert.equal(state.journal.at(-1).type, 'chantier');
  r.palier = CITE.paliers.length;
  refuse(state, ordre, /plus haut palier/);
  r.palier = 2;
  poser(state, 'r2', devant(MIENNE), troupes(500), cible('place', MIENNE));
  passer(state);
  refuse(state, ordre, /attaquée/);
});
