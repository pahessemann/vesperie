import test from 'node:test';
import assert from 'node:assert/strict';
import { MONDE } from '../src/moteur/monde.js';
import { TEMPS, UNITES, TYPES, RESSOURCES, COMBAT, CITE, VILLAGES, REGLES, REVENUS, DIFFICULTES } from '../src/moteur/regles.js';
import { PLACES, TERRITOIRES, ROYAUMES, nouvellePartie, placesDe, marchesDe, territoiresDe, royaumesVivants, effectif, puissance, revenus, nomRoyaume, noter, verifierFin, troupesVides } from '../src/moteur/etat.js';
import { franchissable } from '../src/moteur/chemins.js';
import { allure, pasDeRoute, prevoirCombat, defenseurs, repartir, resoudreCombats } from '../src/moteur/marches.js';
import { avancer } from '../src/moteur/pas.js';
import { partie, poser, troupes, passer, soldats, neutres, cible, devant, refuse, accepte, CLAIRIERE } from './aides.mjs';

const [X, Y] = CLAIRIERE;
const MIENNE = ROYAUMES.r1.cite, SIENNE = ROYAUMES.r2.cite;
// Combat d'un pas entre deux marches, sans aléa sensible : rend les pertes de chacune.
function choc(a, b) {
  const state = partie();
  poser(state, 'r1', [X, Y], a);
  poser(state, 'r2', [X + 20, Y], b);
  passer(state);
  return Object.values(state.combats)[0].pertes.map(p => p.morts + p.blesses);
}

// ---------- État ----------

test('une partie neuve suit le monde et ne contient que des données simples', () => {
  const state = nouvellePartie({ graine: 4 });
  assert.deepEqual(JSON.parse(JSON.stringify(state)), state);
  assert.deepEqual(royaumesVivants(state), MONDE.royaumes.map(r => r.id).sort());
  assert.deepEqual(placesDe(state, 'r1'), [MIENNE]);
  assert.deepEqual(territoiresDe(state, 'r1'), [PLACES[MIENNE].territoire]);
  assert.equal(effectif(troupes(1, 2, 3)), 6);
  assert.ok(puissance(troupes(100)) > 0);
  assert.ok(nomRoyaume('r1').endsWith(ROYAUMES.r1.court));
});

test('revenus : territoire, cité et entretien, avec le seul bonus affiché pour les IA', () => {
  const state = nouvellePartie({ joueur: 'r1', difficulte: 'difficile' });
  const brut = { ...REVENUS.cite }, genre = TERRITOIRES[PLACES[MIENNE].territoire].ressource;
  brut[genre] += REVENUS[genre] * PLACES[MIENNE].niveau;
  const g = state.places[MIENNE].garnison, entretien = TYPES.reduce((s, t) => s + g[t] * UNITES[t].entretien, 0);
  assert.deepEqual(revenus(state, 'r1'), { ...brut, ble: Math.round(brut.ble - entretien) });
  const joue = revenus({ ...state, joueur: null }, 'r1');
  assert.equal(joue.fer, Math.round(brut.fer * DIFFICULTES.difficile.revenusIA));
});

test('le journal garde ses dernières entrées', () => {
  const state = partie();
  for (let i = 0; i < REGLES.journal + 10; i++) noter(state, 'combat', 'n' + i, []);
  assert.equal(state.journal.length, REGLES.journal);
  assert.equal(state.journal[0].texte, 'n10');
});

test('repartir conserve toujours le total', () => {
  for (let total = 0; total < 60; total++) {
    const parts = repartir(total, [31, 7, 0, 22]);
    assert.equal(parts.reduce((a, b) => a + b, 0), total);
    assert.ok(parts.every((p, i) => p >= 0 && p <= [31, 7, 0, 22][i]));
  }
});

// ---------- Ordres ----------

