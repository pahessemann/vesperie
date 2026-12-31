import test from 'node:test';
import assert from 'node:assert/strict';
import { MONDE } from '../src/moteur/monde.js';
import { TEMPS, REGLES } from '../src/moteur/regles.js';
import { PLACES, ROYAUMES, protegee, enTreve, effectif, combatDe, blocageRestant } from '../src/moteur/etat.js';
import { rattraper } from '../src/moteur/temps.js';
import { trouverRoute } from '../src/moteur/chemins.js';
import { avancer } from '../src/moteur/pas.js';
import { partie, poser, troupes, neutres, cible, devant, refuse, accepte, autour } from './aides.mjs';

const MIENNE = ROYAUMES.r1.cite, { id: VILLE } = neutres[0], TREVE = REGLES.treveAbsencePas;

function installer() {
  const state = partie({ joueur: 'r1' });
  for (const id of ['r2', 'r3', 'r4', 'r5']) state.royaumes[id].vivant = false;
  Object.assign(state.places[VILLE], { proprio: 'r1', garnison: troupes(300) });
  return state;
}
const assaillir = (state, id, n = 5000) => poser(state, 'r2', devant(id), troupes(n), cible('place', id));

test('la trêve protège dix heures les places du joueur, puis plus que sa cité', () => {
  const state = installer();
  assert.equal(protegee(state, VILLE), false, 'joueur présent');
  avancer(state, true);
  assert.deepEqual([state.veille, protegee(state, VILLE), protegee(state, MIENNE), protegee(state, ROYAUMES.r2.cite)], [1, true, true, false]);
  const m = assaillir(state, VILLE);
  avancer(state, true);
  assert.deepEqual([m.combat, m.cible, m.route], [null, null, []], 'la marche ennemie s’arrête');
  state.royaumes.r2.vivant = true;
  refuse(state, { type: 'marcher', royaume: 'r2', marche: m.id, cible: cible('place', VILLE) }, /trêve/);
  state.royaumes.r2.vivant = false;
  state.veille = TREVE;
  assert.equal(protegee(state, VILLE), true);
  m.cible = cible('place', VILLE);
  avancer(state, true);
  assert.deepEqual([protegee(state, VILLE), protegee(state, MIENNE)], [false, true]);
  assert.ok(m.combat, 'la trêve est finie');
  avancer(state);
  assert.deepEqual([state.veille, protegee(state, MIENNE)], [0, false]);
});

test('un combat engagé avant le départ se poursuit, et les marches en route peuvent le rejoindre', () => {
  const state = installer(), depart = autour(VILLE);
  state.places[VILLE].garnison = troupes(3000);
  const a = assaillir(state, VILLE, 3000);
  avancer(state);
  assert.ok(a.combat);
  const renfort = poser(state, 'r2', depart, troupes(20000), cible('place', VILLE), trouverRoute(depart, PLACES[VILLE]).points);
  avancer(state, true);
  assert.deepEqual([protegee(state, VILLE), enTreve(state, VILLE)], [false, true]);
  state.royaumes.r2.vivant = true;
  refuse(state, { type: 'envoyer', royaume: 'r2', place: ROYAUMES.r2.cite, troupes: troupes(100), cible: cible('place', VILLE) }, /trêve/);
  state.royaumes.r2.vivant = false;
  for (let k = 0; k < 200 && !renfort.combat; k++) avancer(state, true);
  assert.ok(a.combat && renfort.combat === a.combat, 'le renfort a rejoint le siège');
  while (state.places[VILLE].proprio === 'r1') { avancer(state, true); assert.ok(state.pas < 2000); }
  assert.ok(state.veille <= TREVE);
});

test('quitter le jeu ne lève pas le siège de la cité : elle peut tomber en l’absence du joueur', () => {
  const state = installer();
  state.places[MIENNE].garnison = troupes(500);
  state.places[MIENNE].remparts = 0;
  const m = assaillir(state, MIENNE, 20000);
  avancer(state);
  assert.ok(m.combat);
  avancer(state, true);
  assert.ok(m.combat && combatDe(state, 'place', MIENNE), 'le siège continue');
  while (!state.fin) { avancer(state, true); assert.ok(state.pas < 2000); }
  assert.deepEqual([state.fin.raison, state.fin.vainqueur], ['chute', 'r2']);
});

