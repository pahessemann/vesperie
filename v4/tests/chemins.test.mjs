import test from 'node:test';
import assert from 'node:assert/strict';
import { MONDE } from '../src/moteur/monde.js';
import { TERRAINS } from '../src/moteur/regles.js';
import { terrainEn, franchissable, vitesseEn, zoneEn, trouverRoute } from '../src/moteur/chemins.js';

function verifierTrajet(depart, { points, longueur }) {
  let [x, y] = depart, total = 0;
  for (const [px, py] of points) {
    const d = Math.hypot(px - x, py - y), n = Math.ceil(d / 2);
    for (let k = 0; k <= n; k++) {
      const f = n ? k / n : 0;
      assert.ok(franchissable(x + (px - x) * f, y + (py - y) * f), 'la route traverse une case infranchissable');
    }
    total += d;
    [x, y] = [px, py];
  }
  assert.ok(Math.abs(total - longueur) < 1e-6);
}

test('terrain, vitesse et territoires se lisent en unités de carte', () => {
  assert.equal(terrainEn(-1, 5), 'm');
  assert.equal(franchissable(MONDE.largeur + 1, 5), false);
  assert.equal(zoneEn(-1, 5), null);
  for (const p of MONDE.places) {
    assert.ok(franchissable(p.x, p.y), p.id);
    assert.equal(zoneEn(p.x, p.y), p.territoire);
    assert.equal(vitesseEn(p.x, p.y), TERRAINS[terrainEn(p.x, p.y)].vitesse);
  }
});

test('seules les places du même continent sont joignables à pied, sans jamais traverser l’infranchissable', () => {
  MONDE.places.forEach((a, i) => MONDE.places.slice(i + 1).forEach(b => {
    const route = trouverRoute(a, b);
    if(a.id.startsWith('l')!==b.id.startsWith('l'))return assert.equal(route,null);
    assert.ok(route, a.id + ' vers ' + b.id);
    assert.deepEqual(route.points.at(-1), [b.x, b.y]);
    assert.ok(route.longueur >= Math.hypot(a.x - b.x, a.y - b.y) - 1e-6);
    verifierTrajet([a.x, a.y], route);
  }));
});

test('camps et gisements sont joignables', () => {
  for (const o of [...MONDE.camps, ...MONDE.gisements]) {
    const route = trouverRoute(MONDE.places[0], o);
    assert.ok(route, o.id);
    verifierTrajet([MONDE.places[0].x, MONDE.places[0].y], route);
  }
});

test('une même demande rend la même route, et la modifier ne touche pas la suivante', () => {
  const [a, b] = MONDE.places, premiere = trouverRoute([a.x, a.y], [b.x, b.y]), copie = structuredClone(premiere);
  premiere.points[0][0] = -1;
  premiere.points.length = 1;
  assert.deepEqual(trouverRoute(a, b), copie);
});

test('une arrivée infranchissable mène à la case franchissable la plus proche', () => {
  const route = trouverRoute(MONDE.places[0], [1, 1]);
  assert.ok(franchissable(...route.points.at(-1)));
  verifierTrajet([MONDE.places[0].x, MONDE.places[0].y], route);
  assert.equal(trouverRoute([1, 1], MONDE.places[0]), null);
});