test('envoyer forme une marche avec des troupes de la garnison, et refuse le reste', () => {
  const state = partie(), but = cible('place', neutres[0].id), avant = soldats(state, 'r1');
  const ordre = { type: 'envoyer', royaume: 'r1', place: MIENNE, troupes: troupes(100, 50), cible: but };
  refuse(state, { ...ordre, place: SIENNE }, /pas à vous/);
  refuse(state, { ...ordre, troupes: troupes(1e6) }, /assez/);
  refuse(state, { ...ordre, troupes: troupes() }, /Choisissez/);
  refuse(state, { ...ordre, troupes: troupes(-1, 50) }, /invalides/);
  refuse(state, { ...ordre, cible: cible('place', MIENNE) }, /déjà/);
  refuse(state, { ...ordre, cible: cible('place', 'zzz') }, /inconnue/);
  refuse(state, { ...ordre, cible: { genre: 'point', x: -50, y: 0 } }, /hors de la carte/);
  refuse(state, { ...ordre, cible: {...cible('camp', MONDE.camps[0].id),mode:'taxer'} }, /réserves/);
  const { marche } = accepte(state, ordre), m = state.marches[marche];
  assert.deepEqual([m.x, m.y, m.troupes, m.cible], [PLACES[MIENNE].x, PLACES[MIENNE].y, troupes(100, 50), but]);
  assert.deepEqual(m.route.at(-1), [neutres[0].x, neutres[0].y]);
  assert.equal(soldats(state, 'r1'), avant);
  refuse(state, { ...ordre, cible: cible('marche', marche) }, /est à vous/);
  while (marchesDe(state, 'r1').length < REGLES.marchesMax) accepte(state, ordre);
  refuse(state, ordre, /armées au plus/);
});

test('marcher, arreter, rentrer et garnir', () => {
  const state = partie(), m = poser(state, 'r1', [X, Y], troupes(500, 100));
  const intrus = poser(state, 'r2', [X + 200, Y], troupes(10));
  refuse(state, { type: 'marcher', royaume: 'r1', marche: intrus.id, cible: { genre: 'point', x: X, y: Y } }, /pas à vous/);
  refuse(state, { type: 'garnir', royaume: 'r1', marche: m.id, troupes: troupes(10) }, /devant/);
  accepte(state, { type: 'marcher', royaume: 'r1', marche: m.id, cible: { genre: 'point', x: X + 60, y: Y } });
  refuse(state, { type: 'garnir', royaume: 'r1', marche: m.id, troupes: troupes(10) }, /arrêtée/);
  accepte(state, { type: 'arreter', royaume: 'r1', marche: m.id });
  assert.deepEqual([m.route, m.cible], [[], null]);

  accepte(state, { type: 'rentrer', royaume: 'r1', marche: m.id });
  assert.deepEqual(m.cible, cible('place', MIENNE));
  accepte(state, { type: 'arreter', royaume: 'r1', marche: m.id });
  [m.x, m.y] = devant(MIENNE);
  m.blesses.infanterie = 30;
  const avant = soldats(state, 'r1');
  refuse(state, { type: 'garnir', royaume: 'r1', marche: m.id, troupes: troupes(501) }, /assez/);
  accepte(state, { type: 'garnir', royaume: 'r1', marche: m.id, troupes: troupes(200) });
  assert.deepEqual(m.troupes, troupes(300, 100));
  accepte(state, { type: 'garnir', royaume: 'r1', marche: m.id, troupes: troupes(300, 100) });
  assert.equal(state.marches[m.id], undefined);
  assert.equal(soldats(state, 'r1'), avant);
});

test('après la fin, plus aucun ordre', () => {
  const state = partie();
  state.fin = { vainqueur: 'r2', raison: 'chute', pas: 3 };
  refuse(state, { type: 'recruter', royaume: 'r1', unite: 'infanterie', nombre: 10 }, /terminée/);
  avancer(state);
  assert.equal(state.pas, 0);
});

// ---------- Déplacements ----------

