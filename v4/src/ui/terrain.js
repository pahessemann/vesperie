// Décor de la carte, peint une fois : encre et aquarelle sur papier ivoire.
// Tout l'aléa vient de hachages et de générateurs à graine fixe : la carte est identique à chaque chargement.
import { MONDE } from '../moteur/monde.js';

const C = MONDE.colonnes, L = MONDE.lignes, M = MONDE.maille, T = MONDE.terrain;
const SEUIL = 0.47;   // niveau du champ « terre » où passe la côte ; sous 0,5 pour garder les isthmes larges d'une case
const ENCRE = '59,47,36';

function toile(l, h) { const cv = document.createElement('canvas'); cv.width = l; cv.height = h; return cv; }
function alea(graine) {
  let s = graine >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function hache(x, y, k) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(k, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const lisse = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
// Bruit de valeur lissé, de 0 à 1, k choisit la couche.
function bruit(x, y, k) {
  const i = Math.floor(x), j = Math.floor(y), a = lisse(x - i), b = lisse(y - j);
  const p = hache(i, j, k), q = hache(i + 1, j, k), r = hache(i, j + 1, k), s = hache(i + 1, j + 1, k);
  return p + (q - p) * a + (r - p + (p - q - r + s) * a) * b;
}
const nature = (c, l) => c < 0 || l < 0 || c >= C || l >= L ? 'm' : T[l * C + c];
function grille(f) { const g = new Float32Array(C * L); for (let l = 0, i = 0; l < L; l++) for (let c = 0; c < C; c++) g[i++] = f(c, l); return g; }
function flou(g, passes) {
  const t = new Float32Array(g.length);
  for (; passes > 0; passes--) {
    for (let l = 0, i = 0; l < L; l++) for (let c = 0; c < C; c++, i++) t[i] = (g[c ? i - 1 : i] + 2 * g[i] + g[c < C - 1 ? i + 1 : i]) / 4;
    for (let l = 0, i = 0; l < L; l++) for (let c = 0; c < C; c++, i++) g[i] = (t[l ? i - C : i] + 2 * t[i] + t[l < L - 1 ? i + C : i]) / 4;
  }
  return g;
}
// Lecture bilinéaire d'une grille l × h.
function lire(g, l, h, u, v) {
  u = u < 0 ? 0 : u > l - 1 ? l - 1 : u; v = v < 0 ? 0 : v > h - 1 ? h - 1 : v;
  const i = u | 0, j = v | 0, i1 = i + 1 < l ? i + 1 : i, j1 = j + 1 < h ? j + 1 : j, a = u - i, b = v - j;
  const p = g[j * l + i], q = g[j * l + i1], r = g[j1 * l + i], s = g[j1 * l + i1];
  return p + (q - p) * a + (r - p + (p - q - r + s) * a) * b;
}
function chemin(ctx, p, ferme) { ctx.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); if (ferme) ctx.closePath(); }
function chaikin(p, ferme) {
  const n = p.length, q = ferme ? [] : [p[0], p[1]];
  for (let i = 0; i < (ferme ? n : n - 2); i += 2) {
    const x0 = p[i], y0 = p[i + 1], x1 = p[(i + 2) % n], y1 = p[(i + 3) % n];
    q.push(0.75 * x0 + 0.25 * x1, 0.75 * y0 + 0.25 * y1, 0.25 * x0 + 0.75 * x1, 0.25 * y0 + 0.75 * y1);
  }
  if (!ferme) q.push(p[n - 2], p[n - 1]);
  return q;
}
function rvb(hex, k = 1) { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(v * k)).join(','); }

