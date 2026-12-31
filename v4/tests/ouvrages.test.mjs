import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMPS, COMBAT, OUVRAGES, REGLES } from '../src/moteur/regles.js';
import { PLACES, ROYAUMES, nouvellePartie, ouvragesDe, peutBatir, gardiens, menaces, chantierActif, segmentDe, protegee, chez } from '../src/moteur/etat.js';
import { allure, pasDeRoute, ravitaillee, prevoirCombat } from '../src/moteur/marches.js';
import { appliquerOrdre } from '../src/moteur/ordres.js';
import { avancer } from '../src/moteur/pas.js';
import { partie, seul, poser, troupes, passer, neutres, cible, devant, refuse, accepte, autour, ouvrage, CLAIRIERE } from './aides.mjs';

const MIENNE = ROYAUMES.r1.cite, SIENNE = ROYAUMES.r2.cite, { id: VILLE } = neutres[0], [X, Y] = CLAIRIERE;
const batir = (marche, genre) => ({ type: 'batir', royaume: 'r1', marche: marche.id, ouvrage: genre });
const journal = (state, motif) => state.journal.filter(j => j.type === 'ouvrage' && motif.test(j.texte)).length;
function riche() {
  const state = seul();
  Object.assign(state.royaumes.r1.ressources, { bois: 1e5, fer: 1e5, or: 1e5 });
  return state;
}

// ---------- Bâtir ----------

test('batir : chaque refus a sa raison, peutBatir dit la même chose', () => {
  const state = riche(), r = state.royaumes.r1, P = autour(MIENNE), Q = autour(VILLE);
  const m = poser(state, 'r1', P, troupes(500, 0, 0, 600)), dehors = poser(state, 'r1', Q, troupes(0, 0, 0, 600));
  refuse(state, batir(m, 'donjon'), /inconnu/);
  refuse(state, batir(m, 'ecart'), /inconnu/);
  refuse(state, { ...batir(m, 'bunker'), marche: 'a999' }, /pas à vous/);
  refuse(state, batir(m, 'avantposte'), /hors de vos territoires/);
  refuse(state, batir(dehors, 'bunker'), /Un bunker se bâtit/);
  refuse(state, batir(dehors, 'section'), /section de frontière se bâtit/);
  m.troupes.ingenieurs = OUVRAGES.section.ingenieurs - 1;
  refuse(state, batir(m, 'section'), /500 ingénieurs/);
  m.troupes.ingenieurs = 600;
  m.route = [[P[0] + 50, P[1]]];
  refuse(state, batir(m, 'bunker'), /arrêtée/);
  m.route = [];
  m.combat = 'k1';
  refuse(state, batir(m, 'bunker'), /au combat/);
  m.combat = null;
  r.ressources.fer = OUVRAGES.bunker.cout.fer - 1;
  refuse(state, batir(m, 'bunker'), /Ressources/);
  r.ressources.fer = 1e5;
  [m.x, m.y] = [PLACES[MIENNE].x + OUVRAGES.ecart - 1, PLACES[MIENNE].y];
  refuse(state, batir(m, 'bunker'), /Trop près d/);
  [m.x, m.y] = P;
  assert.deepEqual(peutBatir(state, m, 'bunker'), { ok: true });
  assert.deepEqual(peutBatir(state, m.id, 'bunker'), { ok: true });
  assert.equal(peutBatir(state, dehors.id, 'bunker').raison, "Un bunker se bâtit dans vos territoires ou près d'un de vos avant-postes.");

  for (let k = 0; k < OUVRAGES.avantposte.max; k++) ouvrage(state, 'avantposte', 'r1', [10 + 200 * k, 10]);
  refuse(state, batir(dehors, 'avantposte'), /déjà 3 ouvrages/);
  for (const id of ouvragesDe(state, 'r1')) delete state.ouvrages[id];
  const poste = ouvrage(state, 'avantposte', 'r1', [Q[0], Q[1] + OUVRAGES.ecart + 10], { chantier: { fait: 1, total: 9 } });
  refuse(state, batir(dehors, 'bunker'), /Un bunker se bâtit/);
  poste.chantier = null;
  accepte(state, batir(dehors, 'bunker'));
  dehors.y += 1;
  refuse(state, batir(dehors, 'avantposte'), /autre ouvrage/);
});