test('une marche avance à l’allure de son type le plus lent, plus vite chez elle', () => {
  const state = partie(), m = poser(state, 'r1', [X, Y], troupes(100, 100), null, [[X + 80, Y]]);
  assert.equal(allure(state, m), UNITES.infanterie.vitesse);
  passer(state);
  assert.ok(Math.abs(m.x - X - UNITES.infanterie.vitesse) < 1e-6 && m.y === Y);
  const chezMoi = poser(state, 'r1', [PLACES[MIENNE].x, PLACES[MIENNE].y], troupes(100));
  const ailleurs = poser(state, 'r2', [PLACES[MIENNE].x, PLACES[MIENNE].y], troupes(100));
  assert.ok(Math.abs(allure(state, chezMoi) / allure(state, ailleurs) - REGLES.dansSonTerritoire) < 1e-9);
});

test('une longue marche reste sur le franchissable, tient sa durée annoncée et entre en garnison', () => {
  const state = partie(), loin = neutres.filter(p=>!p.id.startsWith('l')).at(-1);
  state.places[loin.id] = { ...state.places[loin.id], proprio: 'r1' };
  const { marche } = accepte(state, { type: 'envoyer', royaume: 'r1', place: MIENNE, troupes: troupes(300, 40), cible: cible('place', loin.id) });
  const m = state.marches[marche], avant = soldats(state, 'r1');
  const prevu = pasDeRoute(state, 'r1', m.troupes, [m.x, m.y], m.route);
  let ici = [m.x, m.y], duree = 0;
  while (state.marches[marche] && duree < 2000) {
    passer(state);
    duree++;
    assert.ok(franchissable(m.x, m.y));
    assert.ok(Math.hypot(m.x - ici[0], m.y - ici[1]) <= UNITES.infanterie.vitesse * REGLES.dansSonTerritoire + 1e-6);
    ici = [m.x, m.y];
  }
  assert.ok(Math.abs(duree - prevu) <= 1 + prevu * 0.05, duree + ' pas au lieu de ' + prevu);
  assert.equal(soldats(state, 'r1'), avant);
});

test('une marche poursuit sa proie, et s’arrête si elle disparaît', () => {
  const state = partie(), proie = poser(state, 'r2', [X + 80, Y], troupes(100));
  const m = poser(state, 'r1', [X - 40, Y], troupes(0, 500));
  accepte(state, { type: 'marcher', royaume: 'r1', marche: m.id, cible: cible('marche', proie.id) });
  proie.y += 60;
  passer(state, COMBAT.pasPoursuite);
  assert.ok(m.combat || Math.abs(m.route.at(-1)[1] - proie.y) < 1e-6);
  const seule = poser(state, 'r1', [X, Y - 60], troupes(100), cible('marche', 'a999'), [[X, Y]]);
  passer(state);
  assert.deepEqual([seule.route, seule.cible, seule.y], [[], null, Y - 60]);
});

// ---------- Engagements et combats ----------

test('deux marches ennemies à portée se battent, pas les autres', () => {
  const state = partie(), a = poser(state, 'r1', [X, Y], troupes(500)), b = poser(state, 'r2', [X + COMBAT.portee + 1, Y], troupes(500));
  const c = poser(state, 'r1', [X, Y + 10], troupes(500));
  passer(state);
  assert.deepEqual([a.combat, b.combat, c.combat], [null, null, null]);
  b.x -= 1;
  passer(state);
  assert.ok(a.combat && a.combat === b.combat);
  const { x } = a;
  a.route = [[X - 60, Y]];
  passer(state);
  assert.equal(a.x, x, 'une marche en combat ne bouge pas');
});