// Champs flous du terrain, lavis de la mer et du sol à demi-résolution, trait de côte. Calculé une fois.
let base = null;
function preparer() {
  if (base) return base;
  const masque = (cars, passes) => flou(grille((c, l) => cars.includes(T[l * C + c]) ? 1 : 0), passes);
  const terre = masque('pfcMr', 1), foret = masque('f', 2), colline = masque('c', 2), mont = masque('M', 2);
  const cote = masque('pfcMr', 16);   // proximité de la terre, pour éclaircir la mer vers le rivage
  const alt = grille((c, l) => +MONDE.altitude[l * C + c]);
  const neige = flou(grille((c, l) => T[l * C + c] === 'M' && alt[l * C + c] >= 9 ? 1 : 0), 2);
  const haut = flou(alt.slice(), 1), h = (c, l) => haut[Math.min(L - 1, Math.max(0, l)) * C + Math.min(C - 1, Math.max(0, c))];
  const ombre = grille((c, l) => h(c - 1, l - 1) - h(c + 1, l + 1));   // lumière du nord-ouest
  const taches = grille((c, l) => 0.6 * bruit(c / 13, l / 13, 3) + 0.4 * bruit(c / 4.7, l / 4.7, 4));
  const ocre = grille((c, l) => bruit(c / 8, l / 8, 5)), mouch = grille((c, l) => bruit(c / 1.6, l / 1.6, 6));
  // Déplacement des contours (en cases), deux échantillons par case : c'est lui qui efface la grille.
  const GW = 2 * C + 1, GH = 2 * L + 1, wx = new Float32Array(GW * GH), wy = new Float32Array(GW * GH);
  for (let j = 0, k = 0; j < GH; j++) for (let i = 0; i < GW; i++, k++) {
    const u = i / 2, v = j / 2;
    wx[k] = 1.1 * (bruit(u / 4.5, v / 4.5, 1) - 0.5) + 0.4 * (bruit(u / 1.3, v / 1.3, 2) - 0.5);
    wy[k] = 1.1 * (bruit(u / 4.5, v / 4.5, 7) - 0.5) + 0.4 * (bruit(u / 1.3, v / 1.3, 8) - 0.5);
  }
  const dx = (x, y) => lire(wx, GW, GH, 2 * x / M, 2 * y / M), dy = (x, y) => lire(wy, GW, GH, 2 * x / M, 2 * y / M);
  const champ = (g, x, y) => lire(g, C, L, x / M - 0.5 + dx(x, y), y / M - 0.5 + dy(x, y));   // valeur peinte au point (x, y)
  const caseEn = (x, y) => nature(Math.floor(x / M + dx(x, y)), Math.floor(y / M + dy(x, y)));   // nature peinte au point (x, y)
  const dep = (x, y) => [x - M * dx(x, y), y - M * dy(x, y)];   // où se peint ce qui est en (x, y) dans le monde

  const lw = MONDE.largeur >> 1, lh = MONDE.hauteur >> 1, niveau = new Float32Array(lw * lh);
  const cMer = toile(lw, lh), cSol = toile(lw, lh), xm = cMer.getContext('2d'), xs = cSol.getContext('2d');
  const im = xm.createImageData(lw, lh), is = xs.createImageData(lw, lh), dm = im.data, ds = is.data;
  for (let j = 0, k = 0; j < lh; j++) for (let i = 0; i < lw; i++, k++) {
    const x = 2 * i + 1, y = 2 * j + 1;
    let u = x / M - 0.5 + dx(x, y), v = y / M - 0.5 + dy(x, y);
    u = u < 0 ? 0 : u > C - 1.001 ? C - 1.001 : u; v = v < 0 ? 0 : v > L - 1.001 ? L - 1.001 : v;
    const c0 = u | 0, l0 = v | 0, a = u - c0, b = v - l0, i00 = l0 * C + c0, i10 = i00 + 1, i01 = i00 + C, i11 = i01 + 1;
    const w00 = (1 - a) * (1 - b), w10 = a * (1 - b), w01 = (1 - a) * b, w11 = a * b;
    const val = g => g[i00] * w00 + g[i10] * w10 + g[i01] * w01 + g[i11] * w11;
    const te = niveau[k] = val(terre), o = 4 * k, ta = val(taches);
    if (te < SEUIL + 0.05) {   // mer : bleu-gris profond au large, plus clair vers le rivage
      const q = lisse(val(cote) * 2), f = 0.93 + 0.14 * ta;
      dm[o] = (80 + 66 * q) * f; dm[o + 1] = (106 + 72 * q) * f; dm[o + 2] = (122 + 60 * q) * f; dm[o + 3] = 255;
    }
    if (te > SEUIL - 0.05) {   // sol : ivoire-vert en larges taches, puis forêts, collines, montagnes, plage
      const t = lisse(ta * 1.7 - 0.35), oc = lisse((val(ocre) - 0.55) * 3.5) * 0.7;
      // le lavis des montagnes démarre bas : une chaîne large d'une case doit garder son sol gris-brun
      const fo = lisse((val(foret) - 0.3) / 0.4), co = lisse((val(colline) - 0.3) / 0.4) * 0.6, mo = lisse((val(mont) - 0.15) / 0.35), ne = lisse(val(neige) * 1.5) * 0.8;
      const pl = (1 - lisse((te - SEUIL) / 0.13)) * 0.85 * (1 - mo);
      let r = 230 - 33 * t, g = 223 - 16 * t, bl = 190 - 32 * t;
      r += (224 - r) * oc; g += (207 - g) * oc; bl += (156 - bl) * oc;
      const kf = fo * 0.85, cerne = 1 - 0.4 * fo * (1 - fo);   // le pigment s'accumule au bord du lavis de forêt
      r = (r + (139 - r) * kf) * cerne; g = (g + (158 - g) * kf) * cerne; bl = (bl + (110 - bl) * kf) * cerne;
      r += (216 - r) * co; g += (196 - g) * co; bl += (144 - bl) * co;
      r += (168 - r) * mo * 0.9; g += (154 - g) * mo * 0.9; bl += (138 - bl) * mo * 0.9;
      r += (238 - r) * ne; g += (235 - g) * ne; bl += (228 - bl) * ne;
      r += (240 - r) * pl; g += (230 - g) * pl; bl += (200 - bl) * pl;
      const lum = val(ombre) * 0.035, f = (1 + (lum < -0.1 ? -0.1 : lum > 0.09 ? 0.09 : lum)) * (0.97 + 0.06 * val(mouch));
      ds[o] = r * f; ds[o + 1] = g * f; ds[o + 2] = bl * f; ds[o + 3] = 255 * lisse((te - SEUIL + 0.03) / 0.06);
    }
  }
  xm.putImageData(im, 0, 0); xs.putImageData(is, 0, 0);

  // Trait de côte : contour du champ « terre » par carrés mobiles (un nœud tous les deux pixels du lavis), bordé de mer
  // pour que toutes les boucles se ferment. Les segments vont d'un bord de carré à l'autre, la terre toujours du même côté.
  const nw = (lw >> 1) + 2, nh = (lh >> 1) + 2;
  const noeud = (a, b) => a < 1 || b < 1 || a > nw - 2 || b > nh - 2 ? 0 : niveau[(2 * b - 2) * lw + 2 * a - 2];
  const SEG = ['', '32', '21', '31', '10', '', '20', '30', '03', '02', '', '01', '13', '12', '23', ''];   // bords : 0 haut, 1 droite, 2 bas, 3 gauche
  const suiv = new Int32Array(2 * nw * nh).fill(-1);
  for (let b = 0; b < nh - 1; b++) for (let a = 0; a < nw - 1; a++) {
    const tl = noeud(a, b), tr = noeud(a + 1, b), br = noeud(a + 1, b + 1), bl = noeud(a, b + 1);
    const cas = (tl >= SEUIL ? 8 : 0) + (tr >= SEUIL ? 4 : 0) + (br >= SEUIL ? 2 : 0) + (bl >= SEUIL ? 1 : 0);
    if (cas === 0 || cas === 15) continue;
    const milieu = (tl + tr + br + bl) / 4 >= SEUIL, bords = [2 * (b * nw + a), 2 * (b * nw + a + 1) + 1, 2 * ((b + 1) * nw + a), 2 * (b * nw + a) + 1];
    const segs = cas === 5 ? (milieu ? '3012' : '3210') : cas === 10 ? (milieu ? '0123' : '0321') : SEG[cas];
    for (let s = 0; s < segs.length; s += 2) suiv[bords[+segs[s]]] = bords[+segs[s + 1]];
  }
  const cotes = [];
  for (let e0 = 0; e0 < suiv.length; e0++) {
    if (suiv[e0] < 0) continue;
    let p = [];
    for (let e = e0; e >= 0 && suiv[e] >= 0;) {
      const k = e >> 1, a = k % nw, b = (k / nw) | 0, v0 = noeud(a, b), v1 = e & 1 ? noeud(a, b + 1) : noeud(a + 1, b), t = (SEUIL - v0) / (v1 - v0);
      p.push(4 * (a + (e & 1 ? 0 : t)) - 3, 4 * (b + (e & 1 ? t : 0)) - 3);
      const s = suiv[e]; suiv[e] = -1; e = s;
    }
    if (p.length >= 20) cotes.push(chaikin(p, true));   // un îlot de quelques pixels n'a ni trait ni vagues
  }
  return base = { cMer, cSol, cotes, champ, caseEn, dep, terre, foret, colline, mont, cote, alt };
}

