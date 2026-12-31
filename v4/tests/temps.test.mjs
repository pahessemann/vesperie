import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMPS, RESSOURCES, VERSION_REGLES } from '../src/moteur/regles.js';
import { nouvellePartie, capacite, revenus, troupesVides, migrer } from '../src/moteur/etat.js';
import { rattraper, duCetteMinute, dureeTexte } from '../src/moteur/temps.js';
import { avancer } from '../src/moteur/pas.js';
import { partie } from './aides.mjs';

const PAS = TEMPS.secondesParPas * 1000, T0 = 1.8e12;

test('rattraper compte les pas entiers et conserve le reste', () => {
  assert.deepEqual(rattraper(T0, T0 + PAS - 1), { pas: 0, horloge: T0 });
  assert.deepEqual(rattraper(T0, T0 + 3 * PAS + 10), { pas: 3, horloge: T0 + 3 * PAS });
  assert.equal(rattraper(T0, T0 + 3600e3).pas, TEMPS.pasParHeure);
  assert.equal(rattraper(T0, T0 + 60e3, 60).pas, TEMPS.pasParHeure);
});

test('rattraper ne compte aucun pas deux fois, quel que soit le découpage', () => {
  for (const vitesse of [1, 60, 720, 7200]) {
    let horloge = T0, total = 0, maintenant = T0;
    for (let k = 0; k < 2000; k++) {
      maintenant += (k * 7919) % 97;
      const r = rattraper(horloge, maintenant, vitesse);
      ({ horloge } = r);
      total += r.pas;
      assert.equal(rattraper(horloge, maintenant, vitesse).pas, 0);
    }
    const attendu = (maintenant - T0) * vitesse / PAS;
    assert.ok(total <= attendu + 1e-3 && total > attendu - 2, vitesse + ' : ' + total + ' pour ' + attendu);
  }
});

test('une horloge reculée ne rend aucun pas et repart de l’instant présent', () => {
  assert.deepEqual(rattraper(T0, T0 - 5000), { pas: 0, horloge: T0 - 5000, recul: true });
});

test('les rythmes horaires tombent juste, même fractionnaires à la minute', () => {
  for (const parHeure of [60, 100, 240, 7]) {
    let total = 0;
    for (let k = 1; k <= 60; k++) total += duCetteMinute(k * TEMPS.pasParMinute, parHeure);
    assert.equal(total, parHeure);
  }
});

test('les durées se lisent en temps réel', () => {
  assert.equal(dureeTexte(120 * TEMPS.pasParHeure), '5 j');
  assert.equal(dureeTexte(119 * TEMPS.pasParHeure), '4 j 23 h');
  assert.equal(dureeTexte(40), '3 min 20 s');
  assert.equal(dureeTexte(0), '0 s');
});

test('le montant affiché tombe chaque minute jusqu’au remplissage des entrepôts', () => {
  const state = partie({ joueur: 'r1' }), avant = { ...state.royaumes.r1.ressources }, parMinute = revenus(state, 'r1');
  // Seul au monde : rien ne vient changer ses revenus pendant la journée.
  for (const id of ['r2', 'r3', 'r4', 'r5']) state.royaumes[id].vivant = false;
  while (state.pas < TEMPS.pasParMinute - 1) avancer(state);
  assert.deepEqual(state.royaumes.r1.ressources, avant);
  avancer(state);
  assert.ok(Math.abs(state.royaumes.r1.ressources.ble - avant.ble - parMinute.ble) < 1e-6);
  while (state.pas < TEMPS.pasParJour) avancer(state);
  for (const r of RESSOURCES) assert.ok(Math.abs(state.royaumes.r1.ressources[r] - Math.min(capacite(state,"r1")[r],avant[r]+parMinute[r]*1440)) < 1e-6, r);
  assert.deepEqual(state.royaumes.r1.hopital, troupesVides());
});

test('des pas joués d’une traite ou en deux séances donnent la même partie, absence comprise', () => {
  const absent = pas => pas > 2000 && pas <= 4500;
  const jouer = (state, fin) => { while (state.pas < fin) avancer(state, absent(state.pas + 1)); return state; };
  const traite = jouer(nouvellePartie({ graine: 3 }), 6000);
  const reprise = jouer(JSON.parse(JSON.stringify(jouer(nouvellePartie({ graine: 3 }), 3333))), 6000);
  assert.equal(JSON.stringify(reprise), JSON.stringify(traite));
});

test('une sauvegarde de version 5 passe par migrer et continue de jouer ; une version inconnue est refusée', () => {
  const state = nouvellePartie({ graine: 6 });
  // Jusqu'à ce que des marches soient en campagne : la sauvegarde en contient.
  while (state.pas < 600 || !Object.keys(state.marches).length) avancer(state);
  // L'état tel que la version 5 l'écrivait : sans ouvrages, camions, vivres ni ingénieurs.
  const ancien = JSON.parse(JSON.stringify(state, (cle, valeur) => (['ouvrages', 'camions', 'fabrication', 'vivres', 'ingenieurs', 'missions', 'disette'].includes(cle) ? undefined : valeur)));
  ancien.version = 5;
  assert.equal(migrer(ancien), ancien);
  assert.deepEqual([ancien.version, ancien.ouvrages], [VERSION_REGLES, {}]);
  assert.ok(Object.values(ancien.marches).every(m => m.vivres === 1 && m.camions === 0 && m.troupes.ingenieurs === 0));
  assert.ok(Object.values(ancien.royaumes).every(r => r.camions === 0 && r.fabrication === null && r.hopital.ingenieurs === 0));
  for (let k = 0; k < 3000; k++) avancer(ancien);
  assert.deepEqual(JSON.parse(JSON.stringify(ancien)), ancien);
  assert.equal(migrer(ancien), ancien, 'un état à jour passe tel quel');
  for (const inconnu of [null, {}, { version: 4 }, { version: VERSION_REGLES + 1 }]) assert.equal(migrer(inconnu), null);
});