test('deux cavaleries qui se croisent ne se traversent pas', () => {
  for (let ecart = 40; ecart <= 80; ecart += 4) {
    const state = partie(), a = poser(state, 'r1', [X - ecart, Y], troupes(0, 500), null, [[X + 80, Y]]);
    poser(state, 'r2', [X + ecart, Y], troupes(0, 500), null, [[X - 80, Y]]);
    const limite = Math.ceil(ecart / UNITES.cavalerie.vitesse);
    for (let h = 0; h < limite && !a.combat; h++) passer(state);
    assert.ok(a.combat, 'écart ' + ecart);
  }
});

test('chaque type inflige davantage à celui qu’il domine', () => {
  for (const type of TYPES.filter(t => UNITES[t].domine)) {
    const seul = t => ({ ...troupesVides(), [t]: 100000 }), { domine } = UNITES[type];
    const [, bonus] = choc(seul(type), seul(domine)), [, neutre] = choc(seul(type), seul(type));
    const attendu = COMBAT.avantage * UNITES[type].defense / UNITES[domine].defense;
    assert.ok(Math.abs(bonus / neutre / attendu - 1) < 0.02, type + ' : ' + bonus / neutre + ' pour ' + attendu);
  }
});

test('pertes : morts, blessés légers et graves font le compte, l’hôpital a une limite', () => {
  const state = partie(), a = poser(state, 'r1', [X, Y], troupes(20000)), avant = soldats(state, 'r1');
  poser(state, 'r2', [X + 20, Y], troupes(20000));
  passer(state);
  const { pertes: [p] } = state.combats[a.combat];
  assert.equal(soldats(state, 'r1'), avant - p.morts);
  assert.equal(20000 - a.troupes.infanterie, p.morts + p.blesses);
  assert.ok(Math.abs(p.morts / (p.morts + p.blesses) - COMBAT.partMorts) < 0.02);
  assert.ok(a.blesses.infanterie > 0 && effectif(state.royaumes.r1.hopital) > 0);

  state.royaumes.r1.hopital = troupes(CITE.hopitalMax);
  const morts = p.morts, blesses = p.blesses;
  state.pas++;
  resoudreCombats(state);
  assert.equal(effectif(state.royaumes.r1.hopital), CITE.hopitalMax);
  assert.ok(p.morts - morts > p.blesses - blesses, 'les blessés graves refusés meurent');
});

test('une marche en déroute disparaît, ses rescapés gagnent l’hôpital, le bilan est tenu', () => {
  const state = partie(), fort = poser(state, 'r1', [X, Y], troupes(3000)), faible = poser(state, 'r2', [X + 20, Y], troupes(400));
  const avant = soldats(state, 'r2');
  let h = 0;
  while (fort.combat || !h) { passer(state); assert.ok(++h < 500); }
  assert.equal(state.marches[faible.id], undefined);
  assert.deepEqual(state.combats, {});
  const [bilan] = state.batailles;
  assert.equal(bilan.vainqueur, 'r1');
  assert.deepEqual(bilan.camps.map(c => c.engages), [3000, 400]);
  assert.equal(soldats(state, 'r2'), avant - bilan.camps[1].morts);
  assert.equal(bilan.camps[1].morts + bilan.camps[1].blesses, 400);
  assert.equal(state.journal.at(-1).type, 'combat');
  assert.deepEqual(state.journal.at(-1).royaumes, ['r1', 'r2']);
});

test('rompre coûte un dernier pas de pertes, puis la marche s’éloigne', () => {
  const state = partie(), a = poser(state, 'r1', [X, Y], troupes(0, 1000)), b = poser(state, 'r2', [X + 20, Y], troupes(3000));
  passer(state);
  const avant = effectif(a.troupes);
  accepte(state, { type: 'marcher', royaume: 'r1', marche: a.id, cible: { genre: 'point', x: X - 80, y: Y } });
  passer(state);
  assert.ok(effectif(a.troupes) < avant && a.x === X);
  assert.deepEqual([a.combat, b.combat, state.combats], [null, null, {}]);
  passer(state, Math.ceil(COMBAT.portee / UNITES.cavalerie.vitesse)+1);
  assert.equal(a.combat, null);
  assert.ok(a.x < X - COMBAT.portee);
});

