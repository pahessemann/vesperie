// Terrain, territoires et routes. Tout ce qui est mémorisé ici ne dépend que de MONDE, jamais de la partie.
import { MONDE } from './monde.js';
import { TERRAINS } from './regles.js';

const { maille, colonnes, lignes } = MONDE;
const CASES = colonnes * lignes;
const COUTS = Float64Array.from(MONDE.terrain, t => TERRAINS[t].cout);   // 0 : infranchissable
const COUT_MIN = Math.min(...COUTS.filter(c => c > 0));
const DIAGONALE = Math.SQRT2;
const VOISINS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
  .map(([dc, dl]) => ({ dc, dl, pas: dc && dl ? DIAGONALE : 1 }));

const caseEn = (x, y) => {
  const c = Math.floor(x / maille), l = Math.floor(y / maille);
  return c >= 0 && l >= 0 && c < colonnes && l < lignes ? l * colonnes + c : -1;
};
const centre = i => [(i % colonnes + 0.5) * maille, (Math.floor(i / colonnes) + 0.5) * maille];

export function terrainEn(x, y) {
  return MONDE.terrain[caseEn(x, y)] ?? 'm';
}
export function franchissable(x, y) {
  return COUTS[caseEn(x, y)] > 0;
}
export function vitesseEn(x, y) {
  return TERRAINS[terrainEn(x, y)].vitesse;
}
export function zoneEn(x, y) {
  const i = caseEn(x, y);
  return i < 0 ? null : MONDE.territoires[MONDE.zones.charCodeAt(i) - 48]?.id ?? null;
}

// Composantes connexes : évite d'explorer tout le continent pour une arrivée hors d'atteinte.
const COMPOSANTES = (() => {
  const num = new Int32Array(CASES);
  let n = 0;
  for (let depart = 0; depart < CASES; depart++) {
    if (!COUTS[depart] || num[depart]) continue;
    const pile = [depart];
    num[depart] = ++n;
    while (pile.length) {
      const i = pile.pop(), c = i % colonnes;
      for (const j of [c ? i - 1 : -1, c < colonnes - 1 ? i + 1 : -1, i - colonnes, i + colonnes]) {
        if (j >= 0 && j < CASES && COUTS[j] && !num[j]) { num[j] = n; pile.push(j); }
      }
    }
  }
  return num;
})();

function caseLaPlusProche(x, y, composante) {
  let choix = -1, min = Infinity;
  for (let i = 0; i < CASES; i++) {
    if (COMPOSANTES[i] !== composante) continue;
    const [cx, cy] = centre(i), d = (cx - x) ** 2 + (cy - y) ** 2;
    if (d < min) { min = d; choix = i; }
  }
  return choix;
}

// Tableaux réutilisés d'une recherche à l'autre ; vu[i] === tour dit si la case i a été atteinte cette fois-ci.
const cout = new Float64Array(CASES), estime = new Float64Array(CASES);
const parent = new Int32Array(CASES), vu = new Int32Array(CASES), clos = new Int32Array(CASES);
const tas = [];
let tour = 0;

const avant = (i, j) => estime[i] < estime[j] || (estime[i] === estime[j] && i < j);
function empiler(i) {
  let k = tas.length;
  while (k) {
    const p = (k - 1) >> 1;
    if (!avant(i, tas[p])) break;
    tas[k] = tas[p];
    k = p;
  }
  tas[k] = i;
}
function depiler() {
  const tete = tas[0], i = tas.pop(), n = tas.length;
  if (!n) return tete;
  let k = 0;
  for (;;) {
    let f = 2 * k + 1;
    if (f >= n) break;
    if (f + 1 < n && avant(tas[f + 1], tas[f])) f++;
    if (!avant(tas[f], i)) break;
    tas[k] = tas[f];
    k = f;
  }
  tas[k] = i;
  return tete;
}