// Liserés de vagues : chaque liseré est le bord extérieur d'un trait large suivant la côte, dont on efface l'intérieur.
function vagues(ctx, b) {
  const cv = toile(b.cMer.width, b.cMer.height), c = cv.getContext('2d');
  c.scale(cv.width / MONDE.largeur, cv.height / MONDE.hauteur); c.lineJoin = 'round';
  c.beginPath(); for (const p of b.cotes) chemin(c, p, true);
  for (const [d, a, tirets] of [[27, 0.2, [70, 16]], [19, 0.34, [110, 12]], [12, 0.5, []], [5.5, 0.7, []]]) {   // du large vers le rivage
    c.globalCompositeOperation = 'source-over'; c.setLineDash(tirets); c.strokeStyle = 'rgba(238,242,230,' + a + ')'; c.lineWidth = 2 * d + 2.2; c.stroke();
    c.globalCompositeOperation = 'destination-out'; c.setLineDash([]); c.strokeStyle = '#000000'; c.lineWidth = 2 * d - 2.2; c.stroke();
  }
  ctx.drawImage(cv, 0, 0, MONDE.largeur, MONDE.hauteur);
}

// Trait de côte à l'encre : un filet régulier, puis des reprises plus ou moins appuyées.
function traitDeCote(ctx, b) {
  const r = alea(7);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath(); for (const p of b.cotes) chemin(ctx, p, true);
  ctx.strokeStyle = 'rgba(' + ENCRE + ',0.78)'; ctx.lineWidth = 1.1; ctx.stroke();
  ctx.strokeStyle = 'rgba(' + ENCRE + ',0.5)';
  for (const p of b.cotes) for (let i = 0; i < p.length - 2;) {
    const n = 2 * (3 + ((r() * 9) | 0)), appuie = r() < 0.55, epais = 0.8 + r() * 1.5;
    if (appuie) { ctx.lineWidth = epais; ctx.beginPath(); ctx.moveTo(p[i], p[i + 1]); for (let k = 2; k <= n && i + k < p.length; k += 2) ctx.lineTo(p[i + k], p[i + k + 1]); ctx.stroke(); }
    i += n;
  }
}

// Rivières : les centres des cases « r » voisines sont reliés par des courbes ; le ruban s'élargit vers l'embouchure.
function rivieres(ctx, b) {
  const cases = []; for (let i = 0; i < T.length; i++) if (T[i] === 'r') cases.push(i);
  if (!cases.length) return;
  const VOIS = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];
  const liens = new Map(), dist = new Map(), mer = new Map(), pos = new Map();
  let file = [];
  for (const i of cases) {
    const c = i % C, l = (i / C) | 0, v = [];
    // une diagonale ne compte que là où aucun détour orthogonal ne relie déjà les deux cases
    for (const [dc, dl] of VOIS) if (nature(c + dc, l + dl) === 'r' && (!dc || !dl || (nature(c + dc, l) !== 'r' && nature(c, l + dl) !== 'r'))) v.push(i + dl * C + dc);
    liens.set(i, v); pos.set(i, [(c + 0.5) * M, (l + 0.5) * M]);
    const m = VOIS.find(([dc, dl]) => c + dc >= 0 && l + dl >= 0 && c + dc < C && l + dl < L && nature(c + dc, l + dl) === 'm');
    if (m) { dist.set(i, 0); file.push(i); mer.set(i, b.dep((c + m[0] + 0.5) * M, (l + m[1] + 0.5) * M)); }
  }
  // distance à l'embouchure ; une rivière sans embouchure part de sa case la plus basse
  const parcourir = () => { for (let n = 0; n < file.length; n++) for (const j of liens.get(file[n])) if (!dist.has(j)) { dist.set(j, dist.get(file[n]) + 1); file.push(j); } };
  parcourir();
  for (const i of cases.slice().sort((p, q) => MONDE.altitude.charCodeAt(p) - MONDE.altitude.charCodeAt(q) || p - q)) if (!dist.has(i)) { dist.set(i, 0); file = [i]; parcourir(); }
  // deux passes de détente : un escalier de cases devient une ligne droite, un coude s'arrondit
  for (let passe = 0; passe < 2; passe++) {
    const avant = new Map(pos);
    for (const i of cases) {
      const v = liens.get(i); if (v.length !== 2) continue;
      const p = avant.get(i), q = avant.get(v[0]), s = avant.get(v[1]);
      pos.set(i, [p[0] / 2 + (q[0] + s[0]) / 4, p[1] / 2 + (q[1] + s[1]) / 4]);
    }
  }
  // méandres : un déplacement lent de quelques pixels, en plus de celui du terrain
  for (const i of cases) { const p = pos.get(i), q = b.dep(p[0], p[1]); pos.set(i, [q[0] + (bruit(p[0] / 40, p[1] / 40, 42) - 0.5) * 14 + (hache(i, 1, 41) - 0.5) * 3, q[1] + (bruit(p[0] / 40, p[1] / 40, 43) - 0.5) * 14 + (hache(i, 2, 41) - 0.5) * 3]); }
  // Un tronçon par case, d'un milieu de lien à l'autre, rangé par classe de largeur.
  const classes = Array.from({ length: 10 }, () => []);
  for (const i of cases) {
    const p = pos.get(i), v = liens.get(i).map(j => pos.get(j)), cl = classes[Math.min(9, (dist.get(i) / 4) | 0)];
    if (mer.has(i)) v.push(mer.get(i));
    const mi = q => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    if (v.length === 2) cl.push([...mi(v[0]), ...p, ...mi(v[1])]);
    else for (const q of v) { const m = mi(q); cl.push([p[0], p[1], (p[0] + m[0]) / 2, (p[1] + m[1]) / 2, m[0], m[1]]); }
  }
  ctx.save();
  ctx.beginPath(); for (const p of b.cotes) chemin(ctx, p, true); ctx.clip('evenodd');   // la rivière s'arrête au trait de côte
  ctx.lineCap = 'round';
  const passe = (style, plus, fois) => classes.forEach((cl, k) => {
    if (!cl.length) return;
    ctx.beginPath(); for (const q of cl) { ctx.moveTo(q[0], q[1]); ctx.quadraticCurveTo(q[2], q[3], q[4], q[5]); }
    ctx.strokeStyle = style; ctx.lineWidth = (2 + 4.6 * Math.exp(-k / 4.5)) * fois + plus; ctx.stroke();
  });
  passe('#5f4e3d', 1.8, 1); passe('#7fa3b3', 0, 1); passe('rgba(214,232,232,0.4)', 0, 0.35);
  ctx.restore();
}