test('batir ouvre un chantier payé d’avance ; une section fait face à l’extérieur', () => {
  const state = riche(), r = state.royaumes.r1, P = autour(MIENNE), m = poser(state, 'r1', P, troupes(0, 0, 0, 600)), { cout, pas } = OUVRAGES.section;
  const { ouvrage: id } = accepte(state, batir(m, 'section')), o = state.ouvrages[id];
  assert.deepEqual([r.ressources.bois, r.ressources.fer, r.ressources.or], [1e5 - cout.bois, 1e5 - cout.fer, 1e5 - cout.or]);
  assert.deepEqual({ ...o, angle: 0 }, { id, genre: 'section', royaume: 'r1', x: P[0], y: P[1], angle: 0, solidite: 0, chantier: { fait: 0, total: pas } });
  assert.deepEqual(ouvragesDe(state, 'r1'), [id]);
  const [a, b] = segmentDe(o), cite = PLACES[MIENNE], loin = p => Math.hypot(p[0] - cite.x, p[1] - cite.y);
  assert.ok(Math.abs(Math.hypot(a[0] - b[0], a[1] - b[1]) - OUVRAGES.section.longueur) < 1e-6);
  assert.ok(Math.abs((a[0] + b[0]) / 2 - P[0]) < 1e-6 && Math.abs(loin(a) - loin(b)) < 1e-6, 'centrée sur la marche, perpendiculaire à la direction de la place');
});

// ---------- Chantier ----------