// Suite des cases du départ à l'arrivée, extrémités comprises.
function rechercher(depart, arrivee) {
  const ac = arrivee % colonnes, al = Math.floor(arrivee / colonnes);
  const heuristique = i => {
    const dc = Math.abs(i % colonnes - ac), dl = Math.abs(Math.floor(i / colonnes) - al);
    return (Math.max(dc, dl) + (DIAGONALE - 1) * Math.min(dc, dl)) * COUT_MIN;
  };
  tour++;
  tas.length = 0;
  cout[depart] = 0;
  estime[depart] = heuristique(depart);
  parent[depart] = -1;
  vu[depart] = tour;
  empiler(depart);
  while (tas.length) {
    const i = depiler();
    if (i === arrivee) break;
    if (clos[i] === tour) continue;
    clos[i] = tour;
    const c = i % colonnes, l = Math.floor(i / colonnes);
    for (const { dc, dl, pas } of VOISINS) {
      if (c + dc < 0 || c + dc >= colonnes || l + dl < 0 || l + dl >= lignes) continue;
      const j = i + dc + dl * colonnes;
      if (!COUTS[j] || clos[j] === tour) continue;
      if (dc && dl && !(COUTS[i + dc] && COUTS[i + dl * colonnes])) continue;
      const total = cout[i] + pas * (COUTS[i] + COUTS[j]) / 2;
      if (vu[j] === tour && total >= cout[j]) continue;
      vu[j] = tour;
      cout[j] = total;
      parent[j] = i;
      estime[j] = total + heuristique(j);
      empiler(j);
    }
  }
  const cases = [];
  for (let i = arrivee; i >= 0; i = parent[i]) cases.push(i);
  return cases.reverse();
}

// Coût du segment direct, Infinity s'il touche une case infranchissable. Par un coin, les deux cases voisines comptent.
function coutDirect([x0, y0], [x1, y1]) {
  const dx = x1 - x0, dy = y1 - y0, longueur = Math.hypot(dx, dy);
  let c = Math.floor(x0 / maille), l = Math.floor(y0 / maille), t = 0, total = 0;
  const sc = Math.sign(dx), sl = Math.sign(dy);
  const pasC = sc ? maille / Math.abs(dx) : Infinity, pasL = sl ? maille / Math.abs(dy) : Infinity;
  let tc = sc ? ((c + (sc > 0 ? 1 : 0)) * maille - x0) / dx : Infinity;
  let tl = sl ? ((l + (sl > 0 ? 1 : 0)) * maille - y0) / dy : Infinity;
  for (;;) {
    const ici = COUTS[l * colonnes + c];
    if (!ici) return Infinity;
    const suivant = Math.min(tc, tl, 1);
    total += (suivant - t) * longueur * ici;
    if (suivant >= 1) return total;
    t = suivant;
    if (Math.abs(tc - tl) < 1e-9) {
      if (!COUTS[l * colonnes + c + sc] || !COUTS[(l + sl) * colonnes + c]) return Infinity;
      c += sc; l += sl; tc += pasC; tl += pasL;
    } else if (tc < tl) { c += sc; tc += pasC; } else { l += sl; tl += pasL; }
  }
}

function lisser(points) {
  const garde = [points[0]];
  let ancre = 0, parcouru = 0;
  for (let k = 1; k < points.length; k++) {
    const pas = coutDirect(points[k - 1], points[k]);
    if (k - ancre > 1 && coutDirect(points[ancre], points[k]) > parcouru + pas + 1e-6) {
      ancre = k - 1;
      garde.push(points[ancre]);
      parcouru = 0;
    }
    parcouru += pas;
  }
  garde.push(points.at(-1));
  return garde;
}

const routes = new Map();
const ROUTES_MAX = 4000;
const enXY = p => (Array.isArray(p) ? p : [p.x, p.y]);

// depart et arrivee : [x, y] ou { x, y }.
export function trouverRoute(depart, arrivee) {
  const de = enXY(depart), vers = enXY(arrivee), cle = de + ' ' + vers;
  if (!routes.has(cle)) {
    if (routes.size >= ROUTES_MAX) routes.clear();
    routes.set(cle, calculerRoute(de, vers));
  }
  const route = routes.get(cle);
  return route && { points: route.points.map(p => [...p]), longueur: route.longueur };
}

function calculerRoute(de, vers) {
  const i = caseEn(...de);
  if (!(COUTS[i] > 0)) return null;
  let j = caseEn(...vers), fin = vers;
  if (!(COUTS[j] > 0)) {
    j = caseLaPlusProche(...vers, COMPOSANTES[i]);
    fin = centre(j);
  }
  if (COMPOSANTES[i] !== COMPOSANTES[j]) return null;
  let points = [de, ...rechercher(i, j).slice(1, -1).map(centre), fin];
  for (let n = 0; n !== points.length;) {
    n = points.length;
    points = lisser(points);
  }
  let longueur = 0;
  for (let k = 1; k < points.length; k++) longueur += Math.hypot(points[k][0] - points[k - 1][0], points[k][1] - points[k - 1][1]);
  return { points: points.slice(1), longueur };
}
