// Générateur du continent de Vespérie 4 : node outils/generer-monde.mjs [graine]
import { TERRAINS } from '../src/moteur/regles.js';

const C = 256, L = 160, N = C * L, MAILLE = 16;
const V4 = [1, -1, C, -C], V8 = [...V4, C + 1, C - 1, 1 - C, -1 - C];   // les diagonales alternent droite et gauche, comme 1 et -1
const LOIN = 1e9;
const MIN = { place: 220, cite: 900, campPlace: 150, campCite: 400, gisement: 60 };
const RELIEFS = 40, RETENUS = 4, PEUPLEMENTS = 6;   // candidats essayés

const colonne = i => i % C, ligne = i => (i / C) | 0;
const centre = i => ({ x: (colonne(i) + 0.5) * MAILLE, y: (ligne(i) + 0.5) * MAILLE });
const caseDe = o => Math.floor(o.y / MAILLE) * C + Math.floor(o.x / MAILLE);
const ecart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const enCases = (i, j) => Math.hypot(colonne(i) - colonne(j), ligne(i) - ligne(j));
const enUnites = d => d * MAILLE / 10;          // les propagations comptent en dixièmes de case
const cases = test => { const r = []; for (let i = 0; i < N; i++) if (test(i)) r.push(i); return r; };
const id = (lettre, n) => lettre + String(n + 1).padStart(2, '0');

// ---------- Outils ----------

function mulberry32(graine) {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function melanger(liste, alea) {
  for (let i = liste.length - 1; i > 0; i--) {
    const j = Math.floor(alea() * (i + 1));
    [liste[i], liste[j]] = [liste[j], liste[i]];
  }
  return liste;
}

// Bruit de valeur à plusieurs octaves, entre 0 et 1.
function creerBruit(alea) {
  const T = 64, grille = Float32Array.from({ length: T * T }, alea);
  // Chaque octave est tournée, sinon la grille du bruit se lirait dans les côtes et les forêts.
  const tours = [0, 1, 2, 3, 4].map(o => [Math.cos(0.6 + o * 1.1) * 2.03 ** o, Math.sin(0.6 + o * 1.1) * 2.03 ** o]);
  const valeur = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const g = (a, b) => grille[(b & (T - 1)) * T + (a & (T - 1))];
    const haut = g(xi, yi) * (1 - u) + g(xi + 1, yi) * u;
    const bas = g(xi, yi + 1) * (1 - u) + g(xi + 1, yi + 1) * u;
    return haut * (1 - v) + bas * v;
  };
  return (x, y, octaves = 4) => {
    let somme = 0, poids = 0;
    for (let o = 0, a = 1; o < octaves; o++, a /= 2) {
      const [cos, sin] = tours[o];
      somme += a * valeur(x * cos - y * sin + o * 17.3, x * sin + y * cos + o * 9.1);
      poids += a;
    }
    return somme / poids;
  };
}

// Dijkstra à seaux depuis plusieurs sources. cout : dixièmes de case pour entrer dans une case (0 à 44, 0 = infranchissable).
// Huit directions sans couper les coins. Rend la distance et le rang de la source la plus proche.
function propager(sources, cout) {
  const dist = new Int32Array(N).fill(LOIN), source = new Int32Array(N).fill(-1);
  const seaux = Array.from({ length: 64 }, () => []);
  let reste = sources.length;
  sources.forEach((i, s) => { dist[i] = 0; source[i] = s; seaux[0].push(i); });
  for (let d = 0; reste; d++) {
    const seau = seaux[d & 63];
    for (const i of seau) {
      reste--;
      if (dist[i] !== d) continue;
      for (let k = 0; k < 8; k++) {
        const j = i + V8[k];
        if (!cout[j] || (k > 3 && !(cout[i + V8[k & 1]] && cout[j - V8[k & 1]]))) continue;
        const arrivee = d + (k < 4 ? cout[j] : Math.round(cout[j] * 1.414));
        if (arrivee >= dist[j]) continue;
        dist[j] = arrivee;
        source[j] = source[i];
        seaux[arrivee & 63].push(j);
        reste++;
      }
    }
    seau.length = 0;
  }
  return { dist, source };
}

const PARTOUT = new Uint8Array(N).fill(10);
const distanceA = test => propager(cases(test), PARTOUT).dist;
const couts = terrain => Uint8Array.from(terrain, t => TERRAINS[t].franchissable ? Math.round(TERRAINS[t].cout * 10) : 0);

// Composantes connexes en quatre directions (ce qui équivaut à huit directions sans couper les coins).
function composantes(test) {
  const num = new Int32Array(N).fill(-1), groupes = [];
  for (let d = 0; d < N; d++) {
    if (num[d] >= 0 || !test(d)) continue;
    const groupe = [d];
    num[d] = groupes.length;
    for (const i of groupe) for (const v of V4) {
      const j = i + v;
      if (j < 0 || j >= N || num[j] >= 0 || (Math.abs(v) === 1 && ligne(i) !== ligne(j)) || !test(j)) continue;
      num[j] = groupes.length;
      groupe.push(j);
    }
    groupes.push(groupe);
  }
  return { num, groupes };
}
const plusGrand = groupes => groupes.reduce((a, b) => (b.length > a.length ? b : a), []);

// ---------- Relief et terrain ----------