// Plaines : touffes d'herbe éparses et parcelles de champs, surtout autour des cités et des villes.
function plaines(ctx, b) {
  const r = alea(53), TONS = ['196,178,110', '170,176,116', '186,160,112', '206,190,130'];
  const parcelle = (x, y) => {
    if (b.caseEn(x, y) !== 'p' || b.champ(b.foret, x, y) > 0.2 || b.champ(b.terre, x, y) < 0.9) return;
    ctx.save(); ctx.translate(x, y); ctx.rotate((r() - 0.5) * 1.4);
    const n = 2 + ((r() * 2) | 0); let x0 = -n * 5;
    for (let k = 0; k < n; k++) {
      const w = 8 + r() * 5, h = 10 + r() * 6, pas = 2 + r() * 0.8, enLong = r() < 0.5;
      ctx.fillStyle = 'rgba(' + TONS[(r() * TONS.length) | 0] + ',0.34)'; ctx.fillRect(x0, -h / 2, w, h);
      ctx.beginPath();
      if (enLong) for (let s = pas; s < w; s += pas) { ctx.moveTo(x0 + s, -h / 2); ctx.lineTo(x0 + s, h / 2); }
      else for (let s = pas; s < h; s += pas) { ctx.moveTo(x0, -h / 2 + s); ctx.lineTo(x0 + w, -h / 2 + s); }
      ctx.strokeStyle = 'rgba(' + ENCRE + ',0.14)'; ctx.lineWidth = 0.5; ctx.stroke();
      ctx.strokeStyle = 'rgba(' + ENCRE + ',0.24)'; ctx.strokeRect(x0, -h / 2, w, h);
      x0 += w + 0.8;
    }
    ctx.restore();
  };
  for (const pl of MONDE.places) if (pl.genre === 'cite' || pl.genre === 'ville') for (let n = pl.genre === 'cite' ? 10 : 6; n > 0; n--) {
    const an = r() * 6.283, d = 36 + r() * 46;
    parcelle(pl.x + Math.cos(an) * d, pl.y + Math.sin(an) * d * 0.8);
  }
  ctx.beginPath();
  for (let l = 0; l < L; l++) for (let c = 0; c < C; c++) {
    if (T[l * C + c] !== 'p') continue;
    const h = hache(c, l, 11);
    if (h < 0.007) parcelle((c + 0.5) * M, (l + 0.5) * M);
    else if (h > 0.87) {
      const [x, y] = b.dep((c + hache(c, l, 12)) * M, (l + hache(c, l, 13)) * M);
      ctx.moveTo(x - 2, y); ctx.lineTo(x - 3.2, y - 3); ctx.moveTo(x, y); ctx.lineTo(x + 0.2, y - 4.2); ctx.moveTo(x + 2, y); ctx.lineTo(x + 3.4, y - 3.2);
    }
  }
  ctx.strokeStyle = 'rgba(88,104,66,0.5)'; ctx.lineWidth = 0.8; ctx.lineCap = 'round'; ctx.stroke();
}

// Planche d'arbres dessinés une fois à l'échelle 2 (pied de l'arbre en (9, 17) unités), puis semés par drawImage.
function planche() {
  const r = alea(31), feuillus = [], coniferes = [];
  const VERTS = [[108, 130, 88], [124, 136, 86], [98, 124, 92], [132, 140, 94], [84, 108, 86], [92, 112, 84], [76, 102, 88]];
  const ton = (v, k) => 'rgb(' + v.map(x => Math.min(255, Math.round(x * k))).join(',') + ')';
  for (let n = 0; n < 14; n++) {
    const cv = toile(36, 40), c = cv.getContext('2d'), conifere = n >= 8, v = VERTS[conifere ? 4 + n % 3 : n % 4];
    c.scale(2, 2); c.translate(9, 17); c.lineJoin = 'round';
    c.fillStyle = 'rgba(46,44,30,0.26)'; c.beginPath(); c.ellipse(2.3, 0.2, conifere ? 4.2 : 5, 1.6, 0, 0, 7); c.fill();   // ombre portée vers le sud-est
    c.fillStyle = '#5b4631';
    if (conifere) {
      const H = 11 + r() * 3, W = 3.6 + r() * 1.1, pts = [0, -2 - H];
      c.fillRect(-0.5, -2.4, 1, 2.6);
      for (let k = 1; k <= 3; k++) { const y = -2 - H * (1 - k / 3), w = W * k / 3 + 0.5; pts.push(w, y); if (k < 3) pts.push(w - 1.2, y - 0.3); }
      for (let i = pts.length - 2; i > 0; i -= 2) pts.push(-pts[i], pts[i + 1]);
      c.fillStyle = ton(v, 0.8); c.beginPath(); chemin(c, pts, true); c.fill();
      c.save(); c.clip(); c.fillStyle = ton(v, 1.22); c.fillRect(-9, -17, 9.2, 17); c.restore();   // versant éclairé, au nord-ouest
      c.strokeStyle = 'rgba(' + ENCRE + ',0.55)'; c.lineWidth = 0.55; c.beginPath(); chemin(c, pts, true); c.stroke();
    } else {
      const R = 4.1 + r() * 1.2, cy = -3.6 - R * 0.8;
      c.fillRect(-0.6, -4, 1.2, 4.2);
      const houppier = (x, y, rayon) => { c.beginPath(); c.arc(x, y, rayon, 0, 7); for (let k = 0; k < 4; k++) { const a = k * 1.57 + r() * 1.2; c.moveTo(x + Math.cos(a) * rayon * 0.62 + rayon * 0.5, y + Math.sin(a) * rayon * 0.62); c.arc(x + Math.cos(a) * rayon * 0.62, y + Math.sin(a) * rayon * 0.62, rayon * 0.5, 0, 7); } };
      c.fillStyle = ton(v, 0.72); houppier(0.5, cy + 0.5, R); c.fill();
      c.strokeStyle = 'rgba(' + ENCRE + ',0.5)'; c.lineWidth = 0.6; c.stroke();
      c.fillStyle = ton(v, 0.72); c.fill();
      c.fillStyle = ton(v, 1); houppier(-0.3, cy - 0.3, R * 0.8); c.fill();
      c.fillStyle = ton(v, 1.24); houppier(-R * 0.3, cy - R * 0.34, R * 0.42); c.fill();
    }
    (conifere ? coniferes : feuillus).push(cv);
  }
  return { feuillus, coniferes };
}

