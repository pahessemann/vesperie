// Mise en forme des textes, nombres, dates et durées.
import { TYPES, RESSOURCES, UNITES, PLACES, TEMPS } from '../moteur/regles.js';

export const NOMS_RESSOURCES = { ble: 'blé', bois: 'bois', fer: 'fer', or: 'or' };

export const echapper = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const typographie = html => html.replace(/ ([:;?!»%])/g, '\u202f$1').replace(/« /g, '«\u202f');
export const majuscule = s => s.charAt(0).toUpperCase() + s.slice(1);
// « de » suivi d'un nom à article : de l'Orlande, du Valdor, des Marches.
export const de = nom => `de ${nom}`.replace(/^de le /, 'du ').replace(/^de les /, 'des ');

export const fmtNombre = n => (Math.round(n) + 0).toLocaleString('fr-FR'); // + 0 : jamais « -0 »
export const fmtSigne = n => (Math.round(n) < 0 ? '−' : '+') + fmtNombre(Math.abs(n));
export const fmtSoldats = n => `${fmtNombre(n)} soldat${n > 1 ? 's' : ''}`;
// Un stock garde ses fractions dans l'état, mais seule sa part entière peut être dépensée.
export const fmtStock = n => fmtNombre(Math.floor(n + 1e-6));

// Durée de la campagne : « Jour 3, 14 h 05 ».
export function fmtDate(pas) {
  const heures = Math.floor(pas % TEMPS.pasParJour / TEMPS.pasParHeure);
  const minutes = Math.floor(pas % TEMPS.pasParHeure / TEMPS.pasParMinute);
  return `Jour ${Math.floor(pas / TEMPS.pasParJour) + 1}, ${heures}\u00a0h\u00a0${String(minutes).padStart(2, '0')}`;
}

const DUREES = [[86400, 'j'], [3600, 'h'], [60, 'min'], [1, 's']];
// Durée réelle en secondes, par ses deux plus grandes unités : « 4 j 3 h », « 3 min 20 s », « 15 s ».
export function fmtDuree(secondes) {
  const s = Math.max(0, Math.ceil(secondes));
  const rang = DUREES.findIndex(([n]) => s >= n);
  const k = rang < 0 ? DUREES.length - 1 : rang;
  const [grand, nom] = DUREES[k], suite = DUREES[k + 1];
  const reste = suite ? Math.floor(s % grand / suite[0]) : 0;
  return `${Math.floor(s / grand)}\u00a0${nom}` + (reste ? ` ${reste}\u00a0${suite[1]}` : '');
}
export const fmtPas = pas => fmtDuree(pas * TEMPS.secondesParPas);
// Ancienneté d'un événement, en pas : « à l'instant », « il y a 12 min ».
export function fmtAge(pas) {
  const minutes = Math.floor(pas / TEMPS.pasParMinute);
  return minutes < 1 ? 'à l\'instant' : `il y a ${fmtDuree(minutes * 60)}`;
}

export const fmtQuantites = q => RESSOURCES.filter(r => q[r]).map(r => `${fmtNombre(q[r])} ${NOMS_RESSOURCES[r]}`).join(', ');
export const fmtCout = (type, nombre) => fmtQuantites(
  Object.fromEntries(Object.entries(UNITES[type].cout).map(([r, prix]) => [r, prix * nombre])));

export const troupesVides = () => Object.fromEntries(TYPES.map(t => [t, 0]));

// Ici plutôt que chez les appelants : regles.js et etat.js exportent tous deux un « PLACES ».
export const REGLES_PLACES = PLACES;
export const nomGenre = place => PLACES[place.genre].nom;