function formerContinent(bruit) {
  const h = new Float32Array(N).fill(-9);
  for (let l = 7; l < L - 7; l++) for (let c = 7; c < C - 7; c++) {
    const u = (c + 0.5 - C / 2) / (C / 2 - 6) + (bruit(c / 48, l / 48, 3) - 0.5) * 0.7;
    const v = (l + 0.5 - L / 2) / (L / 2 - 6) + (bruit(c / 48 + 20, l / 48 + 20, 3) - 0.5) * 0.9;
    const bord = Math.min(c - 6, C - 7 - c, l - 6, L - 7 - l);
    // Près de la marge, la côte recule d'une profondeur variable : elle ne suit jamais le cadre.
    const recul = 1.7 * Math.max(0, 1 - bord / (2 + 18 * bruit(c / 11 + 40, l / 11 + 40, 2)));
    h[l * C + c] = 1 - Math.hypot(u, v) + (bruit(c / 32 + 7, l / 32 + 31, 5) - 0.5) * 1.9 - recul;
  }
  const seuil = h.slice().sort()[Math.floor(N * (1 - 0.565))];
  const terre = Uint8Array.from(h, v => (v > seuil ? 1 : 0));
  const eaux = composantes(i => !terre[i]).groupes;
  for (const lac of eaux) if (lac !== plusGrand(eaux)) for (const i of lac) terre[i] = 1;
  const { groupes } = composantes(i => terre[i]);
  const continent = plusGrand(groupes);
  for (const ilot of groupes) if (ilot !== continent && (ilot.length < 8 || ilot.length > 130)) for (const i of ilot) terre[i] = 0;
  return { terre, continent };
}

// Part de son cadre que remplit un ensemble de cases : 1 pour un rectangle, 0,79 pour une ellipse.
function remplissage(liste) {
  let gauche = C, droite = 0;
  for (const i of liste) { gauche = Math.min(gauche, colonne(i)); droite = Math.max(droite, colonne(i)); }
  return liste.length / (droite - gauche + 1) / (ligne(liste.at(-1)) - ligne(liste[0]) + 1);
}
// La plus longue suite de cases de côte alignées sur la grille.
function coteDroite(terre) {
  let max = 0;
  for (const v of V4) {
    const pas = Math.abs(v) === 1 ? C : 1, suite = new Uint8Array(N);
    for (let i = C; i < N - C; i++) if (terre[i] && !terre[i + v]) max = Math.max(max, suite[i] = suite[i - pas] + 1);
  }
  return max;
}

// Cinq foyers bien répartis (relaxation de Lloyd sur le continent) : un par royaume.
function repartirFoyers(alea, continent) {
  let foyers = Array.from({ length: 5 }, () => {
    const i = continent[Math.floor(alea() * continent.length)];
    return [colonne(i), ligne(i)];
  });
  for (let tour = 0; tour < 25; tour++) {
    const s = foyers.map(() => [0, 0, 0]);
    for (let k = 0; k < continent.length; k += 5) {
      const c = colonne(continent[k]), l = ligne(continent[k]);
      const p = s[plusProche(foyers, c, l)];
      p[0] += c; p[1] += l; p[2]++;
    }
    foyers = s.map((p, k) => (p[2] ? [p[0] / p[2], p[1] / p[2]] : foyers[k]));
  }
  return foyers;
}
function plusProche(points, c, l) {
  let choix = 0, min = Infinity;
  points.forEach((p, k) => {
    const d = Math.hypot(p[0] - c, p[1] - l);
    if (d < min) { min = d; choix = k; }
  });
  return choix;
}

// Une chaîne sinueuse le long de chaque frontière entre deux foyers, ouverte aux carrefours et percée de cols.
function leverChaines(alea, bruit, terre, foyers) {
  const aretes = [];
  for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) {
    const [ax, ay] = foyers[a], [bx, by] = foyers[b], d = Math.hypot(bx - ax, by - ay);
    const nx = (bx - ax) / d, ny = (by - ay) / d;
    const point = (t, n = 0) => [(ax + bx) / 2 - ny * t + nx * n, (ay + by) / 2 + nx * t + ny * n];
    const surTerre = t => { const [x, y] = point(t).map(Math.floor); return x >= 0 && x < C && y >= 0 && y < L && terre[y * C + x]; };
    const ts = [];
    for (let t = -140; t <= 140; t++) if (surTerre(t) && [a, b].includes(plusProche(foyers, ...point(t)))) ts.push(t);
    if (!ts.length) continue;
    // À un carrefour de trois régions la chaîne s'arrête ; vers la côte elle s'y jette ou laisse un passage.
    const retrait = (t, sens) => (surTerre(t + 3 * sens) ? 8 : alea() < 0.4 ? -2 : 8);
    const t0 = ts[0] + retrait(ts[0], -1), t1 = ts.at(-1) - retrait(ts.at(-1), 1);
    if (t1 - t0 >= 24) aretes.push({ t0, long: t1 - t0, point });
  }
  aretes.sort((a, b) => b.long - a.long);
  const montagne = new Uint8Array(N), crete = new Uint8Array(N), cols = [];
  aretes.slice(0, 6).forEach(({ t0, long, point }, k) => {
    const axe = s => {
      const bouts = Math.min(1, s / 14, (long - s) / 14);
      return point(t0 + s, (bruit(s / 20 + k * 11, k * 7 + 3, 3) - 0.5) * 32 * Math.max(0, bouts));
    };
    for (let s = 0; s <= long; s += 0.3) {
      const [x, y] = axe(s), r = 1 + 1.2 * bruit(s / 6 + k * 13, k * 5 + 50, 2) * Math.min(1, 0.4 + Math.min(s, long - s) / 8);
      for (let l = Math.floor(y - r); l <= y + r; l++) for (let c = Math.floor(x - r); c <= x + r; c++)
        if (terre[l * C + c] && Math.hypot(c + 0.5 - x, l + 0.5 - y) <= r) montagne[l * C + c] = 1;
      const i = Math.floor(y) * C + Math.floor(x);
      if (terre[i]) crete[i] = 1;
    }
    const n = long < 48 ? 1 : long < 85 ? 2 : 3;
    for (let q = 0; q < n; q++) {
      const [x, y] = axe(long * (q + 0.5 + (alea() - 0.5) * 0.3) / n);
      cols.push(Math.floor(y) * C + Math.floor(x));
    }
  });
  for (let i = 0; i < N; i++) if (cols.some(k => enCases(i, k) < 3.3)) montagne[i] = crete[i] = 0;
  return { montagne, crete, cols, nombre: Math.min(6, aretes.length) };
}