// Pic à la manière des cartes anciennes : versant clair au nord-ouest, versant ombré et hachuré, arête, neige en altitude.
function pic(ctx, x, y, w, h, neige, r) {
  const j = k => (r() - 0.5) * w * k, entre = (p, q, t, ex, ey) => [p[0] + (q[0] - p[0]) * t + ex, p[1] + (q[1] - p[1]) * t + ey];
  const G = [x - w / 2, y + r() * 2], D = [x + w / 2, y + r() * 2], A = [x + (r() - 0.6) * w * 0.22, y - h], B = [x + w * (0.05 + r() * 0.1), y + 1];
  const g1 = entre(G, A, 0.38, j(0.1), j(0.06)), g2 = entre(G, A, 0.72, j(0.08), j(0.05)), d1 = entre(A, D, 0.3, j(0.08), j(0.05)), d2 = entre(A, D, 0.66, j(0.1), j(0.06));
  const a1 = entre(A, B, 0.28, w * 0.06, 0), a2 = entre(A, B, 0.55, -w * 0.04, 0), a3 = entre(A, B, 0.8, w * 0.05, 0);
  const trace = pts => { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); };
  // le pied reste ouvert : les couleurs s'effacent vers la base pour se fondre dans le lavis
  let d = ctx.createLinearGradient(0, A[1], 0, y + 2);
  d.addColorStop(0, 'rgba(240,232,212,1)'); d.addColorStop(0.6, 'rgba(228,216,192,1)'); d.addColorStop(1, 'rgba(222,208,184,0)');
  trace([G, g1, g2, A, d1, d2, D]); ctx.fillStyle = d; ctx.fill();
  d = ctx.createLinearGradient(0, A[1], 0, y + 2);
  d.addColorStop(0, 'rgba(118,104,94,0.92)'); d.addColorStop(0.65, 'rgba(134,118,104,0.8)'); d.addColorStop(1, 'rgba(146,130,112,0)');
  trace([A, a1, a2, a3, B, D, d2, d1]); ctx.fillStyle = d; ctx.fill();
  if (neige) {
    const N = entre(g2, A, 0.1, 0, 0), E = entre(A, d1, 0.9, 0, 0), bas = [a1[0], a1[1] + h * 0.07];
    trace([N, A, E, entre(E, bas, 0.5, 0, -h * 0.08), bas, entre(bas, N, 0.5, 0, -h * 0.07)]); ctx.fillStyle = 'rgba(252,250,244,0.96)'; ctx.fill();
    trace([A, E, entre(E, bas, 0.5, 0, -h * 0.08), bas, a1]); ctx.fillStyle = 'rgba(176,188,204,0.55)'; ctx.fill();
  }
  ctx.beginPath();
  for (let n = 3 + ((w / 7) | 0), k = 0; k < n; k++) {
    const t = 0.14 + 0.72 * k / (n - 1), s = entre(A, B, t, 0.8, 0.3), e = entre(A, D, Math.min(1, t + 0.12), 0, 0);
    ctx.moveTo(s[0], s[1]); ctx.lineTo(s[0] + (e[0] - s[0]) * 0.62, s[1] + (e[1] - s[1]) * 0.62);
  }
  ctx.strokeStyle = 'rgba(' + ENCRE + ',0.5)'; ctx.lineWidth = 0.6; ctx.stroke();
  trace([A, a1, a2, a3, B]); ctx.strokeStyle = 'rgba(' + ENCRE + ',0.62)'; ctx.lineWidth = 0.8; ctx.stroke();
  trace([G, g1, g2, A, d1, d2, D]); ctx.strokeStyle = 'rgba(' + ENCRE + ',0.88)'; ctx.lineWidth = 1.15; ctx.stroke();
}

// Butte : un arc à l'encre, le flanc sud-est ombré de hachures.
function butte(ctx, x, y, w, r) {
  const h = w * (0.42 + r() * 0.14), x0 = x - w / 2, x3 = x + w / 2, x1 = x - w * (0.26 + r() * 0.1), y1 = y - h * 1.3, x2 = x + w * (0.16 + r() * 0.12), y2 = y - h * 1.36;
  const B = t => { const u = 1 - t; return [u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, (u * u * u + t * t * t) * y + 3 * u * u * t * y1 + 3 * u * t * t * y2]; };
  const d = ctx.createLinearGradient(0, y - h, 0, y);
  d.addColorStop(0, 'rgba(234,217,170,0.8)'); d.addColorStop(1, 'rgba(226,208,160,0)');
  ctx.beginPath(); ctx.moveTo(x0, y); ctx.bezierCurveTo(x1, y1, x2, y2, x3, y); ctx.fillStyle = d; ctx.fill();
  ctx.beginPath(); for (let t = 0.52; t < 1.01; t += 0.08) { const p = B(Math.min(1, t)); ctx.lineTo(p[0], p[1]); } ctx.lineTo(x + w * 0.1, y); ctx.closePath();
  ctx.fillStyle = 'rgba(124,98,60,0.2)'; ctx.fill();
  ctx.beginPath();
  for (const t of [0.6, 0.69, 0.78, 0.87]) { const p = B(t), l = (y - p[1]) * 0.75; ctx.moveTo(p[0] - 0.4, p[1] + 0.8); ctx.lineTo(p[0] - 0.4 - 0.35 * l, p[1] + l); }
  ctx.strokeStyle = 'rgba(' + ENCRE + ',0.45)'; ctx.lineWidth = 0.6; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x0, y); ctx.bezierCurveTo(x1, y1, x2, y2, x3, y);
  ctx.strokeStyle = 'rgba(' + ENCRE + ',0.72)'; ctx.lineWidth = 0.9; ctx.stroke();
}