test('la marche d’un troisième royaume rejoint le camp opposé à sa cible', () => {
  const state = partie(), a = poser(state, 'r1', [X, Y], troupes(3000)), b = poser(state, 'r2', [X + 20, Y], troupes(3000));
  passer(state);
  const c = poser(state, 'r3', [X, Y + 20], troupes(1000), cible('marche', b.id), [[X + 20, Y]]);
  const d = poser(state, 'r1', [X + 20, Y + 20], troupes(1000));
  passer(state);
  const { camps, engages } = state.combats[a.combat];
  const cote = m => camps.findIndex(k => k.some(p => p.id === m.id));
  assert.equal(cote(c), cote(a));
  assert.equal(cote(d), cote(a));
  assert.equal(cote(b), 1 - cote(a));
  assert.equal(engages[cote(a)], 5000);
});

// ---------- Places ----------

test('les remparts abritent la garnison et l’artillerie les ouvre plus vite', () => {
  const id = neutres.find(p => p.genre === 'fort')?.id ?? neutres[0].id;
  const siege = (assaut, remparts) => {
    const state = partie();
    Object.assign(state.places[id], { garnison: troupes(1000), remparts });
    poser(state, 'r1', devant(id), assaut, cible('place', id));
    passer(state);
    return { restants: effectif(state.places[id].garnison), remparts: state.places[id].remparts };
  };
  const abrite = siege(troupes(2000), 1000), nu = siege(troupes(2000), 0);
  assert.ok(1000 - abrite.restants < (1000 - nu.restants) / 2);
  assert.ok(siege(troupes(1500, 0, 500), 1000).remparts < abrite.remparts);
});

test('prise d’une place : propriétaire, garnison laissée, territoire, journal ; puis garnir', () => {
  const state = partie(), { id } = neutres[0], m = poser(state, 'r1', devant(id), troupes(4000, 500, 500), cible('place', id));
  const prevu = prevoirCombat(state, m.troupes, m.cible);
  assert.equal(prevu.issue, 'favorable');
  let h = 0;
  while (state.places[id].proprio !== 'r1') { passer(state); assert.ok(++h < 1000); }
  assert.ok(Math.abs(h - prevu.pas) <= 5 + prevu.pas * 0.1, h + ' pas au lieu de ' + prevu.pas);
  const laissee = { ...state.places[id].garnison };
  assert.ok(effectif(laissee) > 0, 'la place prise n’est pas vide');
  assert.ok(territoiresDe(state, 'r1').includes(PLACES[id].territoire));
  assert.deepEqual([m.combat, m.cible, m.route], [null, null, []]);
  assert.ok(state.journal.at(-1).type === 'prise' && / prend /.test(state.journal.at(-1).texte));
  accepte(state, { type: 'garnir', royaume: 'r1', marche: m.id, troupes: troupes(100) });
  assert.equal(state.places[id].garnison.infanterie, laissee.infanterie + 100);
});