// Les chaînes sont les morceaux de montagne que relient les cols.
function defautsMontagnes(mont, terre, cols) {
  const defauts = [], chaines = composantes(i => mont(i) || cols.some(k => enCases(i, k) < 5)).groupes;
  if (chaines.length < 4 || chaines.length > 6) defauts.push(chaines.length + ' chaînes de montagnes');
  for (const g of chaines) {
    const n = cols.filter(k => g.includes(k)).length;
    if (n < 1 || n > 3) defauts.push('chaîne à ' + n + ' cols');
  }
  for (const k of cols) {
    const libre = [-C, 0, C].every(v => [-1, 0, 1].every(h => terre(k + v + h) && !mont(k + v + h)));
    const flancs = cases(i => mont(i) && enCases(i, k) < 8).map(i => Math.atan2(ligne(i) - ligne(k), colonne(i) - colonne(k)));
    if (!libre || !flancs.some(a => flancs.some(b => Math.cos(a - b) < -0.7))) defauts.push('col mal ouvert en case ' + k);
  }
  return defauts;
}

// Des sources proches des montagnes jusqu'à la mer, par le chemin le moins coûteux d'un relief bruité (d'où les méandres).
function tracerRivieres(alea, bruit, terre, montagne, dMont, dMer, interdits) {
  const cout = new Uint8Array(N);
  for (let i = 0; i < N; i++) if (terre[i] && !montagne[i] && dMont[i] >= 20 && !interdits.some(k => enCases(i, k) < 5)) {
    const b = bruit(colonne(i) / 7 + 9, ligne(i) / 7 + 9, 2);
    cout[i] = 2 + Math.round(42 * Math.min(1, Math.max(0, (b - 0.15) * 1.5)) ** 2);
  }
  const { dist } = propager(cases(i => !terre[i]), cout);
  const voisines = (i, liste) => V4.filter(v => liste.includes(i + v)).length;
  const rivieres = [];
  for (const depart of melanger(cases(i => cout[i] && dMont[i] <= 40 && dMer[i] >= 160 && dist[i] < LOIN), alea).slice(0, 400)) {
    if (rivieres.length === 9) break;
    if (rivieres.some(r => enCases(r[0], depart) < 16)) continue;
    const cours = [depart];
    for (let i = depart; ;) {
      if (V4.some(v => !terre[i + v])) break;
      let aval = V4.map(v => i + v).find(j => dist[j] + cout[i] === dist[i]);
      if (aval === undefined) {
        // Pas en diagonale : une case d'angle garde le ruban continu, donc impossible à franchir en biais.
        const [h, v] = [1, -1].flatMap(h => [[h, C], [h, -C]]).find(([h, v]) => cout[i + h] && cout[i + v]
          && dist[i + h + v] + Math.round(cout[i] * 1.414) === dist[i]);
        aval = i + h + v;
        cours.push([i + h, i + v].sort((a, b) => voisines(a, cours) - voisines(b, cours) || cout[a] - cout[b])[0]);
      }
      cours.push(i = aval);
    }
    if (cours.length < 24 || cours.some(i => voisines(i, cours) > 2 || (i !== cours.at(-1) && V4.some(v => !terre[i + v])))) continue;
    if (!rivieres.some(r => r.some(i => cours.some(j => enCases(i, j) < 7)))) rivieres.push(cours);
  }
  return rivieres;
}

function peindreTerrain(bruit, terre, continent, montagne, rivieres, dMont, dMer, cites) {
  const terrain = Array.from(terre, (t, i) => (!t ? 'm' : montagne[i] ? 'M' : 'p'));
  for (const i of rivieres.flat()) terrain[i] = 'r';
  // Campagne cultivée autour des cités : dégagée au plus près, peu boisée alentour, pour des départs comparables.
  const dCite = i => Math.min(...cites.map(k => enCases(i, k)));
  const plaine = i => terrain[i] === 'p' && dCite(i) > 4 + 5 * bruit(colonne(i) / 5, ligne(i) / 5, 2);
  const culture = i => 0.22 * Math.exp(-((dCite(i) / 17) ** 2));
  const libres = continent.filter(plaine), sol = continent.filter(i => !montagne[i]).length;
  const boiser = (genre, nombre, note) => {
    const notes = libres.filter(i => terrain[i] === 'p').map(i => [note(i, colonne(i), ligne(i)), i]).sort((a, b) => b[0] - a[0]);
    for (const [, i] of notes.slice(0, Math.max(0, nombre))) terrain[i] = genre;
  };
  boiser('c', sol * 0.17, (i, c, l) => Math.max(1.35 - dMont[i] / 32 + (bruit(c / 6 + 3, l / 6 + 3, 2) - 0.5) * 0.9,
    bruit(c / 17 + 25, l / 17 + 45, 3) - culture(i)));
  const reste = sol * 0.45 - rivieres.flat().length - libres.filter(i => terrain[i] === 'c').length;
  boiser('f', reste, (i, c, l) => bruit(c / 19 + 50, l / 19 + 12, 4) + 0.16 * Math.min(1, dMer[i] / 160) - culture(i));
  // Ni bosquet d'une case, ni clairière d'une case.
  for (const [de, vers] of [['c', 'p'], ['f', 'p'], ['p', 'f']])
    for (const g of composantes(i => terrain[i] === de).groupes)
      if (g.length < 6 && dMer[g[0]] > 40) for (const i of g) terrain[i] = vers;
  return terrain;
}

function modeler(bruit, terre, montagne, crete, rivieres, dMer) {
  const dCrete = distanceA(i => crete[i]);
  const brut = Float32Array.from(terre, (t, i) => (!t ? 0
    : 1 + 1.6 * Math.min(1, dMer[i] / 260) + 1.4 * (bruit(colonne(i) / 22 + 5, ligne(i) / 22 + 55, 3) - 0.3) + 6 * Math.exp(-dCrete[i] / 42)));
  const altitude = Uint8Array.from(terre, (t, i) => {
    if (!t) return 0;
    if (crete[i] && montagne[i]) return 9;
    let somme = 0;
    for (const v of [-C, 0, C]) for (const h of [-1, 0, 1]) somme += brut[i + v + h] || 1;
    return Math.min(8, Math.max(montagne[i] ? 7 : 1, Math.round(somme / 9)));
  });
  for (const cours of rivieres) cours.reduce((h, i) => (altitude[i] = Math.min(h, altitude[i])), 9);
  return altitude;
}