// Arbres, buttes et pics, triés du nord au sud pour se recouvrir comme sur une carte dessinée.
function figures(ctx, b, cel) {
  const r = alea(19), arbres = planche(), sites = MONDE.places.concat(MONDE.camps), f = [];
  for (let l = 0; l < L; l++) for (let c = 0; c < C; c++) {
    const i = l * C + c, t = T[i], h = k => hache(c, l, k);
    if (b.foret[i] > 0.02) for (let n = 0; n < 4; n++) {
      const x = (c + r()) * M, y = (l + r()) * M, coeur = b.champ(b.foret, x, y), tirage = r(), taille = 0.8 + 0.3 * r() + 0.2 * coeur, espece = r();
      if (tirage > (coeur - 0.32) / 0.4 || !'pfc'.includes(b.caseEn(x, y)) || sites.some(s => Math.abs(s.x - x) < 24 && Math.abs(s.y - y) < 20)) continue;   // clairière autour des places
      const conifere = bruit(x / 260, y / 260, 9) + (b.champ(b.alt, x, y) - 3) * 0.12 > 0.55 + (espece - 0.5) * 0.3, planches = conifere ? arbres.coniferes : arbres.feuillus;
      f.push([y, 0, x, planches[(r() * planches.length) | 0], taille]);
    }
    if (t === 'c') {
      const [x, y] = b.dep((c + 0.5 + (h(21) - 0.5) * 0.6) * M, (l + 0.5 + (h(22) - 0.5) * 0.6) * M);
      f.push([y + 3, 1, x, 15 + h(23) * 8, i]);
      if (h(24) < 0.4) f.push([y - 3, 1, x + (h(25) < 0.5 ? -7 : 7), 10 + h(26) * 5, i + 7]);
    }
    if (t === 'M') {
      const bord = nature(c - 1, l) !== 'M' || nature(c + 1, l) !== 'M', sousCol = nature(c, l - 1) !== 'M';
      if (!bord && !sousCol && nature(c, l + 1) === 'M' && h(27) < 0.1) continue;   // un vide de temps en temps au cœur du massif
      const k = Math.min(1, Math.max(0, (b.alt[i] - 5) / 4)), [x, y] = b.dep((c + 0.5 + (h(28) - 0.5) * 0.55) * M, (l + 0.5 + (h(29) - 0.5) * 0.5) * M + 6);
      // au bord du massif le pic reste dans sa case : les cols et les couloirs voisins doivent rester lisibles
      const w = Math.min(19 + 7 * k + 5 * h(30), bord ? 21 : 99), ht = Math.min(w * (0.78 + 0.3 * k + 0.14 * h(31)), sousCol ? 19 : 99);
      f.push([y, 2, x, w, ht, b.alt[i] >= 9, i]);
      if (h(32) < 0.4) { const w2 = 10 + 4 * h(33); f.push([y + 3 + 3 * h(34), 2, x + (h(35) - 0.5) * 14, w2, w2 * 0.82, false, i + 3]); }
    }
  }
  f.sort((p, q) => p[0] - q[0]);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (const g of f) {
    if (cel) reliefCel(ctx,g);
    else if (g[1] === 0) ctx.drawImage(g[3], g[2] - 9 * g[4], g[0] - 17 * g[4], 18 * g[4], 20 * g[4]);
    else if (g[1] === 1) butte(ctx, g[2], g[0], g[3], alea(g[4]));
    else pic(ctx, g[2], g[0], g[3], g[4], g[5], alea(g[6]));
  }
}

// Grain du papier (tuile répétée, en multiplication) et vignettage discret.
function papier(ctx, l, h) {
  const g = toile(256, 256), c = g.getContext('2d'), im = c.createImageData(256, 256), r = alea(97), gros = new Float32Array(4096).map(() => r());
  for (let y = 0, o = 0; y < 256; y++) for (let x = 0; x < 256; x++, o += 4) {
    // grain fin au pixel, plus une ondulation de quatre pixels qui survit au dézoom ; les indices bouclent pour que la tuile se raccorde
    const i = x >> 2, j = y >> 2, a = lisse((x & 3) / 4), e = lisse((y & 3) / 4), k = (p, q) => gros[(q & 63) * 64 + (p & 63)];
    const v = 232 + 12 * r() + 11 * (k(i, j) * (1 - a) * (1 - e) + k(i + 1, j) * a * (1 - e) + k(i, j + 1) * (1 - a) * e + k(i + 1, j + 1) * a * e);
    im.data[o] = v; im.data[o + 1] = v - 1; im.data[o + 2] = v - 4; im.data[o + 3] = 255;
  }
  c.putImageData(im, 0, 0);
  c.lineWidth = 0.7;
  for (let n = 0; n < 240; n++) {   // fibres
    const x = r() * 256, y = r() * 256, a = r() * 6.283, d = 4 + r() * 10;
    c.strokeStyle = r() < 0.5 ? 'rgba(120,96,60,0.08)' : 'rgba(255,252,240,0.1)'; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); c.stroke();
  }
  ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = ctx.createPattern(g, 'repeat'); ctx.fillRect(0, 0, l, h);
  ctx.globalCompositeOperation = 'source-over';
  const v = ctx.createRadialGradient(l / 2, h / 2, Math.min(l, h) * 0.45, l / 2, h / 2, Math.hypot(l, h) / 2);
  v.addColorStop(0, 'rgba(' + ENCRE + ',0)'); v.addColorStop(1, 'rgba(' + ENCRE + ',0.2)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, l, h);
}

