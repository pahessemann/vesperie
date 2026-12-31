// Point d'entrée : branche les entrées et fait tourner la boucle d'affichage.
import { ui, ordonner, sauver } from './jeu.js';
import { avancerPas, ecouler } from './temps.js';
import { dessiner, dessinerMini } from './rendu.js';
import { rafraichir } from './panneaux.js';
import { afficherAccueil, commencer } from './partie.js';
import { preparerExercice, preparerApercu } from './exercice.js';
import { ecouter } from './entrees.js';

const carte = document.getElementById('carte');
const mini = document.getElementById('mini');
const adresse = new URLSearchParams(location.search);
let dernier = 0, images = 0, seconde = 0;

function boucle(ms) {
  requestAnimationFrame(boucle); // d'abord : une image ratée ne doit pas arrêter le jeu
  const t = ms / 1000;
  const dt = Math.min(t - dernier, 0.25);
  const maintenant = Date.now();
  dernier = t;
  // Un message s'efface après vingt secondes d'affichage : seul compte le temps passé à l'écran.
  for (const m of ui.messages) m.vie -= dt * 1000;
  if (ui.messages.some(m => m.vie <= 0)) {
    ui.messages = ui.messages.filter(m => m.vie > 0);
    ui.sale = true;
  }
  if (ui.pret) ecouler(maintenant);
  // Les durées restantes se décomptent à l'écran : les panneaux sont rafraîchis au moins chaque seconde.
  if (Math.floor(maintenant / 1000) !== seconde) {
    seconde = Math.floor(maintenant / 1000);
    ui.sale = true;
  }
  if (ui.sale) rafraichir();
  if (!ui.pret) return;
  dessiner(carte, t, dt);
  if (images++ % 6 === 0) dessinerMini(mini);
}

window.addEventListener('error', e => {
  ui.panne = e.message;
  ui.sale = true;
});
// L'état et son horloge partent ensemble dès que la page se cache ou se ferme : le retour repartira de là.
window.addEventListener('pagehide', sauver);
document.addEventListener('visibilitychange', () => { if (document.hidden) sauver(); });

// Pour les essais : ces pas s'ajoutent à ceux de l'horloge.
window.vesperie = {
  etat: () => ui.state,
  ui,
  avancer(n = 1, absent = false) {
    for (let i = 0; i < n && avancerPas(absent); i++);
    return ui.state.pas;
  },
  ordre: ordonner,
};

ui.cel=!adresse.has('peinte');
ui.dev = adresse.has('dev');
ui.essai = adresse.has('essai');
ecouter();
if (ui.essai) {
  commencer({ graine: 1, joueur: 'r1' });
  const mode = adresse.get('essai');
  if (ui.dev && ['siege','frontiere'].includes(mode)) {
    ui.selection = preparerExercice(ui.state, mode);
    ui.conseil = null;
    ui.absenceDev = mode === 'siege';
  } else preparerApercu(mode);
}
else afficherAccueil();
requestAnimationFrame(boucle);