// ---------- Places et territoires ----------

const PAS = MIN.place / MAILLE + 0.3;

function placer(alea, terrain, cout, cites, cols, sol, dVille, possible) {
  const fixes = [...cites, ...cols], libres = [];
  const total = Math.min(54, Math.max(49, Math.round(sol.length / 440)));
  const semis = melanger(sol.filter(possible), alea);
  for (let r = 24; r > PAS && fixes.length + libres.length < total; r -= 1.5) for (const i of semis) {
    if (fixes.length + libres.length === total) break;
    if (fixes.every(j => enCases(i, j) >= r) && libres.every(j => enCases(i, j) >= r)) libres.push(i);
  }
  // Chaque place libre glisse vers le cœur de son territoire, de préférence en plaine.
  for (let tour = 0; tour < 7; tour++) {
    const { source } = propager([...fixes, ...libres], cout);
    const domaines = libres.map(() => []);
    for (const i of sol) if (source[i] >= fixes.length) domaines[source[i] - fixes.length].push(i);
    domaines.forEach((d, k) => {
      const x = d.reduce((s, i) => s + colonne(i), 0) / d.length, y = d.reduce((s, i) => s + ligne(i), 0) / d.length;
      const autres = [...fixes, ...libres.filter((_, q) => q !== k)];
      let min = Infinity;
      for (const i of d) {
        const e = Math.hypot(colonne(i) - x, ligne(i) - y) + (terrain[i] === 'p' ? 0 : 3);
        if (e < min && possible(i) && autres.every(j => enCases(i, j) >= PAS)) { min = e; libres[k] = i; }
      }
    });
  }
  // Un territoire trop petit disparaît, ou absorbe son voisin libre si sa place est une cité ou un col.
  for (;;) {
    const tailles = [...fixes, ...libres].map(() => 0), { source } = propager([...fixes, ...libres], cout);
    for (const i of sol) tailles[source[i]]++;
    const t = tailles.findIndex(n => n < 165);
    if (t < 0) break;
    const place = [...fixes, ...libres][t];
    libres.sort((a, b) => enCases(a, place) - enCases(b, place)).shift();
  }
  // Forts : les places les mieux adossées à un obstacle, deux par royaume puis les deux meilleures, poussées contre lui.
  const dObstacle = distanceA(i => terrain[i] === 'r' || terrain[i] === 'M');
  const rang = libres.filter(i => enUnites(dVille.dist[i]) > 450).sort((a, b) => dObstacle[a] - dObstacle[b]);
  const forts = cites.flatMap((_, r) => rang.filter(i => dVille.source[i] === r).slice(0, 2));
  forts.push(...rang.filter(i => !forts.includes(i)).slice(0, 2));
  const villes = libres.filter(i => !forts.includes(i));
  forts.forEach((f, k) => {
    const autres = [...fixes, ...villes, ...forts.filter((_, q) => q !== k)];
    for (const i of sol) if (enCases(i, f) <= 6 && possible(i) && dObstacle[i] < dObstacle[forts[k]]
      && autres.every(j => enCases(i, j) >= PAS)) forts[k] = i;
  });
  return { villes, forts };
}

// Niveau d'une place : selon son rang d'éloignement dans son royaume, un col comptant pour plus lointain.
function graduer(points, genres, dVille) {
  const niveaux = points.map(() => 3), eloignement = points.map((i, t) => dVille.dist[i] * (genres[t] === 'col' ? 1.25 : 1));
  for (let r = 0; r < 5; r++) {
    const siens = points.map((_, t) => t).filter(t => t >= 5 && dVille.source[points[t]] === r).sort((a, b) => eloignement[a] - eloignement[b]);
    siens.forEach((t, k) => { niveaux[t] = k < siens.length * 0.45 ? 1 : k < siens.length * 0.8 ? 2 : 3; });
  }
  return niveaux;
}

// Décale un peu les villes quand cela rapproche les chances des cinq royaumes.
function equilibrer(alea, points, genres, dVille, routes, possible) {
  const noter = () => {
    const niveaux = graduer(points, genres, dVille);
    return score(mesurer(routes, points.slice(0, 5), points.map((i, t) => [i, niveaux[t]]).slice(5), []));
  };
  const hasard = () => Math.floor(alea() * 11) - 5;
  let min = noter();
  for (let tour = 0; tour < 3; tour++) genres.forEach((genre, t) => {
    if (genre !== 'ville') return;
    const origine = points[t];
    let choix = origine;
    for (let k = 0; k < 12; k++) {
      const i = origine + hasard() + C * hasard();
      if (!possible(i) || points.some((j, q) => q !== t && enCases(i, j) < PAS)) continue;
      points[t] = i;
      const note = noter();
      if (note < min) { min = note; choix = i; }
    }
    points[t] = choix;
  });
}

function decouper(terrain, cout, points, continent) {
  const zone = propager(points, cout).source;
  // Montagnes : de proche en proche, le territoire voisin majoritaire.
  const majorite = i => {
    const voix = {};
    for (const v of V8) if (zone[i + v] >= 0) voix[zone[i + v]] = (voix[zone[i + v]] || 0) + (V4.includes(v) ? 3 : 1);
    const [choix] = Object.entries(voix).sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    return choix && V4.some(v => zone[i + v] === +choix[0]) ? +choix[0] : -1;
  };
  const combler = () => {
    for (let vides = continent.filter(i => zone[i] < 0); vides.length;) {
      const choix = vides.map(majorite);
      vides.forEach((i, k) => { zone[i] = choix[k]; });
      const suite = vides.filter(i => zone[i] < 0);
      if (suite.length === vides.length) return;
      vides = suite;
    }
  };
  combler();
  // Un territoire est d'un seul tenant : ses miettes passent au voisin.
  points.forEach((p, t) => {
    for (const g of composantes(i => zone[i] === t).groupes) if (!g.includes(p)) for (const i of g) zone[i] = -1;
  });
  combler();
  return zone;
}

const TERRAIN_DE = { ble: 'p', bois: 'f', fer: 'c', or: 'c' };