test('aucune attaque nouvelle contre la cité pendant l’absence, même vide ; un siège repoussé ne reprend pas', () => {
  const state = installer();
  state.places[MIENNE].garnison = troupes();
  state.veille = 5 * TEMPS.pasParJour;
  const m = assaillir(state, MIENNE);
  for (let k = 0; k < 200; k++) {
    m.cible = cible('place', MIENNE);
    avancer(state, true);
  }
  assert.deepEqual([state.fin, state.places[MIENNE].proprio], [null, 'r1']);
  m.cible = cible('place', MIENNE);
  avancer(state);
  assert.equal(state.fin.raison, 'chute');

  const autre = installer(), faible = assaillir(autre, MIENNE, 300);
  avancer(autre);
  assert.ok(faible.combat);
  while (combatDe(autre, 'place', MIENNE)) { avancer(autre, true); assert.ok(autre.pas < 2000); }
  assert.deepEqual([autre.places[MIENNE].proprio, protegee(autre, MIENNE)], ['r1', true]);
});

test('les marches du joueur en campagne ne sont pas protégées', () => {
  const state = installer(), [x, y] = devant(VILLE), m = poser(state, 'r1', [x, y], troupes(500));
  avancer(state, true);
  poser(state, 'r2', [x + 20, y], troupes(500));
  avancer(state, true);
  assert.ok(m.combat);
});

test('parcours : attaque, conquête, garnison, nuit d’absence, contre-attaque après la trêve, retour', () => {
  const state = partie({ joueur: 'r1' }), cite = PLACES[MIENNE];
  for (const id of ['r3', 'r4', 'r5']) state.royaumes[id].vivant = false;
  const proche = [...neutres].sort((a, b) => Math.hypot(a.x - cite.x, a.y - cite.y) - Math.hypot(b.x - cite.x, b.y - cite.y))[0].id;
  // Le rival tient tout le reste : la conquête du joueur est la seule place qu'il puisse convoiter.
  for (const p of MONDE.places) if (!p.royaume && p.id !== proche) Object.assign(state.places[p.id], { proprio: 'r2', garnison: troupes(3000, 500, 300) });
  state.places[MIENNE].garnison = troupes(9000, 1000, 1000);
  state.royaumes.r2.memoire = {};
  const { marche } = accepte(state, { type: 'envoyer', royaume: 'r1', place: MIENNE, troupes: troupes(4000, 500, 500), cible: cible('place', proche) });
  state.places[proche].garnison = troupes(200);
  state.places[proche].remparts = 0;
  while (state.places[proche].proprio !== 'r1') { avancer(state); assert.ok(state.pas < TEMPS.pasParHeure); }
  assert.ok(effectif(state.places[proche].garnison) >= 400 && blocageRestant(state, proche) > 0);
  accepte(state, { type: 'rentrer', royaume: 'r1', marche });
  accepte(state, { type: 'marcher', royaume: 'r1', marche, cible: cible('place', MIENNE) });

  // La nuit : le temps écoulé vient de rattraper, et tombe en entier dans la trêve.
  const depart = 1.8e12, nuit = rattraper(depart, depart + 8 * 3600e3);
  assert.equal(nuit.pas, 8 * TEMPS.pasParHeure);
  for (let k = 0; k < nuit.pas; k++) {
    avancer(state, true);
    assert.equal(combatDe(state, 'place', proche), null, 'attaque pendant la trêve');
  }
  assert.deepEqual([state.places[proche].proprio, state.marches[marche]], ['r1', undefined]);

  while (state.places[proche].proprio === 'r1') { avancer(state, true); assert.ok(state.veille < 3 * TREVE, 'le rival ne contre-attaque pas'); }
  assert.ok(state.veille > TREVE);
  assert.equal(state.places[proche].proprio, 'r2');
  assert.equal(state.places[MIENNE].proprio, 'r1');

  avancer(state);
  assert.deepEqual([state.veille, state.fin], [0, null]);
  assert.ok(state.journal.some(j => j.type === 'prise' && j.royaumes[0] === 'r2' && j.royaumes[1] === 'r1'));
  accepte(state, { type: 'envoyer', royaume: 'r1', place: MIENNE, troupes: troupes(1000), cible: cible('place', proche) });
});