// Même relief et mêmes clairières que la carte à l'encre. Les deux faces d'un volume
// partagent une seule direction de lumière, en haut à gauche.
function facette(c,d,ton,bord){
  c.beginPath();chemin(c,d,true);c.fillStyle=ton;c.fill();
  if(bord){c.strokeStyle=bord;c.lineWidth=1.1;c.stroke();}
}
function reliefCel(c,[y,type,x,w,h,neige]){
  c.save();c.translate(x,y);
  if(!type){
    c.scale(h,h);
    c.fillStyle='#153e4066';c.beginPath();c.ellipse(3,0,7,2.4,.15,0,7);c.fill();
    c.fillStyle='#503e33';c.fillRect(-1,-6,2,7);
    facette(c,[-6,-3,-3,-8,-5,-8,0,-18,5,-8,3,-8,6,-3,0,-2],'#226953','#174b45');
    facette(c,[-6,-3,-3,-8,-5,-8,0,-18,-.5,-11,2,-9,-.5,-9,0,-5],'#62a960');
    facette(c,[-4,-9,0,-18,-1,-11],'#accf65');
  }else if(type===1){
    const dark=h%3===0?'#88984a':'#8ba85a';
    facette(c,[-w*.65,2,-w*.22,-w*.31,0,-w*.38,w*.27,-w*.32,w*.7,2,0,4],dark);
    facette(c,[-w*.65,2,-w*.22,-w*.31,0,-w*.38,w*.22,-w*.32,0,-w*.2,-w*.1,1],'#d4d572');
  }else{
    c.scale(w/25,h/25);
    facette(c,[-15,0,-4,-19,0,-25,6,-17,15,.4,3,3],'#586577','#35455c');
    facette(c,[-14,0,-4,-19,0,-24,0,-12,-4,-9,-3,-7,-9,-2],'#b4b6ae');
    facette(c,[0,-24,6,-16,11,-4,4,-10,1,-17],'#848d96');
    facette(c,[-5,-16,0,-24,5,-17,2,-18,1,-15,-1,-18],neige?'#fff9e2':'#dbe1cd');
  }
  c.restore();
}
function solCel(c,b,l,h){
  c.fillStyle='#499bb5';c.fillRect(0,0,l,h);c.lineJoin='round';
  c.beginPath();for(const p of b.cotes) chemin(c,p,true);
  for(const [w,ton] of [[48,'#58bdc4'],[31,'#70d6ce'],[16,'#e1f3cf'],[12,'#e6bb77'],[4,'#526658']]){
    c.strokeStyle=ton;c.lineWidth=w;c.stroke();
  }
  c.fillStyle='#b9d778';c.fill('evenodd');
  c.save();c.clip('evenodd');
  const r=alea(193);
  for(let i=0;i<6500;i++){
    const x=r()*l,y=r()*h,w=15+r()*73;
    const t=b.caseEn(x,y);
    c.fillStyle=t==='f'?'#4e925c70':t==='M'?'#73847388':t==='c'?'#cfa95d50':i%3?'#8fbd6666':'#f1df7973';
    c.beginPath();c.ellipse(x,y,w,w*(.25+r()*.45),r()*.7-.35,0,7);c.fill();
  }
  for(const p of MONDE.places){
    c.save();c.translate(p.x,p.y);c.rotate(-.43);
    for(let i=-2;i<3;i++)for(let j of [-2,-1,1,2]){
      if(r()>.65)continue;
      c.fillStyle=['#cfad59','#8fb54f','#deb957','#7faa58'][Math.floor(r()*4)];
      const x=22*i-10,y=21*j-7;
      c.fillRect(x,y,20,15);
      c.fillStyle='#fff7b047';
      for(let d=2;d<20;d+=4)c.fillRect(x+d,y,1,15);
    }
    c.restore();
  }
  for(let i=0;i<16000;i++){
    const x=r()*l,y=r()*h;
    if(b.caseEn(x,y)!=='p')continue;
    facette(c,[x-4,y-4,x,y-1,x+1,y-6,x+2,y-2,x+6,y-3,x+1,y+1],i%2?'#82af59':'#dfe687');
  }
  c.restore();
}

export function peindreTerrain(cel=false) {
  const b = preparer(), l = MONDE.largeur, h = MONDE.hauteur, cv = toile(l, h), ctx = cv.getContext('2d');
  if(cel){
    solCel(ctx,b,l,h);
    rivieres(ctx,b);
    figures(ctx,b,true);
    return cv;
  }
  ctx.drawImage(b.cMer, 0, 0, l, h);
  vagues(ctx, b);
  ctx.drawImage(b.cSol, 0, 0, l, h);
  traitDeCote(ctx, b);
  rivieres(ctx, b);
  plaines(ctx, b);
  figures(ctx, b);
  papier(ctx, l, h);
  return cv;
}

// Frontières des territoires, calculées une fois : chaînes lissées entre deux zones et boucles fermées de chaque territoire.
let limites = null;
function frontieres() {
  if (limites) return limites;
  const b = preparer(), n = C * L, Z = new Int16Array(n);   // indice du territoire, -1 terre sans territoire, -2 mer
  for (let i = 0; i < n; i++) { const k = MONDE.zones.charCodeAt(i) - 48; Z[i] = k >= 0 && k < MONDE.territoires.length ? k : T[i] === 'm' ? -2 : -1; }
  // Les territoires gagnent d'abord les terres sans territoire voisines (la frontière passe alors sur la crête plutôt qu'au
  // pied des monts), puis débordent de deux cases sur la mer : le masque des terres recoupera au trait de côte exact.
  const gagner = (vide, passes) => {
    for (; passes > 0; passes--) {
      const avant = Z.slice();
      for (let i = 0; i < n; i++) if (avant[i] === vide) { const c = i % C; for (const j of [i - C, i + C, c ? i - 1 : -1, c < C - 1 ? i + 1 : -1]) if (j >= 0 && j < n && avant[j] >= 0) { Z[i] = avant[j]; break; } }
    }
  };
  gagner(-1, 6); gagner(-2, 2);
  const code = (c, l) => c < 0 || l < 0 || c >= C || l >= L ? -2 : Z[l * C + c];
  // Arêtes entre cases de zones différentes, sur le treillis des coins de cases.
  const S = C + 1, aretes = [], parSommet = new Map(), X = v => (v % S) * M, Y = v => ((v / S) | 0) * M;
  const ajouter = (v1, v2, a, z) => {
    if (a === z || (a < 0 && z < 0)) return;
    const e = { v1, v2, a, z, vu: false }; aretes.push(e);
    for (const v of [v1, v2]) { if (!parSommet.has(v)) parSommet.set(v, []); parSommet.get(v).push(e); }
  };
  for (let l = 0; l <= L; l++) for (let c = 0; c <= C; c++) {
    if (l < L) ajouter(l * S + c, (l + 1) * S + c, code(c - 1, l), code(c, l));
    if (c < C) ajouter(l * S + c, l * S + c + 1, code(c, l - 1), code(c, l));
  }
  const paire = e => Math.min(e.a, e.z) * 1000 + Math.max(e.a, e.z);
  const jonction = v => { const es = parSommet.get(v); return es.length !== 2 || paire(es[0]) !== paire(es[1]); };
  // Une chaîne passe par les milieux des arêtes (un escalier devient une diagonale), puis Chaikin, puis le même
  // déplacement que le terrain, pour que la frontière épouse ce qui est peint.
  const chaines = [];
  const suivre = (v0, e) => {
    const ch = { a: e.a, z: e.z, v1: v0, v2: v0, ferme: false, pts: [X(v0), Y(v0)] };
    for (let v = v0; ;) {
      e.vu = true;
      const w = e.v1 === v ? e.v2 : e.v1; ch.pts.push((X(v) + X(w)) / 2, (Y(v) + Y(w)) / 2); v = w;
      if (v === v0 && !jonction(v0)) { ch.ferme = true; ch.pts.splice(0, 2); break; }
      if (v === v0 || jonction(v)) { ch.v2 = v; ch.pts.push(X(v), Y(v)); break; }
      const es = parSommet.get(v); e = es[0] === e ? es[1] : es[0];
    }
    let p = chaikin(chaikin(ch.pts, ch.ferme), ch.ferme);
    for (let i = 0; i < p.length; i += 2) { const q = b.dep(p[i], p[i + 1]); p[i] = q[0]; p[i + 1] = q[1]; }
    ch.pts = p; chaines.push(ch);
  };
  for (const [v, es] of parSommet) if (jonction(v)) for (const e of es) if (!e.vu) suivre(v, e);
  for (const e of aretes) if (!e.vu) suivre(e.v1, e);
  // Boucles de chaque territoire : ses chaînes mises bout à bout.
  const boucles = MONDE.territoires.map((_, k) => {
    const liste = chaines.filter(ch => ch.a === k || ch.z === k), pris = new Set(), res = [];
    for (const depart of liste) {
      if (pris.has(depart)) continue;
      const pts = []; let v = depart.v1;
      for (let ch = depart; ch; ch = liste.find(o => !pris.has(o) && (o.v1 === v || o.v2 === v))) {
        pris.add(ch);
        const q = ch.pts, endroit = ch.v1 === v;
        for (let i = 0; i < q.length; i += 2) { const o = endroit ? i : q.length - 2 - i; pts.push(q[o], q[o + 1]); }
        v = endroit ? ch.v2 : ch.v1;
      }
      res.push(pts);
    }
    return res;
  });
  return limites = { chaines, boucles };
}