function attribuerRessources(terrain, zone, points, dVille, routes) {
  const parts = points.map(() => ({ p: 0, f: 0, c: 0, r: 0, M: 0, total: 0 }));
  zone.forEach((z, i) => { if (z >= 0) { parts[z][terrain[i]]++; parts[z].total++; } });
  const moyenne = t => parts.reduce((s, p) => s + p[t] / p.total, 0) / parts.length;
  const moy = { p: moyenne('p'), f: moyenne('f'), c: moyenne('c') };
  const note = (t, g) => parts[t][TERRAIN_DE[g]] / parts[t].total / moy[TERRAIN_DE[g]];
  const meilleure = t => ['ble', 'bois', 'fer'].reduce((a, b) => (note(t, b) > note(t, a) ? b : a));
  const ressources = points.map((_, t) => (t < 5 ? 'ble' : meilleure(t)));
  // Or : un territoire de hauteurs par royaume, loin de sa cité.
  routes.forEach((_, r) => {
    const loin = points.map((_, t) => t).filter(t => t >= 5 && dVille.source[points[t]] === r)
      .sort((a, b) => dVille.dist[points[b]] - dVille.dist[points[a]]);
    const choix = loin.slice(0, Math.ceil(loin.length / 2)).sort((a, b) => note(b, 'or') - note(a, 'or'))[0];
    if (choix !== undefined) ressources[choix] = 'or';
  });
  const voisins = routes.map(dist => cinqProches(points, dist));
  for (let tour = 0; tour < 3; tour++) for (const v of voisins) for (const g of ['bois', 'fer', 'ble']) {
    if (v.some(t => ressources[t] === g)) continue;
    const [t] = v.filter(t => t >= 5 && v.filter(u => ressources[u] === ressources[t]).length > 1).sort((a, b) => note(b, g) - note(a, g));
    if (t !== undefined) ressources[t] = g;
  }
  return ressources;
}
const cinqProches = (points, dist) => points.map((_, t) => t).sort((a, b) => dist[points[a]] - dist[points[b]] || a - b).slice(0, 5);

// ---------- Noms ----------

const ROYAUMES = [
  { nom: "Royaume d'Orlande", court: 'Orlande', couleur: '#3b5b8c' },
  { nom: "Couronne d'Estrave", court: 'Estrave', couleur: '#a33b3a' },
  { nom: "Principauté d'Ivrène", court: 'Ivrène', couleur: '#2f7d6b' },
  { nom: "Grand-duché d'Aubrécie", court: 'Aubrécie', couleur: '#c28a1f' },
  { nom: "Électorat d'Ulmarie", court: 'Ulmarie', couleur: '#7a4a80' },
];
const DEBUTS = ('Brume Aube Corbe Sylve Fauve Grise Orme Tourbe Vire Épine Marbre Cendre Givre Ombre Perle Ronce Saule Verte Loupe '
  + 'Merle Argente Frêne Chante Serre Veille Dorme Gonde Mousse Tuile Lierre Bruyère Écume Flamme Houle Sauge Prune Cuivre Alouette').split(' ');
const FINS = 'val mont rive bourg court garde fontaine roche lande champ croix combe tour pierre bois gué mare clos seuil'.split(' ');
const TITRES = { ble: ['Plaine', 'Pays', 'Val'], bois: ['Forêt', 'Bois'], fer: ['Monts', 'Hauteurs'], or: ['Terres', 'Coteaux'] };
const de = nom => (/^[AEIOUYÉÈÊ]/.test(nom) ? "d'" : 'de ') + nom;

function inventerNoms(alea, nombre) {
  const debuts = melanger(DEBUTS.slice(), alea), noms = ['Brumeval'];
  for (let k = 0; noms.length < nombre; k++) {
    const nom = debuts[k % debuts.length] + FINS[Math.floor(alea() * FINS.length)];
    if (!noms.includes(nom) && nom !== 'Ronceval') noms.push(nom);   // trop proche de Roncevaux
  }
  return noms;
}

// ---------- Assemblage d'un candidat ----------

// Le relief d'un candidat : côtes, montagnes, rivières, terrain et cités ; null s'il ne convient pas.
function dessinerRelief(graine) {
  const alea = mulberry32(graine), bruit = creerBruit(alea);
  const { terre, continent } = formerContinent(bruit);
  if (coteDroite(terre) > 12 || remplissage(continent.sort((a, b) => a - b)) > 0.76) return null;
  const foyers = repartirFoyers(alea, continent);
  const { montagne, crete, cols, nombre } = leverChaines(alea, bruit, terre, foyers);
  if (nombre < 4 || cols.some(k => !terre[k])) return null;
  // Les poches coupées du reste par la montagne deviennent montagne.
  const pays = composantes(i => terre[i] && !montagne[i]).groupes, sol = plusGrand(pays);
  const estContinent = new Uint8Array(N);
  for (const i of continent) estContinent[i] = 1;
  const poches = pays.filter(g => g !== sol && estContinent[g[0]]).flat();
  if (poches.length > 40) return null;
  for (const i of poches) montagne[i] = 1;
  if (defautsMontagnes(i => montagne[i], i => terre[i], cols).length) return null;

  const dMont = distanceA(i => montagne[i]), dMer = distanceA(i => !terre[i]);
  const cites = foyers.map(([x, y]) => sol.filter(i => dMont[i] >= 60 && dMer[i] >= 60)
    .reduce((a, b) => (Math.hypot(colonne(b) - x, ligne(b) - y) < Math.hypot(colonne(a) - x, ligne(a) - y) ? b : a)));
  if (cites.some((a, k) => cites.slice(k + 1).some(b => enCases(a, b) * MAILLE < MIN.cite))) return null;
  const rivieres = tracerRivieres(alea, bruit, terre, montagne, dMont, dMer, [...cites, ...cols]);
  if (rivieres.length < 6) return null;
  const terrain = peindreTerrain(bruit, terre, continent, montagne, rivieres, dMont, dMer, cites);
  const altitude = modeler(bruit, terre, montagne, crete, rivieres, dMer);
  const cout = couts(terrain);
  // Égalité des départs avant tout peuplement : terres à portée de marche et distance au rival.
  const routes = cites.map(c => propager([c], cout).dist);
  const portees = routes.map((dist, r) => {
    const terres = rayon => sol.filter(i => enUnites(dist[i]) < rayon).length;
    return { proche: terres(700), large: terres(1200), rival: Math.min(...cites.filter((_, k) => k !== r).map(k => dist[k])) };
  });
  return { graine, continent, sol, terrain, altitude, cout, cites, cols, routes, dMont, dMer, note: score(portees) };
}