test('un chantier gardé avance ; attaqué, il s’interrompt, puis recule sous la sape ; des ingénieurs le reprennent ; à zéro il est détruit', () => {
  const state = riche(), P = autour(MIENNE), garde = poser(state, 'r1', P, troupes(400, 0, 0, 600)), { solidite, pas: total } = OUVRAGES.section;
  const { ouvrage: id } = accepte(state, batir(garde, 'section')), o = state.ouvrages[id];
  passer(state, 100);
  assert.deepEqual(o.chantier, { fait: 100, total });
  assert.ok(Math.abs(o.solidite - solidite * 100 / total) < 1e-9);
  assert.deepEqual([chantierActif(state, id), chantierActif(state, o), gardiens(state, id).map(m => m.id)], [true, true, [garde.id]]);
  // Les ingénieurs s'écartent : le chantier attend, sans reculer.
  garde.x += COMBAT.portee + 4;
  passer(state, 5);
  assert.deepEqual([o.chantier.fait, chantierActif(state, id)], [100, false]);
  garde.x = P[0];
  passer(state, 5);
  assert.equal(o.chantier.fait, 105);

  const assaillant = poser(state, 'r2', [P[0] + 30, P[1]], troupes(3000), cible('ouvrage', id));
  assert.deepEqual(menaces(state, id).map(m => m.id), [assaillant.id]);
  assert.equal(prevoirCombat(state, assaillant.troupes, assaillant.cible).issue, 'favorable');
  passer(state);
  const combat = state.combats[assaillant.combat], fait = o.chantier.fait;
  assert.ok(combat && garde.combat === combat.id && combat.ouvrage === id, 'l’assaillant affronte d’abord le garde');
  while (state.marches[garde.id]) {
    passer(state);
    assert.deepEqual([o.chantier.fait, chantierActif(state, id)], [fait, false]);
    assert.ok(state.pas < 1000);
  }
  assert.equal(journal(state, /Le chantier d'une section de frontière de l'Orlande est attaqué/), 1);
  passer(state, 3);
  assert.ok(o.chantier.fait < fait - 1 && Math.abs(o.chantier.fait - total * o.solidite / solidite) < 1e-9, 'la sape fait reculer le chantier');

  delete state.marches[assaillant.id];
  const reste = o.chantier.fait;
  poser(state, 'r1', P, troupes(0, 0, 0, 500));
  passer(state, 10);
  assert.ok(Math.abs(o.chantier.fait - reste - 10) < 1e-9, 'repris là où il en était');

  for (const m of Object.values(state.marches)) delete state.marches[m.id];
  const sapeur = poser(state, 'r2', [P[0] + 30, P[1]], troupes(20000), cible('ouvrage', id));
  while (state.ouvrages[id]) { passer(state); assert.ok(state.pas < 1000); }
  assert.equal(journal(state, /détruit une section de frontière de l'Orlande/), 1);
  assert.deepEqual([sapeur.cible, sapeur.combat], [null, null]);
});

test('un chantier mené à son terme donne un ouvrage achevé', () => {
  const state = riche(), m = poser(state, 'r1', autour(MIENNE), troupes(0, 0, 0, 100)), { pas, solidite } = OUVRAGES.bunker;
  const { ouvrage: id } = accepte(state, batir(m, 'bunker'));
  passer(state, pas - 1);
  assert.ok(state.ouvrages[id].chantier);
  passer(state);
  assert.deepEqual([state.ouvrages[id].chantier, state.ouvrages[id].solidite, chantierActif(state, id)], [null, solidite, false]);
  assert.equal(journal(state, /L'Orlande achève un bunker/), 1);
});

test('les gardes d’un ouvrage accourent, même hors de portée de l’assaillant ; sans garde, l’ouvrage achevé est sapé', () => {
  const state = seul(), o = ouvrage(state, 'bunker', 'r1', [X, Y]);
  const pres = poser(state, 'r1', [X, Y], troupes(2000)), loin = poser(state, 'r1', [X - COMBAT.porteeGarde + 2, Y], troupes(2000));
  const trop = poser(state, 'r1', [X, Y - COMBAT.porteeGarde - 2], troupes(2000));
  assert.deepEqual(gardiens(state, o).map(m => m.id), [pres.id, loin.id]);
  const assaillant = poser(state, 'r2', [X + 30, Y], troupes(3000), cible('ouvrage', o.id));
  assert.equal(prevoirCombat(state, assaillant.troupes, assaillant.cible).issue, 'defavorable');
  passer(state);
  assert.ok(assaillant.combat && pres.combat === assaillant.combat && loin.combat === assaillant.combat);
  assert.equal(trop.combat, null);
  assert.equal(o.solidite, OUVRAGES.bunker.solidite, 'intact tant que ses gardes tiennent');
  assert.equal(journal(state, /Un bunker de l'Orlande est attaqué/), 1);

  const nu = seul(), seul2 = ouvrage(nu, 'avantposte', 'r1', [X, Y]), sapeur = poser(nu, 'r2', [X + 30, Y], troupes(1000, 0, 100), cible('ouvrage', seul2.id));
  passer(nu);
  assert.equal(seul2.solidite, OUVRAGES.avantposte.solidite - 1000 * 0.004 - 100 * 0.3);
  assert.equal(sapeur.combat, null);
});

// ---------- Effets ----------

test('bunker et section réduisent les pertes de leur royaume, sans cumul ; un chantier ne protège pas', () => {
  const pertes = poser0 => {
    const state = seul({ graine: 9 }), a = poser(state, 'r1', [X, Y], troupes(100000));
    poser(state, 'r2', [X + 20, Y], troupes(100000));
    poser0(state);
    passer(state);
    const [p] = state.combats[a.combat].pertes;
    return p.morts + p.blesses;
  };
  const nues = pertes(() => {}), proche = (a, b) => Math.abs(a / nues - b) < 0.005;
  assert.ok(proche(pertes(s => ouvrage(s, 'bunker', 'r1', [X, Y])), OUVRAGES.bunker.pertes));
  assert.ok(proche(pertes(s => ouvrage(s, 'section', 'r1', [X, Y])), OUVRAGES.section.pertes));
  assert.ok(proche(pertes(s => { ouvrage(s, 'bunker', 'r1', [X, Y]); ouvrage(s, 'section', 'r1', [X, Y - 20]); }), Math.min(OUVRAGES.bunker.pertes, OUVRAGES.section.pertes)));
  assert.ok(proche(pertes(s => ouvrage(s, 'bunker', 'r1', [X, Y], { chantier: { fait: 1, total: 9 } })), 1));
  assert.ok(proche(pertes(s => ouvrage(s, 'bunker', 'r2', [X, Y])), OUVRAGES.bunker.pertes) === false, 'le bunker de l’ennemi ne protège que l’ennemi');
  assert.ok(proche(pertes(s => ouvrage(s, 'bunker', 'r1', [X, Y + OUVRAGES.bunker.rayon + 5])), 1), 'hors du rayon');
});

test('une section achevée ralentit l’ennemi qui la longe, pas les siens', () => {
  const state = seul(), dans = [X + 50, Y + OUVRAGES.section.epaisseur - 5], hors = [X + 50, Y + OUVRAGES.section.epaisseur + 5];
  const ennemi = poser(state, 'r1', dans, troupes(100)), sien = poser(state, 'r2', dans, troupes(100)), libre = allure(state, ennemi);
  const o = ouvrage(state, 'section', 'r2', [X, Y]);
  assert.ok(Math.abs(allure(state, ennemi) / libre - OUVRAGES.section.ralentissement) < 1e-9);
  assert.equal(allure(state, sien), libre);
  const route = [[X + 50, Y - 60]];
  const lent = pasDeRoute(state, 'r1', ennemi.troupes, ennemi, route);
  [ennemi.x, ennemi.y] = hors;
  assert.equal(allure(state, ennemi), libre);
  o.chantier = { fait: 1, total: 9 };
  [ennemi.x, ennemi.y] = dans;
  assert.equal(allure(state, ennemi), libre, 'un chantier ne ralentit personne');
  assert.ok(lent > pasDeRoute(state, 'r1', ennemi.troupes, ennemi, route) * 1.5);
});

test('un avant-poste ravitaille mais ne soigne pas', () => {
  const state = seul(), Q = autour(VILLE), m = poser(state, 'r1', Q, troupes(500));
  ouvrage(state, 'avantposte', 'r1', Q);
  m.blesses = troupes(200);
  m.vivres = 0.9;
  passer(state, TEMPS.pasParHeure);
  assert.deepEqual([m.blesses, m.troupes, m.vivres, ravitaillee(state, m).source], [troupes(200), troupes(500), 1, 'avantposte']);
});

// ---------- Trêve, chute, reprise ----------

test('les ouvrages du joueur suivent la trêve d’absence', () => {
  const state = seul(), o = ouvrage(state, 'bunker', 'r1', autour(MIENNE)), m = poser(state, 'r2', [o.x + 30, o.y], troupes(2000), cible('ouvrage', o.id));
  avancer(state, true);
  assert.deepEqual([protegee(state, o.id), protegee(state, o), m.cible, o.solidite], [true, true, null, OUVRAGES.bunker.solidite]);
  state.royaumes.r2.vivant = true;
  refuse(state, { type: 'marcher', royaume: 'r2', marche: m.id, cible: cible('ouvrage', o.id) }, /trêve d'absence protège cet ouvrage/);
  state.royaumes.r2.vivant = false;
  state.veille = REGLES.treveAbsencePas;
  m.cible = cible('ouvrage', o.id);
  avancer(state, true);
  assert.ok(!protegee(state, o) && o.solidite < OUVRAGES.bunker.solidite, 'la trêve passée, il est sapé');
});

test('un royaume éliminé perd ses ouvrages ; marcher vers son propre ouvrage, c’est aller le garder', () => {
  const state = partie({ joueur: 'r1' }), o = ouvrage(state, 'bunker', 'r2', autour(SIENNE));
  assert.ok(chez(state, 'r2', o.x, o.y));
  const garde = poser(state, 'r2', devant(SIENNE), troupes(100));
  assert.equal(appliquerOrdre(state, { type: 'marcher', royaume: 'r2', marche: garde.id, cible: cible('ouvrage', o.id) }).ok, true);
  for (let k = 0; k < 100 && garde.cible; k++) passer(state);
  assert.deepEqual([garde.cible, Math.hypot(garde.x - o.x, garde.y - o.y) < 1e-6], [null, true]);
  delete state.marches[garde.id];
  state.places[SIENNE].garnison = troupes(30);
  state.places[SIENNE].remparts = 0;
  poser(state, 'r1', devant(SIENNE), troupes(5000), cible('place', SIENNE));
  passer(state, 4);
  assert.deepEqual([state.royaumes.r2.vivant, ouvragesDe(state, 'r2'), state.royaumes.r2.camions], [false, [], 0]);
});

test('avec des ouvrages en cours, la partie se répète et se reprend à l’identique', () => {
  const depart = () => {
    const state = nouvellePartie({ graine: 5, joueur: null });
    Object.assign(state.royaumes.r1.ressources, { bois: 9000, fer: 9000 });
    const m = poser(state, 'r1', autour(MIENNE), troupes(300, 0, 0, 200));
    assert.equal(appliquerOrdre(state, batir(m, 'bunker')).ok, true);
    ouvrage(state, 'section', 'r2', autour(SIENNE));
    return state;
  };
  const jouer = (state, fin) => { while (state.pas < fin) avancer(state); return state; };
  const traite = jouer(depart(), 1500), sauvegarde = jouer(depart(), 700);
  assert.ok(Object.values(sauvegarde.ouvrages).some(o => o.chantier), 'un chantier en cours dans la sauvegarde');
  assert.equal(JSON.stringify(jouer(JSON.parse(JSON.stringify(sauvegarde)), 1500)), JSON.stringify(traite));
});
