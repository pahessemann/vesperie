import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMPS, REGLES } from '../src/moteur/regles.js';
import { nouvellePartie, royaumesVivants } from '../src/moteur/etat.js';
import { avancer } from '../src/moteur/pas.js';

const DUREE = 2 * TEMPS.pasParJour, SAUVEGARDE = TEMPS.pasParJour + 7;

function jouer(state, jusqua, suivre = () => {}) {
  while (state.pas < jusqua && !state.fin) {
    avancer(state);
    suivre(state);
  }
  return state;
}

test('une partie entre cinq IA vit, se répète à l’identique et reprend à l’identique', () => {
  let sauvegarde = null, prises = 0, combats = 0, proprios = '';
  const premiere = jouer(nouvellePartie({ graine: 7, joueur: null }), DUREE, state => {
    if (state.pas === SAUVEGARDE) sauvegarde = JSON.stringify(state);
    const actuels = Object.values(state.places).map(p => p.proprio).join();
    if (actuels !== proprios) prises++;
    proprios = actuels;
    combats += state.batailles.filter(b => b.fin === state.pas).length;
  });
  assert.ok(prises > 15, prises + ' changements de propriétaire');
  assert.ok(combats > 30, combats + ' combats');
  assert.ok(royaumesVivants(premiere).length === 5, 'un royaume est tombé en deux jours');
  assert.ok(premiere.batailles.length <= REGLES.batailles && premiere.journal.length <= REGLES.journal);
  const finale = JSON.stringify(premiere);
  assert.equal(JSON.stringify(jouer(nouvellePartie({ graine: 7, joueur: null }), DUREE)), finale, 'même graine, partie différente');
  if (sauvegarde) assert.equal(JSON.stringify(jouer(JSON.parse(sauvegarde), DUREE)), finale, 'la sauvegarde ne rejoue pas à l’identique');
});

test('deux graines donnent deux parties différentes', () => {
  const placesA = jouer(nouvellePartie({ graine: 1, joueur: null }), 3000).places;
  assert.notDeepEqual(jouer(nouvellePartie({ graine: 2, joueur: null }), 3000).places, placesA);
});
