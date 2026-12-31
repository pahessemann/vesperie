// Cadrage de la carte : centre en unités de carte, zoom en pixels d'écran par unité.
import { MONDE } from '../moteur/monde.js';

const ZOOM_MIN = 0.25, ZOOM_MAX = 2.5;
const MARGE_X = 340, MARGE_Y = 320; // les bords du continent doivent pouvoir sortir de sous les panneaux

export const vue = { x: MONDE.largeur / 2, y: MONDE.hauteur / 2, z: 1, largeur: 1280, hauteur: 720 };

export const versEcran = (x, y) => [(x - vue.x) * vue.z + vue.largeur / 2, (y - vue.y) * vue.z + vue.hauteur / 2];
export const versCarte = (ex, ey) => [(ex - vue.largeur / 2) / vue.z + vue.x, (ey - vue.hauteur / 2) / vue.z + vue.y];

export function visible(x, y, marge = 120) {
  const [ex, ey] = versEcran(x, y);
  return ex > -marge && ey > -marge && ex < vue.largeur + marge && ey < vue.hauteur + marge;
}

function borne(centre, taille, ecran, marge) {
  const demi = Math.max(0, ecran / 2 - marge) / vue.z;
  return demi * 2 >= taille ? taille / 2 : Math.min(taille - demi, Math.max(demi, centre));
}

export function borner() {
  const entier = Math.min(vue.largeur / MONDE.largeur, vue.hauteur / MONDE.hauteur);
  vue.z = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, entier, vue.z));
  vue.x = borne(vue.x, MONDE.largeur, vue.largeur, MARGE_X);
  vue.y = borne(vue.y, MONDE.hauteur, vue.hauteur, MARGE_Y);
}

export function centrer(x, y) {
  vue.x = x;
  vue.y = y;
  borner();
}

export const deplacer = (dx, dy) => centrer(vue.x - dx / vue.z, vue.y - dy / vue.z);

// Le point de la carte sous le curseur reste sous le curseur.
export function zoomer(facteur, ex, ey) {
  const [x, y] = versCarte(ex, ey);
  vue.z *= facteur;
  borner();
  const [nx, ny] = versCarte(ex, ey);
  centrer(vue.x + x - nx, vue.y + y - ny);
}