// Les places, territoires, noms, camps et gisements d'un relief ; plusieurs peuplements possibles par relief.
function peupler({ graine, continent, sol, terrain, altitude, cout, cites, cols, routes, dMont, dMer }, essai) {
  const alea = mulberry32(graine * 100 + essai), dVille = propager(cites, cout);
  const possible = i => dVille.dist[i] < LOIN && terrain[i] !== 'r' && dMont[i] >= 15 && dMer[i] >= 22;
  const { villes, forts } = placer(alea, terrain, cout, cites, cols, sol, dVille, possible);
  const points = [...cites, ...villes, ...forts, ...cols];
  const genres = [...cites.map(() => 'cite'), ...villes.map(() => 'ville'), ...forts.map(() => 'fort'), ...cols.map(() => 'col')];
  equilibrer(alea, points, genres, dVille, routes, possible);
  const zone = decouper(terrain, cout, points, continent);
  const ressources = attribuerRessources(terrain, zone, points, dVille, routes), niveaux = graduer(points, genres, dVille);

  const noms = inventerNoms(alea, points.length), rangs = { cite: 0, ville: 0, fort: 0, col: 0 };
  const places = points.map((i, t) => ({
    id: id({ cite: 'c', ville: 'v', fort: 'f', col: 'k' }[genres[t]], rangs[genres[t]]++), genre: genres[t],
    nom: genres[t] === 'fort' ? 'Fort ' + de(noms[t]) : genres[t] === 'col' ? 'Col ' + de(noms[t]) : noms[t],
    ...centre(i), territoire: id('t', t), royaume: t < 5 ? id('r', t).replace('0', '') : null, niveau: niveaux[t],
  }));
  const territoires = places.map((p, t) => {
    const titres = TITRES[ressources[t]];
    const titre = { cite: 'Marche', fort: 'Garde', col: 'Passage' }[p.genre] || titres[Math.floor(alea() * titres.length)];
    return { id: p.territoire, nom: titre + ' ' + de(noms[t]), place: p.id, ressource: ressources[t] };
  });

  // Camps puis gisements : autant par royaume, semés loin les uns des autres.
  const semis = sol.filter(possible);
  const niveauA = i => (enUnites(dVille.dist[i]) < 600 ? 1 : enUnites(dVille.dist[i]) < 850 ? 2 : 3);
  let poses = [];
  const semer = (r, nombre, rayon, test) => {
    for (const i of semis) {
      if (!nombre) return;
      if (dVille.source[i] !== r || !test(i) || poses.some(o => enCases(o.i, i) < rayon)) continue;
      poses.push({ i });
      nombre--;
    }
  };
  const ecarte = i => points.every((p, t) => enCases(i, p) * MAILLE >= (t < 5 ? MIN.campCite : MIN.campPlace) + 1);
  let meilleures = [], min = Infinity;
  for (let k = 0; k < 8; k++) {
    poses = [];
    melanger(semis, alea);
    for (const [niveau, nombre] of [[1, 3], [2, 2], [3, 2]]) for (const r of [0, 1, 2, 3, 4])
      semer(r, nombre, 12, i => niveauA(i) === niveau && ecarte(i));
    const note = poses.length < 30 ? 99 - poses.length : score(mesurer(routes, cites, [], poses.map(o => o.i)));
    if (note < min) { min = note; meilleures = poses; }
  }
  poses = meilleures;
  const camps = poses.map(({ i }, k) => ({ id: id('b', k), ...centre(i), niveau: niveauA(i) }));
  const gisements = [];
  for (const [genre, nombre] of [['or', 2], ['fer', 3], ['bois', 4], ['ble', 5]]) for (const r of [0, 1, 2, 3, 4]) {
    const debut = poses.length;
    semer(r, nombre, 6, i => terrain[i] === TERRAIN_DE[genre] && points.every(p => enCases(i, p) >= 6));
    for (const { i } of poses.slice(debut)) gisements.push({ id: id('g', gisements.length), genre, ...centre(i), niveau: niveauA(i) });
  }

  return {
    largeur: C * MAILLE, hauteur: L * MAILLE, maille: MAILLE, colonnes: C, lignes: L,
    terrain: terrain.join(''), altitude: altitude.join(''),
    zones: Array.from(zone, z => (z < 0 ? '!' : String.fromCharCode(48 + z))).join(''),
    royaumes: ROYAUMES.map((r, k) => ({ id: 'r' + (k + 1), nom: r.nom, court: r.court, article: "l'", couleur: r.couleur, cite: places[k].id })),
    territoires, places, camps, gisements,
  };
}

// Dessine plusieurs reliefs dérivés de la graine, peuple plusieurs fois les plus équilibrés
// et garde le monde le plus équitable parmi ceux qui passent toutes les vérifications.
export function genererMonde(graine) {
  const reliefs = Array.from({ length: RELIEFS }, (_, k) => dessinerRelief(graine * 1000 + k)).filter(Boolean);
  let choix = null, min = Infinity;
  for (const relief of reliefs.sort((a, b) => a.note - b.note).slice(0, RETENUS)) for (let essai = 0; essai < PEUPLEMENTS; essai++) {
    const monde = peupler(relief, essai), note = score(equite(monde));
    if (note < min && !verifierMonde(monde).length) { min = note; choix = monde; }
  }
  if (!choix) throw new Error('Aucun continent valable pour la graine ' + graine);
  return choix;
}

// ---------- Mesures ----------

