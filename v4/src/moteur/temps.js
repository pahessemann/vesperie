// Du temps réel aux pas de simulation. Seule source du temps écoulé ; l'horloge est lue par l'appelant.
import { TEMPS } from './regles.js';

// horloge et maintenant en millisecondes. La nouvelle horloge n'avance que de pas entiers : le reste servira au prochain appel.
export function rattraper(horloge, maintenant, vitesse = 1) {
  if (maintenant < horloge) return { pas: 0, horloge: maintenant, recul: true };
  const duree = TEMPS.secondesParPas * 1000 / vitesse, pas = Math.floor((maintenant - horloge) / duree);
  // Aux grandes vitesses un pas dure une fraction de milliseconde : l'arrondi ne doit pas dépasser maintenant.
  return { pas, horloge: Math.min(maintenant, horloge + pas * duree) };
}

// Part d'un rythme horaire due à cette minute. Le numéro de la minute sert de compteur : aucune fraction n'est perdue.
export function duCetteMinute(pas, parHeure) {
  const minute = Math.floor(pas / TEMPS.pasParMinute);
  return Math.floor(minute * parHeure / 60) - Math.floor((minute - 1) * parHeure / 60);
}

// « 4 j 23 h », « 3 h 20 min », « 3 min 20 s », « 15 s ».
export function dureeTexte(pas) {
  const s = pas * TEMPS.secondesParPas, unites = [[86400, 'j'], [3600, 'h'], [60, 'min'], [1, 's']];
  const k = Math.max(0, unites.findIndex(([n]) => s >= n)), [grand, nom] = unites[k], suite = unites[k + 1];
  const reste = suite ? Math.floor(s % grand / suite[0]) : 0;
  return s < 1 ? '0 s' : Math.floor(s / grand) + ' ' + nom + (reste ? ' ' + reste + ' ' + suite[1] : '');
}