test('une armée défend la place qu’elle garde, même vide, et la prévision en tient compte', () => {
  const { id } = neutres[0], { x, y } = PLACES[id];
  const assaut = (distance, garnison = troupes()) => {
    const state = partie();
    Object.assign(state.places[id], { proprio: 'r2', garnison });
    const garde = poser(state, 'r2', [x - distance, y], troupes(3000));
    const m = poser(state, 'r1', devant(id), troupes(1000), cible('place', id));
    return { state, garde, m };
  };
  const { state, garde, m } = assaut(COMBAT.porteeGarde - 1);
  assert.equal(prevoirCombat(state, m.troupes, m.cible).issue, 'defavorable');
  passer(state);
  assert.ok(garde.combat && garde.combat === m.combat);
  const cote = state.combats[m.combat].camps.find(c => c.some(p => p.genre === 'place'));
  assert.ok(cote.some(p => p.id === garde.id), 'du côté de la place');
  for (let h = 0; h < 600 && state.marches[m.id]; h++) passer(state);
  assert.equal(state.places[id].proprio, 'r2');

  const loin = assaut(COMBAT.porteeGarde + 1);
  assert.equal(prevoirCombat(loin.state, loin.m.troupes, loin.m.cible).issue, 'favorable');
  passer(loin.state);
  assert.equal(loin.state.places[id].proprio, 'r1', 'trop loin pour défendre');

  // Une armée qui arrive pendant le siège se joint à la garnison.
  const siege = assaut(COMBAT.porteeGarde + 30, troupes(2000));
  passer(siege.state);
  assert.equal(siege.garde.combat, null);
  siege.garde.x = x - COMBAT.portee;
  passer(siege.state);
  assert.equal(siege.garde.combat, siege.m.combat);
});

test('une place sans garnison est prise sans combat par qui la vise', () => {
  const state = partie(), { id } = neutres[0];
  state.places[id].garnison = troupes();
  poser(state, 'r2', devant(id), troupes(50));
  passer(state);
  assert.equal(state.places[id].proprio, null, 'passer devant ne suffit pas');
  poser(state, 'r1', devant(id).map(v => v + 1), troupes(50), cible('place', id));
  Object.values(state.marches).filter(m => m.royaume === 'r2').forEach(m => delete state.marches[m.id]);
  passer(state);
  assert.equal(state.places[id].proprio, 'r1');
  assert.deepEqual(state.combats, {});
});

test('la chute d’une cité élimine son royaume', () => {
  const state = partie({ joueur: 'r1' }), { id } = neutres[0];
  Object.assign(state.places[id], { proprio: 'r2', garnison: troupes(70) });
  state.places[SIENNE].garnison = troupes(30);
  state.places[SIENNE].remparts = 0;
  poser(state, 'r2', [X, Y], troupes(400));
  poser(state, 'r1', devant(SIENNE), troupes(5000), cible('place', SIENNE));
  passer(state, 4);
  assert.equal(state.royaumes.r2.vivant, false);
  assert.equal(state.places[SIENNE].proprio, 'r1');
  assert.deepEqual([state.places[id].proprio, state.places[id].garnison], [null, troupes(70)]);
  assert.deepEqual(marchesDe(state, 'r2'), []);
  assert.ok(state.journal.some(j => j.type === 'chute'));
  verifierFin(state);
  assert.equal(state.fin, null);
});

test('fins de partie : chute du joueur, conquête de toutes les cités', () => {
  const chute = partie({ joueur: 'r1' });
  chute.places[MIENNE].garnison = troupes();
  poser(chute, 'r3', devant(MIENNE), troupes(500), cible('place', MIENNE));
  avancer(chute);
  assert.deepEqual(chute.fin, { vainqueur: 'r3', raison: 'chute', pas: 1 });
  const conquete = partie({ joueur: 'r1' });
  for (const r of MONDE.royaumes) conquete.places[r.cite].proprio = 'r1';
  verifierFin(conquete);
  assert.deepEqual(conquete.fin, { vainqueur: 'r1', raison: 'conquete', pas: 0 });
  assert.equal(conquete.journal.at(-1).type, 'fin');
});

// ---------- Soins, famine, camps ----------

test('famine : sans blé, chaque troupe fond et le stock reste nul', () => {
  const state = partie({ joueur: 'r1' });
  state.places[MIENNE].garnison = troupes(400000);
  const m = poser(state, 'r1', [X, Y], troupes(1000));
  state.royaumes.r1.ressources.ble = 0;
  for (const id of ['r2', 'r3', 'r4', 'r5']) state.royaumes[id].vivant = false;
  while (state.pas < TEMPS.pasParHeure - 1) avancer(state);
  assert.equal(m.troupes.infanterie, 1000, 'une heure entière sans blé avant les premières pertes');
  avancer(state);
  assert.equal(state.royaumes.r1.ressources.ble, 0);
  assert.equal(m.troupes.infanterie, 1000 * (1 - CITE.famine));
  assert.equal(state.places[MIENNE].garnison.infanterie, 400000 * (1 - CITE.famine));
  assert.ok(state.journal.some(j => j.type === 'famine'));
});

