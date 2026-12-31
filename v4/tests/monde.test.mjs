import test from 'node:test';
import assert from 'node:assert/strict';
import { OCCIDENT as MONDE } from '../src/moteur/occident.js';
import { equite, score, verifierMonde } from '../outils/generer-monde.mjs';

const remplacer = (chaine, i, c) => chaine.slice(0, i) + c + chaine.slice(i + 1);
const caseDe = o => Math.floor(o.y / MONDE.maille) * MONDE.colonnes + Math.floor(o.x / MONDE.maille);
const col = MONDE.places.find(p => p.genre === 'col');

test('le continent respecte toutes les règles de la carte', () => {
  assert.deepEqual(verifierMonde(MONDE), []);
});

test('les cinq départs se valent', () => {
  const mesures = equite(MONDE);
  assert.ok(score(mesures) < 1.5, 'score ' + score(mesures));
  for (const m of mesures) assert.ok(m.places700 >= 4 && m.camps1200 >= 5, JSON.stringify(m));
});

test('le monde est une donnée simple, sans balise de script, aux couleurs distinctes', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(MONDE)), MONDE);
  assert.ok(!JSON.stringify(MONDE).includes('<' + '/script'));
  assert.ok(MONDE.royaumes.every(r => /^#[0-9a-f]{6}$/.test(r.couleur) && r.court && r.article));
  assert.equal(new Set(MONDE.royaumes.map(r => r.couleur)).size, 5);
});

// Sans ces sabotages, une vérification devenue muette passerait inaperçue.
const sabotages = {
  'col bouché': [/col mal ouvert/, m => { for (const v of [-1, 0, 1]) m.terrain = remplacer(m.terrain, caseDe(col) + v, 'M'); }],
  'place en mer': [/objet inaccessible/, m => { m.places[5].x = m.places[5].y = 8; }],
  'territoire morcelé': [/en plusieurs morceaux/, m => { m.zones = remplacer(m.zones, caseDe(m.places[5]), m.zones[caseDe(m.places[0])]); }],
  'case sans territoire': [/statut de territoire/, m => { m.zones = remplacer(m.zones, caseDe(m.places[5]) + 1, '!'); }],
  'nom en double': [/nom vide ou en double/, m => { m.places[6].nom = m.places[5].nom; }],
  'gisement mal semé': [/mauvais terrain/, m => { const g = m.gisements.find(o => o.genre === 'ble'); g.genre = 'bois'; }],
  'camp aux portes d’une cité': [/trop près d’une place/, m => { m.camps[0].x = m.places[0].x + 160; m.camps[0].y = m.places[0].y; }],
  'rivière coupée': [/rivière/, m => { m.terrain = m.terrain.replace('r', 'p'); }],
  'terre au bord de la carte': [/marge de mer/, m => { m.terrain = remplacer(m.terrain, 3 * m.colonnes + 9, 'p'); }],
  'ressource manquante': [/manque de ressources/, m => { for (const t of m.territoires) t.ressource = 'ble'; }],
};
for (const [nom, [attendu, saboter]] of Object.entries(sabotages)) test('la vérification voit : ' + nom, () => {
  const monde = structuredClone(MONDE);
  saboter(monde);
  assert.match(verifierMonde(monde).join('\n'), attendu);
});
