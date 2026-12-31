import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMPS, UNITES, LOGISTIQUE } from '../src/moteur/regles.js';
import { ROYAUMES, effectif, revenus } from '../src/moteur/etat.js';
import { allure, pasDeRoute, ravitaillee, autonomieRestante, prevoirCombat } from '../src/moteur/marches.js';
import { avancer } from '../src/moteur/pas.js';
import { seul, poser, troupes, passer, soldats, neutres, cible, devant, refuse, accepte, autour, ouvrage, CLAIRIERE } from './aides.mjs';

const MIENNE = ROYAUMES.r1.cite, { id: VILLE } = neutres[0], [X, Y] = CLAIRIERE;
const { autonomiePas: AUTONOMIE, rechargePas: RECHARGE, disette: DISETTE, camion: CAMION } = LOGISTIQUE;
const jusqua = (state, pas) => { while (state.pas < pas) avancer(state); };
const vivres = state => state.journal.filter(j => j.type === 'vivres').length;

// ---------- Vivres ----------

test('les vivres baissent hors ravitaillement, le plein se refait en territoire et près d’un avant-poste achevé', () => {
  const state = seul(), dehors = autour(VILLE), m = poser(state, 'r1', dehors, troupes(1000));
  passer(state, 100);
  assert.ok(Math.abs(m.vivres - (1 - 100 / AUTONOMIE)) < 1e-9);
  assert.deepEqual(ravitaillee(state, m), { ok: false, source: null });
  assert.deepEqual(ravitaillee(state, m.id), { ok: false, source: null });
  assert.equal(autonomieRestante(state, m), AUTONOMIE - 100);

  const chantier = ouvrage(state, 'avantposte', 'r1', dehors, { chantier: { fait: 1, total: 9 } });
  assert.equal(ravitaillee(state, m).ok, false, 'un chantier ne ravitaille pas');
  chantier.chantier = null;
  assert.deepEqual(ravitaillee(state, m), { ok: true, source: 'avantposte' });
  assert.equal(autonomieRestante(state, m), Infinity);
  m.vivres = 0.5;
  passer(state, RECHARGE / 2 + 1);
  assert.equal(m.vivres, 1);
  chantier.royaume = 'r2';
  assert.equal(ravitaillee(state, m).ok, false, 'l’avant-poste d’un autre ne ravitaille pas');

  const chezMoi = poser(state, 'r1', autour(MIENNE), troupes(1000));
  chezMoi.vivres = 0.5;
  assert.deepEqual(ravitaillee(state, chezMoi), { ok: true, source: 'territoire' });
  passer(state, RECHARGE / 2 + 1);
  assert.equal(chezMoi.vivres, 1);
});

test('disette : allure réduite, désertions d’heure en heure, journal une seule fois', () => {
  const state = seul(), m = poser(state, 'r1', autour(VILLE), troupes(1000)), normale = allure(state, m), avant = soldats(state, 'r1');
  m.vivres = 2 / AUTONOMIE;
  passer(state);
  assert.equal(vivres(state), 0);
  passer(state);
  assert.deepEqual([m.vivres, vivres(state), autonomieRestante(state, m)], [0, 1, 0]);
  assert.ok(Math.abs(allure(state, m) / normale - DISETTE.allure) < 1e-9);
  passer(state, TEMPS.pasParHeure - 1);
  assert.equal(effectif(m.troupes), 1000);
  passer(state);
  assert.equal(effectif(m.troupes), 1000 * (1 - DISETTE.pertesParHeure));
  passer(state, TEMPS.pasParHeure);
  assert.equal(effectif(m.troupes), 950 - Math.ceil(950 * DISETTE.pertesParHeure));
  assert.equal(soldats(state, 'r1'), avant - 1000 + effectif(m.troupes), 'les déserteurs sont perdus');
  assert.equal(vivres(state), 1);
  ouvrage(state, 'avantposte', 'r1', [m.x, m.y]);
  passer(state);
  assert.ok(m.vivres > 0 && Math.abs(allure(state, m) - normale) < 1e-9, 'ravitaillée, elle repart');
});

test('une armée à court de vivres frappe moins fort, et la prévision le sait', () => {
  const choc = affamee => {
    const state = seul({ graine: 3 }), a = poser(state, 'r1', [X, Y], troupes(100000)), b = poser(state, 'r2', [X + 20, Y], troupes(80000));
    if (affamee) a.vivres = 0;
    const prevu = prevoirCombat(state, a.troupes, cible('marche', b.id));
    passer(state);
    const { pertes } = state.combats[a.combat];
    return { infligees: pertes[1].morts + pertes[1].blesses, prevu };
  };
  const pleine = choc(false), affamee = choc(true);
  assert.ok(Math.abs(affamee.infligees / pleine.infligees - DISETTE.attaque) < 0.01, affamee.infligees + ' pour ' + pleine.infligees);
  assert.deepEqual([pleine.prevu.issue, affamee.prevu.issue], ['favorable', 'defavorable']);
});