// Distances de route : unités de carte pondérées par le coût du terrain (une unité de forêt en vaut 1,6).
export function equite(M) {
  const cout = couts(M.terrain), cites = M.places.filter(p => p.genre === 'cite');
  const routes = cites.map(c => propager([caseDe(c)], cout).dist);
  return mesurer(routes, cites.map(caseDe), M.places.filter(p => !p.royaume).map(p => [caseDe(p), p.niveau]), M.camps.map(caseDe));
}

// neutres : [case, niveau] des places neutres ; camps : cases des camps.
function mesurer(routes, cites, neutres, camps) {
  return routes.map((dist, r) => {
    const autour = rayon => neutres.filter(([i]) => enUnites(dist[i]) < rayon);
    const niveaux = liste => liste.reduce((s, p) => s + p[1], 0);
    return {
      royaume: 'r' + (r + 1),
      places700: autour(700).length, niveaux700: niveaux(autour(700)),
      places1200: autour(1200).length, niveaux1200: niveaux(autour(1200)),
      rival: Math.round(enUnites(Math.min(...cites.filter((_, k) => k !== r).map(i => dist[i])))),
      camps1200: camps.filter(i => enUnites(dist[i]) < 1200).length,
    };
  });
}

// Somme des écarts relatifs entre le royaume le mieux et le moins bien loti ; 0 = parfaite égalité.
export function score(mesures) {
  const cles = Object.keys(mesures[0]).filter(c => c !== 'royaume');
  return cles.reduce((s, c) => {
    const v = mesures.map(m => m[c]);
    return s + (Math.max(...v) - Math.min(...v)) / (v.reduce((a, b) => a + b) / v.length || 1);
  }, 0);
}