export function peindreTerritoires(proprios) {
  const f = frontieres(), cv = toile(MONDE.largeur/2, MONDE.hauteur/2), ctx = cv.getContext('2d'), l = MONDE.largeur, h = MONDE.hauteur;
  const de = k => k < 0 ? null : proprios[MONDE.territoires[k].id] || null;   // propriétaire d'une zone
  const tracer = filtre => { ctx.beginPath(); for (const ch of f.chaines) if (ch.a !== -2 && ch.z !== -2 && filtre(de(ch.a), de(ch.z), ch)) chemin(ctx, ch.pts, ch.ferme); };
  ctx.scale(cv.width / l, cv.height / h); ctx.lineJoin = 'round';   // on dessine en unités de carte : un pixel de cette toile en vaut deux
  for (const r of MONDE.royaumes) {
    const c = rvb(r.couleur);
    ctx.save();
    ctx.beginPath(); f.boucles.forEach((bs, k) => { if (de(k) === r.id) for (const p of bs) chemin(ctx, p, true); });
    ctx.clip('evenodd');   // tout ce qui suit reste à l'intérieur du royaume
    ctx.fillStyle = 'rgba(' + c + ',0.1)'; ctx.fillRect(0, 0, l, h);
    tracer((a, z) => (a === r.id) !== (z === r.id));
    ctx.strokeStyle = 'rgba(' + c + ',0.055)'; for (const w of [120, 94, 68, 44, 24]) { ctx.lineWidth = w; ctx.stroke(); }   // dégradé vers l'intérieur
    ctx.strokeStyle = 'rgba(' + c + ',0.86)'; ctx.lineWidth = 12; ctx.stroke();                                               // liseré : trois pixels de cette toile, côté intérieur
    ctx.restore();
    ctx.setLineDash([5, 8]); ctx.lineWidth = 2.4; ctx.strokeStyle = 'rgba(' + rvb(r.couleur, 0.55) + ',0.75)';
    tracer((a, z) => a === r.id && z === r.id); ctx.stroke(); ctx.setLineDash([]);   // entre deux territoires du même royaume
  }
  ctx.setLineDash([4, 9]); ctx.lineWidth = 2.6; ctx.strokeStyle = 'rgba(96,80,62,0.6)';
  tracer((a, z) => !a && !z); ctx.stroke(); ctx.setLineDash([]);                      // territoires neutres
  ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgba(' + ENCRE + ',0.5)';
  tracer((a, z) => a !== z); ctx.stroke();                                            // filet d'encre entre deux propriétaires
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(preparer().cSol, 0, 0, cv.width, cv.height);                          // rien ne déborde sur la mer
  return cv;
}

export function peindreMiniCarte(largeur, hauteur) {
  const b = preparer(), cv = toile(largeur, hauteur), ctx = cv.getContext('2d'), im = ctx.createImageData(largeur, hauteur), d = im.data;
  for (let j = 0, o = 0; j < hauteur; j++) for (let i = 0; i < largeur; i++, o += 4) {
    const x = (i + 0.5) * MONDE.largeur / largeur, y = (j + 0.5) * MONDE.hauteur / hauteur, v = g => b.champ(g, x, y);
    const te = lisse((v(b.terre) - SEUIL + 0.08) / 0.16), q = lisse(v(b.cote) * 2);
    const fo = lisse((v(b.foret) - 0.3) / 0.4) * 0.9, co = lisse((v(b.colline) - 0.3) / 0.4) * 0.7, mo = lisse((v(b.mont) - 0.3) / 0.35);
    let r = 226, g = 218, bl = 186;
    r += (146 - r) * fo; g += (164 - g) * fo; bl += (116 - bl) * fo;
    r += (214 - r) * co; g += (194 - g) * co; bl += (142 - bl) * co;
    r += (140 - r) * mo; g += (126 - g) * mo; bl += (112 - bl) * mo;
    d[o] = 92 + 56 * q + (r - 92 - 56 * q) * te; d[o + 1] = 118 + 62 * q + (g - 118 - 62 * q) * te; d[o + 2] = 132 + 52 * q + (bl - 132 - 52 * q) * te; d[o + 3] = 255;
  }
  ctx.putImageData(im, 0, 0);
  return cv;
}