test('village neutre • il faut ordonner le pillage, le butin est transporté et la milice revient', () => {
  const state = partie({ joueur: 'r1' }), camp = MONDE.camps[0], origine = nouvellePartie().camps[camp.id].troupes;
  state.camps[camp.id] = { troupes: { ...origine }, retour: null };
  const m = poser(state, 'r1', [camp.x + 10, camp.y], troupes(6000)), avant = { ...state.royaumes.r1.ressources };
  passer(state);
  assert.ok(!m.combat);
  accepte(state,{type:'marcher',royaume:'r1',marche:m.id,cible:{genre:'camp',id:camp.id,mode:'piller'}});
  passer(state);
  assert.ok(m.combat);
  while (m.combat) passer(state);
  for (const r of RESSOURCES) assert.equal(state.royaumes.r1.ressources[r], avant[r]);
  assert.equal(m.butin,VILLAGES.piller.stock*camp.niveau);
  assert.equal(state.camps[camp.id].retour, state.pas + VILLAGES.piller.delai);
  assert.deepEqual([state.batailles[0].vainqueur, state.batailles[0].camps[1].blesses, state.journal.at(-1).type], ['r1', 0, 'camp']);
  delete state.marches[m.id];
  state.camps[camp.id].retour = TEMPS.pasParMinute;
  state.pas = TEMPS.pasParMinute - 1;
  avancer(state);
  assert.deepEqual(state.camps[camp.id], { troupes: origine, retour: null });
});

// ---------- Prévision et conservation ----------

test('prevoirCombat ne touche pas à l’état et annonce l’issue', () => {
  const state = partie(), { id } = neutres[0], avant = JSON.stringify(state), but = cible('place', id);
  const issue = n => prevoirCombat(state, troupes(n, 0, n / 5), but).issue;
  assert.equal(issue(20000), 'favorable');
  assert.equal(issue(50), 'defavorable');
  const suite = [];
  for (let n = 50; n < 20000; n += 50) if (suite.at(-1) !== issue(n)) suite.push(issue(n));
  assert.deepEqual(suite, ['defavorable', 'incertaine', 'favorable']);
  assert.deepEqual(defenseurs(state, but), state.places[id].garnison);
  assert.equal(JSON.stringify(state), avant);
  state.places[id].remparts = 0;
  assert.ok(prevoirCombat(state, troupes(5000), but).pas < prevoirCombat(partie(), troupes(5000), but).pas);
});

test('une mêlée générale garde des effectifs entiers et ne perd que des morts', () => {
  const state = partie({ graine: 11 }), ids = ['r1', 'r2', 'r3'];
  ids.forEach((r, i) => [0, 1].forEach(k => poser(state, r, [X + 15 * i, Y + 15 * k], troupes(701 + 97 * i, 203 + 31 * k, 89))));
  const avant = ids.reduce((s, r) => s + soldats(state, r), 0);
  for (let h = 0; h < 600; h++) {
    passer(state);
    for (const m of Object.values(state.marches)) assert.ok(TYPES.every(t => Number.isInteger(m.troupes[t]) && m.troupes[t] >= 0 && Number.isInteger(m.blesses[t]) && m.blesses[t] >= 0));
  }
  assert.deepEqual(state.combats, {});
  const morts = state.batailles.reduce((s, b) => s + b.camps.reduce((n, c) => n + c.morts, 0), 0);
  assert.equal(ids.reduce((s, r) => s + soldats(state, r), 0), avant - morts);
});