export function verifierMonde(M) {
  const erreurs = [], exiger = (ok, texte) => { if (!ok) erreurs.push(texte); };
  const { terrain, zones } = M, entre = (v, a, b) => v >= a && v <= b;
  exiger(M.largeur === 4096 && M.hauteur === 2560 && M.maille === MAILLE && M.colonnes === C && M.lignes === L, 'dimensions');
  exiger(terrain.length === N && /^[mpfcMr]+$/.test(terrain), 'terrain illisible');
  exiger(M.altitude.length === N && /^\d+$/.test(M.altitude), 'altitude illisible');
  exiger(zones.length === N, 'zones illisibles');
  if (erreurs.length) return erreurs;

  const objets = [...M.places, ...M.camps, ...M.gisements];
  exiger(objets.every(o => entre(o.x, 0, M.largeur - 1) && entre(o.y, 0, M.hauteur - 1)), 'objet hors de la carte');
  if (erreurs.length) return erreurs;
  const cout = couts(terrain), terre = i => terrain[i] !== 'm', mont = i => terrain[i] === 'M';
  const dMer = distanceA(i => !terre(i)), dMont = distanceA(mont);

  // Continent
  const terres = cases(terre), continent = plusGrand(composantes(terre).groupes);
  exiger(terres.every(i => entre(colonne(i), 6, C - 7) && entre(ligne(i), 6, L - 7)), 'marge de mer inférieure à 6 cases');
  exiger(entre(terres.length / N, 0.55, 0.65), 'terre : ' + (100 * terres.length / N).toFixed(1) + ' %');
  exiger(continent.length > terres.length * 0.95, 'plusieurs continents');
  const droite = coteDroite(Uint8Array.from(terrain, t => t !== 'm'));
  exiger(droite <= 12, 'côte rectiligne sur ' + droite + ' cases');
  exiger(remplissage(continent.sort((a, b) => a - b)) <= 0.76, 'continent trop rectangulaire');
  const sol = terres.filter(i => cout[i]), plaine = sol.filter(i => terrain[i] === 'p').length / sol.length;
  exiger(entre(plaine, 0.5, 0.6), 'plaines : ' + (100 * plaine).toFixed(1) + ' %');
  exiger(cases(i => (M.altitude[i] === '0') === terre(i)).length === 0, 'altitude nulle ailleurs qu’en mer');
  exiger(cases(mont).every(i => M.altitude[i] >= 7) && cases(i => M.altitude[i] === '9').every(mont), 'altitude des montagnes');

  // Chaînes : les morceaux de montagne que relient les cols.
  const cols = M.places.filter(p => p.genre === 'col').map(caseDe);
  erreurs.push(...defautsMontagnes(mont, terre, cols));

  // Rivières
  const rivieres = composantes(i => terrain[i] === 'r').groupes;
  exiger(entre(rivieres.length, 6, 10), rivieres.length + ' rivières');
  for (const g of rivieres) {
    const bouts = g.filter(i => V4.filter(v => terrain[i + v] === 'r').length === 1);
    const bouche = bouts.find(i => dMer[i] === 10), source = bouts.find(i => i !== bouche && dMont[i] <= 50);
    exiger(bouts.length === 2 && source !== undefined && bouche !== undefined && M.altitude[source] >= M.altitude[bouche], 'rivière sans source ou sans embouchure');
  }

  // Places
  const nombre = genre => M.places.filter(p => p.genre === genre).length;
  exiger(nombre('cite') === 5 && entre(nombre('ville'), 20, 32) && entre(nombre('fort'), 10, 14) && nombre('col') >= 4, 'nombre de places par genre');
  const cites = M.places.filter(p => p.genre === 'cite');
  exiger(M.royaumes.length === 5 && M.royaumes.every((r, k) => r.id === 'r' + (k + 1) && r.cite === cites[k].id && cites[k].royaume === r.id), 'royaumes et cités');
  exiger(M.places.every(p => (p.genre === 'cite') === (p.royaume !== null)), 'place neutre attribuée');
  M.places.forEach((p, k) => M.places.slice(k + 1).forEach(q => {
    const min = p.genre === 'cite' && q.genre === 'cite' ? MIN.cite : MIN.place;
    exiger(ecart(p, q) >= min, p.id + ' et ' + q.id + ' à moins de ' + min);
  }));
  for (const c of cites) {
    const i = caseDe(c);
    exiger(c.niveau === 3 && terrain[i] === 'p' && !cases(j => !cout[j] && enCases(i, j) < 3).length, c.id + ' mal située');
  }
  const ids = [...M.royaumes, ...M.territoires, ...objets].map(o => o.id), noms = [...M.royaumes, ...M.territoires, ...M.places].map(o => o.nom);
  exiger(new Set(ids).size === ids.length, 'identifiant en double');
  exiger(new Set(noms).size === noms.length && noms.every(Boolean), 'nom vide ou en double');
  exiger(objets.every(o => entre(o.niveau, 1, 3) && Number.isInteger(o.niveau)), 'niveau hors de 1 à 3');

  // Un seul tenant
  const pays = composantes(i => cout[i]);
  exiger(objets.every(o => pays.num[caseDe(o)] === pays.num[caseDe(cites[0])] && cout[caseDe(o)]), 'objet inaccessible');

  // Territoires
  exiger(entre(M.territoires.length, 45, 60) && M.territoires.length === M.places.length, M.territoires.length + ' territoires');
  const places = M.territoires.map(t => M.places.find(p => p.id === t.place));
  if (places.some((p, t) => !p || p.territoire !== M.territoires[t].id || M.territoires[t].id !== id('t', t))) return [...erreurs, 'territoire et place désaccordés'];
  const points = places.map(caseDe), groupes = M.territoires.map(() => []);
  const estContinent = new Set(continent);
  let egares = 0;
  for (let i = 0; i < N; i++) {
    const t = zones.charCodeAt(i) - 48;
    if ((zones[i] !== '!') !== estContinent.has(i) || (zones[i] !== '!' && !groupes[t])) egares++;
    else if (groupes[t]) groupes[t].push(i);
  }
  exiger(!egares, egares + ' cases au mauvais statut de territoire');
  groupes.forEach((g, t) => {
    exiger(entre(g.length, 150, 900), id('t', t) + ' couvre ' + g.length + ' cases');
    exiger(zones.charCodeAt(points[t]) === 48 + t, id('t', t) + ' ne contient pas sa place');
    exiger(composantes(i => zones.charCodeAt(i) === 48 + t).groupes.length === 1, id('t', t) + ' en plusieurs morceaux');
  });
  const proche = propager(points, cout).source;
  const ecartes = continent.filter(i => cout[i] && proche[i] !== zones.charCodeAt(i) - 48).length;
  exiger(ecartes < sol.length * 0.01, ecartes + ' cases loin de leur place');

  // Ressources, niveaux, voisins
  exiger(M.territoires.every(t => TERRAIN_DE[t.ressource]), 'ressource inconnue');
  const compte = r => M.territoires.filter(t => t.ressource === r).length;
  exiger(entre(compte('or'), 1, 8) && ['ble', 'bois', 'fer'].every(r => compte(r) > compte('or')), 'répartition des ressources');
  const bassins = propager(cites.map(caseDe), cout), contacts = cites.map(() => new Map());
  for (const i of sol) for (const v of V4) {
    const a = bassins.source[i], b = bassins.source[i + v];
    if (a >= 0 && b >= 0 && a !== b) contacts[a].set(b, (contacts[a].get(b) || 0) + 1);
  }
  cites.forEach((c, r) => {
    const { dist } = propager([caseDe(c)], cout);
    const offre = cinqProches(points, dist).map(t => M.territoires[t].ressource);
    exiger(['ble', 'bois', 'fer'].every(g => offre.includes(g)), c.id + ' manque de ressources proches : ' + offre);
    const neutres = M.places.filter(p => !p.royaume).sort((a, b) => dist[caseDe(a)] - dist[caseDe(b)]);
    exiger(neutres[0].niveau === 1, c.id + ' sans place facile à côté');
    exiger([...contacts[r].values()].filter(n => n >= 3).length >= 2, c.id + ' enclavée ou à un seul voisin');
  });

  // Camps et gisements
  exiger(entre(M.camps.length, 30, 40), M.camps.length + ' camps');
  for (const b of M.camps) exiger(M.places.every(p => ecart(b, p) >= (p.genre === 'cite' ? MIN.campCite : MIN.campPlace)), b.id + ' trop près d’une place');
  const loin = M.camps.map(b => [b.niveau, bassins.dist[caseDe(b)]]);
  exiger([1, 2, 3].every(n => loin.some(l => l[0] === n)) && loin.every(a => loin.every(b => a[0] <= b[0] || a[1] > b[1])), 'niveaux des camps');
  exiger(entre(M.gisements.length, 60, 80), M.gisements.length + ' gisements');
  for (const g of M.gisements) {
    exiger(terrain[caseDe(g)] === TERRAIN_DE[g.genre], g.id + ' sur le mauvais terrain');
    exiger(objets.every(o => o === g || ecart(o, g) >= MIN.gisement), g.id + ' trop près d’un objet');
  }
  return erreurs;
}

// ---------- Exécution ----------

import { realpathSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const graine = Number(process.argv[2] ?? 1);
  const monde = genererMonde(graine), erreurs = verifierMonde(monde), mesures = equite(monde);
  const lignes = Object.entries(monde).map(([cle, v]) => '  ' + cle + ': ' + (Array.isArray(v)
    ? '[\n' + v.map(o => '    ' + JSON.stringify(o)).join(',\n') + ',\n  ]' : JSON.stringify(v)) + ',\n').join('');
  writeFileSync(fileURLToPath(new URL('../src/moteur/occident.js', import.meta.url)),
    '// Généré par outils/generer-monde.mjs, graine ' + graine + '. Ne pas modifier à la main.\nexport const OCCIDENT = {\n' + lignes + '};\n');
  const part = t => [...monde.terrain].filter(c => c === t).length;
  console.log('Graine ' + graine + ' : ' + monde.places.length + ' places, ' + monde.camps.length + ' camps, ' + monde.gisements.length + ' gisements');
  console.log('Cases : ' + Object.keys(TERRAINS).map(t => TERRAINS[t].nom + ' ' + part(t)).join(', '));
  console.table(mesures);
  console.log('Score d’équité (0 = parfait) : ' + score(mesures).toFixed(2));
  for (const e of erreurs) console.error('ERREUR : ' + e);
  if (erreurs.length) process.exitCode = 1;
}
