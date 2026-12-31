// Montages communs aux tests. Ne supposent que le format de MONDE.
import assert from 'node:assert/strict';
import { MONDE } from '../src/moteur/monde.js';
import { TEMPS, OUVRAGES } from '../src/moteur/regles.js';
import { nouvellePartie, PLACES, effectif, troupesVides } from '../src/moteur/etat.js';
import { terrainEn, zoneEn, franchissable } from '../src/moteur/chemins.js';
import { avancerMarches, ravitailler, avancerChantiers, assaillirOuvrages, engager, resoudreCombats, soigner } from '../src/moteur/marches.js';
import { verifierOrdre, appliquerOrdre } from '../src/moteur/ordres.js';

export const troupes = (infanterie = 0, cavalerie = 0, artillerie = 0, ingenieurs = 0, paras = 0) => ({ infanterie, cavalerie, artillerie, ingenieurs, paras });
export const neutres = MONDE.places.filter(p => !p.royaume);

// Partie sans camps barbares, pour éprouver une règle à la fois.
export function partie(options) {
  const state = nouvellePartie(options);
  for (const id in state.camps) state.camps[id] = { troupes: troupesVides(), retour: 1e9 };
  return state;
}

export function poser(state, royaume, [x, y], valides, cible = null, route = []) {
  const id = 'a' + state.prochainId++;
  state.marches[id] = { id, royaume, x, y, troupes: { ...valides }, blesses: troupesVides(), route, cible, combat: null, vivres: 1, camions: 0 };
  return state.marches[id];
}

// Centre d'un carré de plaine de quatre cases de rayon, hors des territoires des cités et loin des places.
export const CLAIRIERE = (() => {
  const { maille, colonnes, lignes } = MONDE, rayon = 4 * maille;
  for (let l = 6; l < lignes - 6; l++) for (let c = 6; c < colonnes - 6; c++) {
    const x = (c + 0.5) * maille, y = (l + 0.5) * maille;
    const zone = MONDE.territoires.find(t => t.id === zoneEn(x, y));
    if (!zone || PLACES[zone.place].genre === 'cite') continue;
    if (MONDE.places.some(p => Math.hypot(p.x - x, p.y - y) < 2 * rayon)) continue;
    let plaine = true;
    for (let dx = -rayon; dx <= rayon && plaine; dx += maille) for (let dy = -rayon; dy <= rayon && plaine; dy += maille) {
      plaine = terrainEn(x + dx, y + dy) === 'p' && zoneEn(x + dx, y + dy) === zone.id;
    }
    if (plaine) return [x, y];
  }
  throw new Error('aucune clairière dans ce monde');
})();

// Des pas de campagne sans économie ni IA.
export function passer(state, n = 1) {
  for (let k = 0; k < n; k++) {
    state.pas += 1;
    avancerChantiers(state);
    avancerMarches(state);
    ravitailler(state);
    assaillirOuvrages(state);
    engager(state);
    resoudreCombats(state);
    if (state.pas % TEMPS.pasParMinute === 0) soigner(state);
  }
}

// Tous les soldats d'un royaume, blessés compris.
export function soldats(state, royaume) {
  let total = effectif(state.royaumes[royaume].hopital);
  for (const p of Object.values(state.places)) if (p.proprio === royaume) total += effectif(p.garnison) + effectif(p.blesses);
  for (const m of Object.values(state.marches)) if (m.royaume === royaume) total += effectif(m.troupes) + effectif(m.blesses);
  return total;
}

export const cible = (genre, id) => ({ genre, id });
export const devant = id => [PLACES[id].x + 20, PLACES[id].y];
export function refuse(state, ordre, motif) {
  const avant = JSON.stringify(state), verdict = verifierOrdre(state, ordre);
  assert.equal(verdict.ok, false, JSON.stringify(ordre));
  assert.match(verdict.raison, motif);
  assert.equal(appliquerOrdre(state, ordre).ok, false);
  assert.equal(JSON.stringify(state), avant, 'un refus ne change rien');
}
export function accepte(state, ordre) {
  const avant = JSON.stringify(state);
  assert.deepEqual(verifierOrdre(state, ordre), { ok: true });
  assert.equal(JSON.stringify(state), avant, 'vérifier ne change rien');
  const effet = appliquerOrdre(state, ordre);
  assert.equal(effet.ok, true, effet.raison);
  return effet;
}

// Partie où les rivaux ne jouent pas : le temps passe sans qu'ils s'en mêlent.
export function seul(options) {
  const state = partie({ joueur: 'r1', ...options });
  for (const id of ['r2', 'r3', 'r4', 'r5']) state.royaumes[id].vivant = false;
  return state;
}
// Point du territoire d'une place, à la distance voulue d'elle et au moins aussi loin de toute autre.
export function autour(id, distance = 150) {
  const p = PLACES[id];
  for (let k = 0; k < 32; k++) {
    const x = p.x + distance * Math.cos(k * Math.PI / 16), y = p.y + distance * Math.sin(k * Math.PI / 16);
    if (franchissable(x, y) && zoneEn(x, y) === p.territoire && MONDE.places.every(q => Math.hypot(q.x - x, q.y - y) >= distance - 1)) return [x, y];
  }
  throw new Error('aucun point libre autour de ' + id);
}
// Ouvrage achevé, posé sans chantier.
export function ouvrage(state, genre, royaume, [x, y], champs = {}) {
  const id = 'o' + state.prochainId++;
  state.ouvrages[id] = { id, genre, royaume, x, y, angle: 0, solidite: OUVRAGES[genre].solidite, chantier: null, ...champs };
  return state.ouvrages[id];
}