test('un soldat en campagne coûte plusieurs rations', () => {
  const state = seul(), avant = revenus(state, 'r1').ble;
  accepte(state, { type: 'envoyer', royaume: 'r1', place: MIENNE, troupes: troupes(1000), cible: cible('place', VILLE) });
  assert.equal(revenus(state, 'r1').ble, avant - 1000 * UNITES.infanterie.entretien * (LOGISTIQUE.rationCampagne - 1));
});

// ---------- Camions ----------

test('fabriquer des camions : coût, durée, une fabrication à la fois, lot selon le palier', () => {
  const state = seul(), r = state.royaumes.r1, ordre = nombre => ({ type: 'fabriquer', royaume: 'r1', nombre });
  refuse(state, ordre(0), /invalide/);
  refuse(state, ordre(2.5), /invalide/);
  refuse(state, ordre(CAMION.lot + 1), new RegExp('au plus ' + CAMION.lot + ' camions'));
  r.ressources.fer = 10 * CAMION.cout.fer - 1;
  refuse(state, ordre(10), /Ressources/);
  r.ressources.fer = 1000;
  const { bois } = r.ressources;
  accepte(state, ordre(30));
  assert.deepEqual([r.ressources.fer, r.ressources.bois], [1000 - 30 * CAMION.cout.fer, bois - 30 * CAMION.cout.bois]);
  assert.deepEqual(r.fabrication, { nombre: 30, fin: 3 * CAMION.pasPar10 });
  refuse(state, ordre(10), /déjà en cours/);
  jusqua(state, 3 * CAMION.pasPar10 - 1);
  assert.equal(r.camions, 0);
  avancer(state);
  assert.deepEqual([r.camions, r.fabrication, state.journal.at(-1).type], [30, null, 'chantier']);
  r.palier = 2;
  Object.assign(r.ressources, { bois: 1e5, fer: 1e5 });
  accepte(state, ordre(2 * CAMION.lot));
});

test('les camions partent avec l’armée, la portent dans son territoire seulement, et rentrent au parc', () => {
  const state = seul(), r = state.royaumes.r1, envoi = camions => ({ type: 'envoyer', royaume: 'r1', place: MIENNE, troupes: troupes(1000), cible: cible('place', VILLE), camions });
  r.camions = 30;
  refuse(state, envoi(31), /parc/);
  refuse(state, envoi(-1), /invalide/);
  const m = state.marches[accepte(state, envoi(25)).marche], pied = poser(state, 'r1', [m.x, m.y], troupes(1000), m.cible, m.route.map(p => [...p]));
  assert.deepEqual([r.camions, m.camions, m.vivres], [5, 25, 1]);
  // 25 camions portent la moitié de 1 000 soldats.
  const gain = part => 1 + (CAMION.allure - 1) * part;
  assert.ok(Math.abs(allure(state, m) / allure(state, pied) - gain(0.5)) < 1e-9);
  m.blesses = troupes(1000);
  assert.ok(Math.abs(allure(state, m) / allure(state, pied) - gain(0.25)) < 1e-9, 'les blessés comptent');
  m.blesses = troupes();
  m.camions = 80;
  assert.ok(Math.abs(allure(state, m) / allure(state, pied) - CAMION.allure) < 1e-9, 'jamais plus que l’allure motorisée');
  assert.ok(pasDeRoute(state, 'r1', m.troupes, m, m.route) < pasDeRoute(state, 'r1', pied.troupes, pied, pied.route));
  assert.ok(Math.abs(pasDeRoute(state, 'r1', troupes(1000), m, m.route, 80) - pasDeRoute(state, 'r1', m.troupes, m, m.route)) < 1e-9, 'armée à former, avec ses camions');
  [m.x, m.y] = [pied.x, pied.y] = autour(VILLE);
  assert.equal(allure(state, m), allure(state, pied), 'aucun effet hors de son territoire');

  // Retour au parc : en entrant dans une place, ou vidée par garnir.
  m.camions = 25;
  [m.x, m.y] = devant(MIENNE);
  Object.assign(m, { cible: cible('place', MIENNE), route: [] });
  passer(state);
  assert.deepEqual([state.marches[m.id], r.camions], [undefined, 30]);
  [pied.x, pied.y] = devant(MIENNE);
  Object.assign(pied, { cible: null, route: [], camions: 7 });
  accepte(state, { type: 'garnir', royaume: 'r1', marche: pied.id, troupes: troupes(400) });
  assert.equal(pied.camions, 7);
  accepte(state, { type: 'garnir', royaume: 'r1', marche: pied.id, troupes: troupes(600) });
  assert.deepEqual([state.marches[pied.id], r.camions], [undefined, 37]);

  // Perdus avec une marche en déroute.
  const perdue = poser(state, 'r1', [X, Y], troupes(300));
  perdue.camions = 9;
  poser(state, 'r2', [X + 20, Y], troupes(20000));
  while (state.marches[perdue.id]) { passer(state); assert.ok(state.pas < 500); }
  assert.equal(r.camions, 37);
});
