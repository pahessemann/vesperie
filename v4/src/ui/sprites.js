// Figures de la carte, dessinées à chaque image en pixels d'écran : armées, places, camps, gisements, ouvrages, routes, combats.
// Tout ce qui ne bouge pas (figurines, bâtiments) est dessiné une fois dans une petite toile puis recopié.
import { effectif } from '../moteur/etat.js';
import { corps, rayonArmee } from './corps.js';

const ENCRE = '#3b2f24', IVOIRE = '#efe6d0', LAITON = '#b8924a', ARDOISE = '#2b3138';
const TRAIT = 'rgba(59,47,36,0.8)', PIERRE = '#d9ccb0', PIERRE_OMBRE = '#b8a98c', MUR = '#eadfc6', BOIS = '#5b4631', TOIT_ARDOISE = '#6d7684', NEUTRE = '#9a948a';
const TUILES = ['#b0634a', '#a2583f', '#96705a'];
const SERIF = '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';
const ROMAINS = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'];

// Taille des figures à l'écran : elle suit le zoom sans devenir illisible ni énorme ; arrondie au dixième pour que
// les figures gardées en cache resservent.
const echelle = z => Math.round(Math.min(1.5, Math.max(0.6, 0.45 + 0.55 * z)) * 10) / 10;

function alea(graine) {
  let s = graine >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const textes = new Map();
function nombre(n) {   // « 4 200 », avec une espace fine insécable
  let s = textes.get(n);
  if (!s) { if (textes.size > 2000) textes.clear(); textes.set(n, s = String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f')); }
  return s;
}

// Figure dessinée une fois : l × h unités de dessin, ancrée en (ax, ay), à l'échelle e, retournée si miroir.
function figure(e, l, h, ax, ay, miroir, dessiner) {
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(l * e) + 2; cv.height = Math.ceil(h * e) + 2;
  const c = cv.getContext('2d'), s = { cv, ax: (miroir ? l - ax : ax) * e + 1, ay: ay * e + 1, mat: null };
  c.translate(s.ax, s.ay); c.scale(miroir ? -e : e, e); c.lineJoin = 'round';
  s.mat = dessiner(c) || null;
  return s;
}
function plein(c, ton, epais = 0.7) { c.fillStyle = ton; c.fill(); c.strokeStyle = TRAIT; c.lineWidth = epais; c.stroke(); }

// ——— Figurines d'armée (pieds en (0, 0), tournées vers la droite) ———


function canon(c) {
  c.lineCap = 'round';
  c.strokeStyle = BOIS; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0.5, -3.4); c.lineTo(-7, -0.6); c.stroke();          // flèche de l'affût
  c.strokeStyle = '#3a3d40'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(-2.4, -4.2); c.lineTo(6.4, -6.2); c.stroke();   // fût
  c.strokeStyle = LAITON; c.lineWidth = 0.8; c.beginPath(); c.moveTo(5.9, -7.3); c.lineTo(6.5, -4.9); c.moveTo(-2, -5.5); c.lineTo(-1.5, -3.1); c.stroke();
  c.beginPath(); c.arc(0.6, -3.2, 3.2, 0, 7); c.fillStyle = 'rgba(239,230,208,0.4)'; c.fill(); c.strokeStyle = '#4a3324'; c.lineWidth = 1.1; c.stroke();
  c.lineWidth = 0.6; c.beginPath(); for (let k = 0; k < 4; k++) { const a = k * 0.785 + 0.3; c.moveTo(0.6 - Math.cos(a) * 3, -3.2 - Math.sin(a) * 3); c.lineTo(0.6 + Math.cos(a) * 3, -3.2 + Math.sin(a) * 3); } c.stroke();
  c.fillStyle = '#4a3324'; c.beginPath(); c.arc(0.6, -3.2, 0.8, 0, 7); c.fill();
}

// Ingénieur : tenue terne, ceinture à la couleur du royaume, pelle ou pioche.
// pose : 0 et 1 au pas, outil sur l'épaule ; 2 au repos, outil au pied ; 3 au travail.
function ingenieur(c, couleur, pose, pioche) {
  const ecart = pose === 0 ? 1.9 : pose === 1 ? 0.5 : 0.8;
  c.lineCap = 'round';
  c.strokeStyle = '#4b4439'; c.lineWidth = 1.3; c.beginPath(); c.moveTo(-0.3, -4.2); c.lineTo(-ecart, 0); c.moveTo(0.3, -4.2); c.lineTo(ecart, 0); c.stroke();
  c.beginPath(); c.moveTo(-1.7, -4); c.lineTo(-1.9, -8.7); c.lineTo(1.9, -8.7); c.lineTo(1.7, -4); c.closePath(); plein(c, '#8f8572', 0.6);
  c.fillStyle = couleur; c.fillRect(-1.6, -5.6, 3.2, 1.2);
  c.fillStyle = '#d9b48f'; c.beginPath(); c.arc(0.2, -10.1, 1.45, 0, 7); c.fill();
  c.fillStyle = '#5f5848'; c.fillRect(-1.4, -12.2, 3, 1.5); c.fillRect(-1.4, -11.3, 3.9, 0.6);   // casquette
  const [x0, y0, x1, y1] = pose < 2 ? [1.5, -4.8, 3.3, -14.2] : pose === 2 ? [2.9, -10.8, 2.9, -2.8] : pioche ? [0.5, -7, 4.6, -15] : [0, -8, 5.6, -2.4];
  const d = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / d, uy = (y1 - y0) / d;
  c.lineCap = 'butt';
  c.strokeStyle = '#6b5236'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
  c.strokeStyle = '#7d848a'; c.beginPath();
  if (pioche) { c.lineWidth = 1.1; c.moveTo(x1 + uy * 2.3, y1 - ux * 2.3); c.quadraticCurveTo(x1 + ux * 0.9, y1 + uy * 0.9, x1 - uy * 2.3, y1 + ux * 2.3); }
  else { c.lineWidth = 2.3; c.moveTo(x1, y1); c.lineTo(x1 + ux * 2.6, y1 + uy * 2.6); }
  c.stroke();
}


// ——— Petits éléments communs ———

function anneau(ctx, x, y, r, t) {   // anneau de sélection en laiton, posé au sol, qui bat doucement
  const k = 0.5 + 0.5 * Math.sin(t * 4.5);
  ctx.beginPath(); ctx.ellipse(x, y, r + k * 2, (r + k * 2) * 0.6, 0, 0, 7);
  ctx.strokeStyle = 'rgba(43,49,56,0.5)'; ctx.lineWidth = 4.6; ctx.stroke();
  ctx.globalAlpha = 0.7 + 0.3 * k; ctx.strokeStyle = LAITON; ctx.lineWidth = 2.6; ctx.stroke(); ctx.globalAlpha = 1;
}

// Drapeau attaché en (x, y) par son coin haut, flottant vers la droite ; l'ondulation grandit vers le bord libre.
function drapeau(ctx, x, y, l, h, couleur, t, phase) {
  const N = 6, yk = (k, f) => y + h * f + Math.sin(t * 5 + phase - k * 0.95 - 0.5 * f) * h * 0.17 * k / N;
  const bande = (f0, f1) => { ctx.beginPath(); for (let k = 0; k <= N; k++) ctx.lineTo(x + l * k / N, yk(k, f0)); for (let k = N; k >= 0; k--) ctx.lineTo(x + l * k / N, yk(k, f1)); ctx.closePath(); };
  bande(0, 1); ctx.fillStyle = couleur; ctx.fill();
  ctx.strokeStyle = TRAIT; ctx.lineWidth = 0.9; ctx.stroke();
  bande(0.38, 0.62); ctx.fillStyle = 'rgba(239,230,208,0.8)'; ctx.fill();
}

function pilule(ctx, x, y, l, h) {
  const r = h / 2;
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + l - r, y); ctx.arc(x + l - r, y + r, r, -Math.PI / 2, Math.PI / 2); ctx.lineTo(x + r, y + h); ctx.arc(x + r, y + r, r, Math.PI / 2, Math.PI * 1.5); ctx.closePath();
}
// Cartouche ivoire centré sur x, haut en y : un texte, et s'il y a lieu un second, plus petit et rouge sombre, précédé d'une croix.
function cartouche(ctx, x, y, texte, rouge) {
  ctx.font = '700 12px ' + SERIF; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  const w1 = ctx.measureText(texte).width;
  let w2 = 0;
  if (rouge) { ctx.font = '600 10px ' + SERIF; w2 = ctx.measureText(rouge).width + 12; }
  const l = w1 + w2 + 12, x0 = Math.round(x - l / 2), y0 = Math.round(y);
  pilule(ctx, x0, y0, l, 16); ctx.fillStyle = 'rgba(239,230,208,0.93)'; ctx.fill(); ctx.strokeStyle = 'rgba(59,47,36,0.65)'; ctx.lineWidth = 1; ctx.stroke();
  if (rouge) {
    const xr = x0 + 6 + w1 + 5;
    ctx.fillStyle = '#8a2f22'; ctx.fillRect(xr, y0 + 7, 5, 1.6); ctx.fillRect(xr + 1.7, y0 + 5.3, 1.6, 5);
    ctx.fillText(rouge, xr + 7, y0 + 8.5);
    ctx.font = '700 12px ' + SERIF;
  }
  ctx.fillStyle = ENCRE; ctx.fillText(texte, x0 + 6, y0 + 8.5);
}
// Nombre sur une plaque ivoire (police et alignement à gauche déjà réglés) : moins coûteux à chaque image qu'un halo.
function chiffre(ctx, texte, x, y) {
  ctx.fillStyle = 'rgba(239,230,208,0.85)'; ctx.fillRect(x - 2, y - 6, ctx.measureText(texte).width + 4, 12);
  ctx.fillStyle = ENCRE; ctx.fillText(texte, x, y + 0.5);
}

// Fumée qui monte et lueurs de tir, autour de (x, y).
function fumee(ctx, x, y, e, t, lueurs = true) {
  for (let k = 0; k < 6; k++) {
    const p = (t * 0.4 + k / 6) % 1;
    ctx.globalAlpha = 0.5 * (1 - p); ctx.fillStyle = k % 2 ? '#cfc9bd' : '#a39c90';
    ctx.beginPath(); ctx.arc(x + (((k * 37) % 11) / 11 - 0.5) * 30 * e + Math.sin(t * 1.3 + k) * 2 * e, y - p * 26 * e, (3.5 + p * 7) * e, 0, 7); ctx.fill();
  }
  for (let k = 0; lueurs && k < 3; k++) {   // lueurs brèves, à des endroits qui changent
    const n = (t * 6 + k * 1.7) | 0;
    if ((n * 7919 + k * 31) % 13 > 5) continue;
    const px = x + (((n * 53 + k * 17) % 23) / 23 - 0.5) * 30 * e, py = y - (((n * 29 + k * 7) % 11) / 11) * 8 * e;
    ctx.globalAlpha = 0.85; ctx.fillStyle = '#f3c85a'; ctx.beginPath(); ctx.arc(px, py, 2.6 * e, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff6d8'; ctx.beginPath(); ctx.arc(px, py, 1.2 * e, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ——— Armée ———


// Ne déplace que le cartouche. La position des soldats reste celle du combat.
export function reserverEffectif(prises, x, bas, haut) {
  const occupe = y => prises.some(r => Math.abs(r.x-x) < r.largeur+40 && y+23 > r.debut && y < r.fin);
  let y = bas;
  if (occupe(y)) {
    y = haut;
    while (occupe(y)) y -= 25;
  }
  prises.push({ x, debut:y, fin:y+25, largeur:40 });
  return y;
}

// vivres (de 0 à 1) et camions sont facultatifs : absents, rien n'est dessiné pour eux.
export function dessinerArmee(ctx, x, y, z, options) {
  const { couleur, troupes, blesses, selection, t, vivres, prises } = options;
  const R = rayonArmee(troupes,z);
  const total = effectif(troupes), nbBlesses = blesses ? effectif(blesses) : 0;
  ctx.save();
  if (selection) anneau(ctx,x,y+1,R+4,t);
  ombreAuSol(ctx,x+1,y+3,R*.97,R*.47);
  if(z>=.45){
    const e=R/34;
    ctx.strokeStyle=ENCRE;ctx.lineWidth=1.6*e;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y-44*e);ctx.stroke();
    drapeau(ctx,x,y-44*e,18*e,10*e,couleur,t,total%6);
  }
  corps(ctx,x,y,z,options);
  const ligne = reserverEffectif(prises,x,y+R*.8+5,y-R*1.35-24);
  cartouche(ctx, x, ligne, nombre(total), nbBlesses > 0 ? nombre(nbBlesses) : null);
  if (vivres != null) {   // fine jauge de vivres sous l'étiquette, rouge sombre quand il n'en reste plus
    const v = Math.min(1, Math.max(0, vivres)), gx = Math.round(x - 15), gy = Math.round(ligne + 19);
    ctx.fillStyle = v > 0 ? 'rgba(43,49,56,0.85)' : '#8a2f22'; ctx.fillRect(gx - 1, gy - 1, 32, 5);
    ctx.fillStyle = v > 0.25 ? LAITON : '#c0603f'; ctx.fillRect(gx, gy, 30 * v, 3);
  }
  ctx.restore();
}

// ——— Places : parties fixes, dessinées une fois ; chaque dessin rend le sommet du mât où flotte le drapeau ———

 
function maison(c, x, bas, l, h, toit) {
  c.beginPath(); c.rect(x - l / 2, bas - h, l, h); plein(c, MUR, 0.5);
  c.beginPath(); c.moveTo(x - l / 2 - 0.9, bas - h); c.lineTo(x - l * 0.12, bas - h - l * 0.62); c.lineTo(x + l / 2 + 0.9, bas - h); c.closePath(); plein(c, toit, 0.5);
  c.fillStyle = 'rgba(59,47,36,0.2)'; c.beginPath(); c.moveTo(x - l * 0.12, bas - h - l * 0.62); c.lineTo(x + l / 2 + 0.9, bas - h); c.lineTo(x + l * 0.05, bas - h); c.closePath(); c.fill();
  c.fillStyle = 'rgba(59,47,36,0.6)'; c.fillRect(x - 0.6, bas - h * 0.55, 1.2, h * 0.55 - 0.4);
}
function mat(c, x, bas, haut) { c.strokeStyle = ENCRE; c.lineWidth = 0.9; c.beginPath(); c.moveTo(x, bas); c.lineTo(x, haut); c.stroke(); c.fillStyle = LAITON; c.beginPath(); c.arc(x, haut, 0.9, 0, 7); c.fill(); return [x, haut]; }
function ombreAuSol(c, x, y, rx, ry) { c.fillStyle = 'rgba(59,47,36,0.18)'; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill(); }
function porte(c, x, bas, r) { c.fillStyle = ENCRE; c.beginPath(); c.moveTo(x - r, bas); c.lineTo(x - r, bas - r * 1.3); c.arc(x, bas - r * 1.3, r, Math.PI, 0); c.lineTo(x + r, bas); c.closePath(); c.fill(); }
function pieux(c, W, bas, r) {   // palissade en arc, ouverte au milieu
  c.strokeStyle = BOIS; c.lineWidth = 1.25; c.lineCap = 'butt'; c.beginPath();
  for (let x = -W; x <= W; x += 2.3) { if (Math.abs(x) < 2.6) continue; const y = bas + 2.6 * (1 - (x / W) * (x / W)); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 0.9, y - 4.2 - r() * 1.6); }
  c.stroke();
}

// Immeubles en perspective, toiture plane et verrières. Le centre administratif
// distingue les capitales des villes industrielles, même à petite échelle.
function quartier(c, x, y, w, h, ton, toit, bureaux=false) {
  c.save(); c.translate(x,y);
  c.beginPath(); c.rect(-w/2,-h,w,h); plein(c,ton,.65);
  c.beginPath(); c.moveTo(w/2,0);c.lineTo(w/2+4,-2);c.lineTo(w/2+4,-h-2);c.lineTo(w/2,-h);c.closePath();plein(c,'#675c51',.5);
  c.beginPath(); c.moveTo(-w/2,-h);c.lineTo(-w/2+4,-h-2);c.lineTo(w/2+4,-h-2);c.lineTo(w/2,-h);c.closePath();plein(c,toit,.6);
  c.fillStyle='#ffdc96';c.fillRect(-w/2,-h,w,.8);
  for(let i=0;i<Math.floor(w/3);i++) for(let j=0;j<Math.floor((h-1)/3);j++) {
    c.fillStyle=(j*7+i*3+x)%5===0?'#ffe5a0':'#354c50';
    c.fillRect(-w/2+1.2+i*3,2+j*3-h,1.4,bureaux?2.3:1.55);
  }
  c.restore();
}
export function agglomeration(c,n,couleur,capitale){
  const k=capitale?1:.7+n*.055;
  c.save();c.scale(k,k);
  ombreAuSol(c,1,6,36,8);
  c.beginPath(); c.ellipse(0,2,34,10,0,0,7);plein(c,'#a2977b');
  const rue=(x,y,b,h)=>quartier(c,x,y,b,h,'#cfb596','#526779');
  for(const [x,h] of [[-25,24],[-20,18]]){
    c.fillStyle='#493f38';c.fillRect(x-2,-h-1,4,h);
    c.fillStyle='#9d5241';c.fillRect(x-1.6,-h,2.4,h);
    c.fillStyle='#f0d9af';c.fillRect(x-1.5,2-h,3,2);
  }
  quartier(c,-22,3,15,10,'#b57652','#874436');
  rue(11,-5,9,capitale?20:11);
  quartier(c,20,-2,9,capitale?14:9,'#b27b55','#7f5041');
  rue(-12,-4,9,15);
  if(capitale){
    rue(0,0,15,24);rue(0,-24,11,7);rue(0,-31,7,5);
    c.fillStyle='#ffe0a2';c.fillRect(-1,-30,2,6);
    c.fillStyle=couleur;c.fillRect(-8,-23,2,19);c.fillRect(6,-23,2,19);
  }else quartier(c,0,0,14,14,'#dcab79','#476371',true);
  rue(-12,6,10,9);rue(21,5,11,9);
  quartier(c,0,9,15,13,'#ecd3a5','#3e5a69',true);
  c.fillStyle='#453e34';c.fillRect(-2,3,4,6);
  for(const x of [-29,-22,-18,11,15,29]){
    c.fillStyle='#2e5042';c.beginPath();c.arc(x,5,3.8,0,7);c.fill();
    c.fillStyle='#7c9858';c.beginPath();c.arc(x-1,4,2.6,0,7);c.fill();
  }
  c.restore();
  return capitale ? mat(c,1,-37,-51) : mat(c,0,-15*k,-29*k);
}
function cite(c,n,couleur){ return agglomeration(c,n,couleur,true); }
function ville(c,n,couleur){ return agglomeration(c,n,couleur,false); }


function fort(c, niveau, couleur) {   // bastion en étoile, vu de biais, avec son canon
  const R = 15 + 2.5 * niveau;
  const etoile = (k, dy) => { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = (i % 2 ? 0.6 : 1) * R * k; c.lineTo(Math.cos(a) * q, Math.sin(a) * q * 0.62 + dy); } c.closePath(); };
  etoile(1.1, 5.5); c.fillStyle = 'rgba(59,47,36,0.18)'; c.fill();
  etoile(1, 3.6); plein(c, PIERRE_OMBRE);   // escarpe
  etoile(1, 0); plein(c, PIERRE);           // dessus du rempart
  etoile(0.68, 0); plein(c, '#cbbd9a', 0.5);
  maison(c, -3, 1.5, 9, 4.6, TOIT_ARDOISE);
  c.save(); c.translate(R * 0.5, 2.6); c.scale(0.78, 0.78); canon(c); c.restore();
  return mat(c, 3.2, 0, -17 - niveau);
}

function rocher(c, x, bas, l, h, r) {
  const A = [x + (r() - 0.5) * l * 0.2, bas - h], G = [x - l / 2, bas], D = [x + l / 2, bas], g = [x - l * 0.32, bas - h * (0.5 + r() * 0.15)], d = [x + l * 0.26, bas - h * (0.55 + r() * 0.2)], B = [x + l * 0.08, bas];
  c.beginPath(); c.moveTo(G[0], G[1]); c.lineTo(g[0], g[1]); c.lineTo(A[0], A[1]); c.lineTo(d[0], d[1]); c.lineTo(D[0], D[1]); c.closePath(); plein(c, '#c4b8a2');
  c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(d[0], d[1]); c.lineTo(D[0], D[1]); c.lineTo(B[0], B[1]); c.closePath(); c.fillStyle = 'rgba(59,47,36,0.32)'; c.fill();
  c.strokeStyle = 'rgba(59,47,36,0.5)'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); c.stroke();
}
function col(c, niveau, couleur) {   // porte fortifiée entre deux rochers
  const r = alea(29 + niveau), haut = -1.5 - niveau;
  ombreAuSol(c, 1, 9, 25, 4.5);
  rocher(c, -15, 8, 17, 20 + 2 * niveau, r); rocher(c, 15.5, 8, 16, 17 + 2 * niveau, r);
  c.beginPath(); c.rect(-8,haut,16,9-haut); plein(c,PIERRE_OMBRE);
  porte(c, -1.5, 9, 2.8);
  quartier(c,5,9,7,13+niveau,'#aba282','#445764');
  rocher(c, -21, 10, 9, 8, r); rocher(c, 21.5, 10, 8, 7, r);
  return mat(c, -4.5, haut, haut - 11);
}

function tente(c, x, bas, l, h, ton = '#b0926a') {   // tente de peaux, ou de toile pour un avant-poste
  c.beginPath(); c.moveTo(x - l / 2, bas); c.lineTo(x, bas - h); c.lineTo(x + l / 2, bas); c.closePath(); plein(c, ton);
  c.fillStyle = 'rgba(245,232,200,0.38)'; c.beginPath(); c.moveTo(x - l / 2, bas); c.lineTo(x, bas - h); c.lineTo(x - l * 0.1, bas); c.closePath(); c.fill();
  c.fillStyle = 'rgba(40,30,22,0.88)'; c.beginPath(); c.moveTo(x - 1.7, bas); c.lineTo(x + 0.2, bas - h * 0.5); c.lineTo(x + 1.9, bas); c.closePath(); c.fill();
  c.strokeStyle = BOIS; c.lineWidth = 0.7; c.beginPath(); c.moveTo(x - 1.5, bas - h - 2.3); c.lineTo(x + 0.5, bas - h + 0.8); c.moveTo(x + 1.5, bas - h - 2.3); c.lineTo(x - 0.5, bas - h + 0.8); c.stroke();
  c.strokeStyle = 'rgba(59,47,36,0.4)'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(x - l * 0.3, bas - h * 0.28); c.lineTo(x - l * 0.12, bas - h * 0.36); c.moveTo(x + l * 0.3, bas - h * 0.25); c.lineTo(x + l * 0.15, bas - h * 0.42); c.stroke();
}
// Maisons de chaux, champs et moulin des villages indépendants.
export function village(c,niveau){
  ombreAuSol(c,1,6,26,6);
  c.fillStyle='#daad4c'; c.fillRect(-21,2,43,6);
  c.fillStyle='#f9dd84';for(let j=0;j<20;j++)c.fillRect(-20+j*2,3,1,5);
  for(const x of [-21,16,19]){
    c.fillStyle='#284942';c.beginPath();c.arc(x,-4,4,0,7);c.fill();
    c.fillStyle='#81b650';c.beginPath();c.arc(x-1,-5,3,0,7);c.fill();
  }
  for(let i=0;i<Math.min(niveau,3);i++)maison(c,4-i*8,-4,8,6,'#a64232');
  maison(c,9,4,11,8,'#da5134');maison(c,0,7,9,6,'#dd643e');
  c.beginPath();c.moveTo(-18,5);c.lineTo(-15,-12);c.lineTo(-10,-12);c.lineTo(-7,5);c.closePath();plein(c,'#fff6ce');
  c.fillStyle='#654031';c.fillRect(-14,1,3,4);
  c.save();c.translate(-12,-11);c.rotate(.56);
  for(let j=0;j<4;j++){
    c.rotate(Math.PI/2);c.beginPath();c.moveTo(0,0);c.lineTo(1,-10);c.lineTo(3,-10);c.lineTo(2,-3);c.closePath();plein(c,'#fff3c9',.65);
  }
  c.restore();
  return mat(c,17,5,-12);
}

function gisement(c, genre, niveau) {   // gerbes de blé, rondins et souches, rochers ferreux, pépites
  const n = 1 + niveau, r = alea(41 + niveau);
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 6.4 + (r() - 0.5) * 1.5, y = (i % 2) * 2.4 + r();
    if (genre === 'ble') {
      c.beginPath(); c.moveTo(x - 2.1, y); c.lineTo(x - 0.8, y - 3.4); c.lineTo(x - 2.7, y - 7); c.lineTo(x + 2.7, y - 7); c.lineTo(x + 0.8, y - 3.4); c.lineTo(x + 2.1, y); c.closePath(); plein(c, '#d6b660', 0.5);
      c.strokeStyle = '#8a6a34'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(x - 1.1, y - 3.4); c.lineTo(x + 1.1, y - 3.4); c.stroke();
      c.strokeStyle = 'rgba(59,47,36,0.4)'; c.lineWidth = 0.4; c.beginPath(); for (const d of [-1.3, 0, 1.3]) { c.moveTo(x + d * 0.5, y - 4); c.lineTo(x + d, y - 6.8); } c.stroke();
    } else if (genre === 'bois') {
      if (i % 2) { c.beginPath(); c.rect(x - 1.8, y - 3, 3.6, 3); plein(c, '#7a5a3c', 0.5); c.beginPath(); c.ellipse(x, y - 3, 1.8, 0.8, 0, 0, 7); plein(c, '#d9c39a', 0.5); }
      else {
        c.lineCap = 'round'; c.strokeStyle = TRAIT; c.lineWidth = 3.8; c.beginPath(); c.moveTo(x - 3.4, y - 1.4); c.lineTo(x + 1.8, y - 2.2); c.stroke();
        c.strokeStyle = '#7a5a3c'; c.lineWidth = 2.9; c.stroke();
        c.beginPath(); c.arc(x + 1.9, y - 2.2, 1.5, 0, 7); plein(c, '#d9c39a', 0.5);
      }
    } else {
      const fer = genre === 'fer';
      c.beginPath(); c.moveTo(x - 3.2, y); c.lineTo(x - 2.3, y - 3.3); c.lineTo(x + 0.4, y - 4.7 - r()); c.lineTo(x + 3, y - 2.6); c.lineTo(x + 3.4, y); c.closePath(); plein(c, fer ? '#8c8580' : '#b3aa9a', 0.5);
      c.fillStyle = 'rgba(255,250,240,0.3)'; c.beginPath(); c.moveTo(x - 3.2, y); c.lineTo(x - 2.3, y - 3.3); c.lineTo(x + 0.4, y - 4.7); c.lineTo(x - 0.3, y - 1.5); c.closePath(); c.fill();
      for (let k = 0; k < 2; k++) {
        const px = x - 1.2 + k * 2.2 + r() * 0.6, py = y - 1.2 - r() * 1.6;
        c.beginPath(); c.arc(px, py, fer ? 0.75 : 1.05, 0, 7);
        if (fer) { c.fillStyle = '#9c5a3c'; c.fill(); } else plein(c, '#e0b84a', 0.4);
      }
    }
  }
}

const PLACES = { cite, ville, fort, col };
const fixes = new Map();   // parties fixes des places, camps et gisements, par clé
function fixe(cle, creer) {
  let s = fixes.get(cle);
  if (!s) { if (fixes.size > 500) fixes.clear(); fixes.set(cle, s = creer()); }
  return s;
}
// Nom en petites capitales à empattements, halo ivoire : dessiné une fois par nom, centré, haut du texte à l'ancre.
function legende(nom, grand) {
  const l = nom.length * (grand ? 11 : 9.5) + 14;
  return fixe('nom' + grand + nom, () => figure(1, l, 22, l / 2, 3, 0, c => {
    c.font = (grand ? '700 13px ' : '600 12px ') + 'system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'top';
    c.strokeStyle = '#fff2d6'; c.lineWidth = 3.5; c.strokeText(nom, 0, 0);
    c.fillStyle = ENCRE; c.fillText(nom, 0, 0);
  }));
}

export function rayonPlace(genre, niveau, z) {
  const r = genre === 'cite' ? 34 : genre === 'ville' ? 23 + 2 * niveau : genre === 'fort' ? 17 + 2.5 * niveau : 24;
  return Math.max(14, r * echelle(z));
}

export function dessinerPlace(ctx, x, y, z, { genre, niveau, couleur, nom, remparts, garnison, selection, enCombat, t, groupes }) {
  const e = echelle(z), ton = couleur || NEUTRE, grand = genre === 'cite';
  const s = fixe(genre + niveau + ton + e, () => figure(e, 80, 72, 40, 56, 0, c => (PLACES[genre] || ville)(c, niveau, ton)));
  const gx = Math.round(x - s.ax), gy = Math.round(y - s.ay);
  ctx.save();
  if (selection) anneau(ctx, x, y + 4 * e, rayonPlace(genre, niveau, z) + 5, t);
  ctx.drawImage(s.cv, gx, gy);
  drapeau(ctx, gx + s.ax + s.mat[0] * e + 0.5, gy + s.ay + s.mat[1] * e + 1, (grand ? 13 : 10) * e, (grand ? 8.5 : 6.5) * e, ton, t, niveau);
  if (enCombat) fumee(ctx, x, y - 8 * e, e * 1.3, t);
  if (z >= 0.45 || grand || selection) {   // en vue d'ensemble, seules les cités gardent leur légende
    let yl = Math.round(y + 14 * e + 3);
    if (nom) { const n = legende(nom, grand); ctx.drawImage(n.cv, Math.round(x - n.ax), yl - n.ay); yl += grand ? 17 : 15; }
    // jauge de remparts en laiton, puis soldats de la garnison
    const txt = groupes?'':nombre(garnison || 0);
    ctx.font = '650 11px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    const x0 = Math.round(x - (30 + 5 + ctx.measureText(txt).width) / 2);
    ctx.fillStyle = 'rgba(43,49,56,0.85)'; ctx.fillRect(x0 - 1, yl - 1, 32, 6);
    ctx.fillStyle = LAITON; ctx.fillRect(x0, yl, 30 * Math.min(1, Math.max(0, remparts || 0)), 4);
    if(txt)chiffre(ctx, txt, x0 + 36, yl + 2);
  }
  ctx.restore();
}

export function dessinerVillage(ctx,x,y,z,{niveau,disponible,enCombat,selection,t}){
  const e=echelle(z),s=fixe('village'+niveau+e,()=>figure(e,68,46,32,32,0,c=>village(c,niveau)));
  ctx.save();
  if(selection)anneau(ctx,x,y,30*e,t);
  if(!disponible)ctx.globalAlpha=.68;
  ctx.drawImage(s.cv,Math.round(x-s.ax),Math.round(y-s.ay));
  drapeau(ctx,x+s.mat[0]*e,y+s.mat[1]*e,9*e,6*e,disponible?'#ffebae':'#828880',t,niveau*2);
  if(enCombat)fumee(ctx,x,y-6*e,e*1.2,t);
  const rom=disponible?ROMAINS[niveau]:'…',yl=Math.round(y+10*e+3);
  ctx.font = '700 11px ' + SERIF; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  const wr=ctx.measureText(rom).width+14,x0=x-wr/2;
  pilule(ctx,x0,yl,wr,14);ctx.fillStyle='#734727';ctx.fill();
  ctx.fillStyle='#fff4c2';ctx.fillText(rom,x0+7,yl+7.5);
  ctx.restore();
}

export function dessinerGisement(ctx, x, y, z, { genre, niveau }) {
  const e = echelle(z), s = fixe('gis' + genre + niveau + e, () => figure(e, 34, 20, 17, 13, 0, c => gisement(c, genre, niveau)));
  ctx.save();
  ctx.globalAlpha = z < 0.45 ? 0.45 : 0.9;   // à peine marqué en vue d'ensemble
  ctx.drawImage(s.cv, Math.round(x - s.ax), Math.round(y - s.ay));
  ctx.restore();
}

// ——— Ouvrages de campagne ———
// Parties fixes dessinées une fois par étape de chantier (0 à 3, puis 4 : achevé) et par niveau de dégâts (0 à 2) ;
// chaque dessin rend le sommet du mât où flotte le fanion, ou null.

const TOILE = '#ddd0b0', TERRE = '#94805a', RONDIN = '#7a5e40';
const breche = (degats, k) => { const g = ((k / 3) | 0) % 4; return degats > 0 && (g === 1 || (degats > 1 && g === 3)); };   // pans de palissade abattus

// Pieux plantés le long d'un arc d'ellipse centré en (0, cy) ; tient(k, x) dit si le pieu k est debout.
function palissade(c, rx, ry, cy, a0, a1, tient) {
  c.lineCap = 'butt';
  for (let passe = 0; passe < 2; passe++) {   // un filet d'encre, puis le bois
    c.strokeStyle = passe ? RONDIN : TRAIT; c.lineWidth = passe ? 1.5 : 2.3; c.beginPath();
    for (let a = a0, k = 0; a <= a1; a += 2.3 / rx, k++) {
      const px = Math.cos(a) * rx, py = cy + Math.sin(a) * ry, plus = passe ? 0 : 0.4;
      if (tient(k, px)) { c.moveTo(px, py + 0.5 + plus); c.lineTo(px, py - 5.2 - (k % 3) * 0.5 - plus); }
    }
    c.stroke();
  }
}
function caisse(c, x, bas, l, h) {
  c.beginPath(); c.rect(x - l / 2, bas - h, l, h); plein(c, '#a98a5c', 0.5);
  c.strokeStyle = 'rgba(59,47,36,0.4)'; c.lineWidth = 0.4; c.beginPath(); c.moveTo(x - l / 2, bas - h); c.lineTo(x + l / 2, bas); c.moveTo(x + l / 2, bas - h); c.lineTo(x - l / 2, bas); c.stroke();
}
function tasDeRondins(c, x, bas) {   // vus en bout : trois dessous, deux dessus
  for (let k = 0; k < 5; k++) { c.beginPath(); c.arc(x + (k < 3 ? k - 1 : k - 3.5) * 2.6, bas - 1.3 - (k < 3 ? 0 : 2.3), 1.3, 0, 7); plein(c, '#d9c39a', 0.45); }
}
function tasDeTerre(c, x, bas, l) { c.beginPath(); c.moveTo(x - l / 2, bas); c.quadraticCurveTo(x - l * 0.1, bas - l * 0.8, x + l / 2, bas); c.closePath(); plein(c, '#9b8259', 0.5); }
function murDeRondins(c, x0, x1, bas, rangs) {
  for (let k = 0; k < rangs; k++) {
    const y = bas - k * 2.2;
    c.beginPath(); c.rect(x0, y - 2.2, x1 - x0, 2.2); plein(c, k % 2 ? '#8a6a44' : RONDIN, 0.45);
    for (const x of [x0, x1]) { c.beginPath(); c.arc(x, y - 1.1, 1.1, 0, 7); plein(c, '#d9c39a', 0.4); }
  }
}
function echafaudage(c, x, bas, l, h) {   // perches, écharpes, échelle, planchers
  c.lineCap = 'butt'; c.strokeStyle = BOIS; c.lineWidth = 0.8; c.beginPath();
  for (const px of [x - l / 2, x, x + l / 2]) { c.moveTo(px, bas); c.lineTo(px, bas - h - 1.5); }
  c.moveTo(x - l / 2, bas); c.lineTo(x, bas - h / 2); c.moveTo(x, bas - h / 2); c.lineTo(x + l / 2, bas - h);
  c.moveTo(x + l / 2 + 3.4, bas); c.lineTo(x + l / 2 + 0.8, bas - h / 2); c.moveTo(x + l / 2 + 4.8, bas); c.lineTo(x + l / 2 + 2.2, bas - h / 2);
  c.stroke();
  c.strokeStyle = '#a98a5c'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x - l / 2 - 1, bas - h / 2); c.lineTo(x + l / 2 + 2.6, bas - h / 2); c.moveTo(x - l / 2 - 1, bas - h); c.lineTo(x + l / 2 + 1, bas - h); c.stroke();
}
function mirador(c, x, bas, h, toit) {   // tour de guet en perches
  c.lineCap = 'butt'; c.strokeStyle = BOIS; c.lineWidth = 0.9; c.beginPath();
  c.moveTo(x - 3.4, bas); c.lineTo(x - 2.5, bas - h); c.moveTo(x + 3.4, bas); c.lineTo(x + 2.5, bas - h);
  c.moveTo(x - 3.2, bas - h * 0.2); c.lineTo(x + 2.7, bas - h * 0.75); c.moveTo(x + 3.2, bas - h * 0.2); c.lineTo(x - 2.7, bas - h * 0.75);
  c.moveTo(x - 3.2, bas - h - 3); c.lineTo(x - 3.2, bas - h - 6); c.moveTo(x + 3.2, bas - h - 3); c.lineTo(x + 3.2, bas - h - 6);
  c.stroke();
  c.beginPath(); c.rect(x - 3.8, bas - h - 3, 7.6, 3); plein(c, '#a98a5c', 0.5);
  if (toit) { c.beginPath(); c.moveTo(x - 5, bas - h - 5.8); c.lineTo(x, bas - h - 9.2); c.lineTo(x + 5, bas - h - 5.8); c.closePath(); plein(c, RONDIN, 0.5); }
}
function assise(c, rx, ry, cy, piquete) {   // sol battu ; au début du chantier, l'emprise est tracée au cordeau
  ombreAuSol(c, 1.5, cy + 2, rx + 4, ry + 2);
  c.fillStyle = 'rgba(190,166,118,0.6)'; c.beginPath(); c.ellipse(0, cy, rx, ry, 0, 0, 7); c.fill();
  if (!piquete) return;
  c.setLineDash([1.6, 2.2]); c.strokeStyle = 'rgba(59,47,36,0.6)'; c.lineWidth = 0.6; c.beginPath(); c.ellipse(0, cy, rx - 1.5, ry - 1, 0, 0, 7); c.stroke(); c.setLineDash([]);
}
function brulure(c, x, y, r) {   // sol noirci et débris
  c.fillStyle = 'rgba(48,38,30,0.45)'; c.beginPath(); c.ellipse(x, y, r, r * 0.5, 0, 0, 7); c.fill();
  c.lineCap = 'round'; c.strokeStyle = BOIS; c.lineWidth = 0.9; c.beginPath();
  c.moveTo(x - r * 0.6, y + 0.5); c.lineTo(x - r * 0.1, y - 1.7); c.moveTo(x + r * 0.5, y + 0.6); c.lineTo(x + r * 0.2, y - 1.3); c.moveTo(x - r * 0.2, y + 1); c.lineTo(x + r * 0.7, y - 0.3);
  c.stroke();
}

function avantposte(c, couleur, etape, degats) {   // camp retranché : palissade, tentes, mirador, caisses de vivres, mât
  const fini = etape === 4;
  assise(c, 21, 9.5, 2, etape === 0);
  if (etape > 0) palissade(c, 20, 9, 2, Math.PI, 2 * Math.PI, k => (etape > 1 || k < 16) && !breche(degats, k));   // fond de l'enceinte
  if (!fini) { tasDeRondins(c, -13, 9); tasDeTerre(c, -5, 11, 7); }
  if (fini) mirador(c, -13, 0, 12, degats < 2); else if (etape > 0) echafaudage(c, -12, 0, 8, 11);
  if (etape > 1) tente(c, 1, -0.5, 11, 9, TOILE);
  const hampe = etape > 2 ? mat(c, 8, 1, -20) : null;
  if (etape > 2 && !degats) tente(c, -5, 5.5, 10, 8, TOILE);
  if (degats) brulure(c, -5, 4, 5);
  if (degats > 1) brulure(c, 13, 4.5, 4.5); else { caisse(c, 11.5, 5.5, 4, 3); caisse(c, 15.4, 6, 3.6, 2.8); caisse(c, 13.3, 2.6, 3.4, 2.7); }   // vivres
  if (etape > 2) palissade(c, 20, 9, 2, 0, Math.PI, (k, x) => Math.abs(x) > 3.2 && (fini || Math.abs(x) > 12) && !breche(degats, k + 1));   // devant, la porte au milieu
  return hampe;
}

function bunker(c, couleur, etape, degats) {   // casemate basse : rondins, terre par-dessus, embrasures
  const fini = etape === 4;
  assise(c, 19, 7.5, 3, etape === 0);
  if (!fini) { tasDeRondins(c, -15, 9); tasDeTerre(c, 13, 11.5, 7); }
  if (etape > 0 && !fini) { c.fillStyle = 'rgba(59,47,36,0.4)'; c.beginPath(); c.ellipse(0, 3, 13, 4.5, 0, 0, 7); c.fill(); echafaudage(c, 0, 7, 24, 10); }   // fouille
  if (fini) {   // butte de terre, versant à l'ombre
    c.beginPath(); c.moveTo(-18, 7); c.bezierCurveTo(-14, -9, -6, -9.5, 0, -9.5); c.bezierCurveTo(6, -9.5, 14, -9, 18, 7); c.closePath(); plein(c, '#a29a6e');
    c.fillStyle = 'rgba(59,47,36,0.16)'; c.beginPath(); c.moveTo(2, -9.5); c.bezierCurveTo(8, -9.5, 14, -9, 18, 7); c.lineTo(8, 7); c.closePath(); c.fill();
    if (degats) { c.fillStyle = 'rgba(48,38,30,0.6)'; c.beginPath(); c.moveTo(-14, -1.5); c.lineTo(-10.5, -6.5); c.lineTo(-7, -4); c.lineTo(-9, 0.5); c.lineTo(-13, 2); c.closePath(); c.fill(); }
    if (degats > 1) { c.beginPath(); c.moveTo(5, -8); c.lineTo(11, -6); c.lineTo(12.5, -1); c.lineTo(7, -3.5); c.closePath(); c.fill(); }
  }
  if (etape > 0) murDeRondins(c, -10, 10, 7, etape === 1 ? 1 : etape === 2 ? 2 : degats > 1 ? 3 : 4);
  if (etape === 3) for (let x = -9; x <= 9; x += 3) { c.beginPath(); c.arc(x, -2.9, 1.1, 0, 7); plein(c, '#d9c39a', 0.4); }   // rondins du toit, vus en bout
  if (etape > 2) { c.fillStyle = ENCRE; for (const x of [-7.4, -1.7, 4]) c.fillRect(x, 0.9, 3.4, 1.4); }   // embrasures
  if (fini && !degats) for (let x = -9.5; x <= 9.6; x += 2.7) { c.beginPath(); c.ellipse(x, -2.5, 1.5, 1, 0, 0, 7); plein(c, '#cdbf9a', 0.4); }   // sacs de terre
  if (degats) brulure(c, -13, 8, 4);
  return fini ? mat(c, 13, -1.5, -15) : null;
}

function redoute(c, couleur, etape, degats) {   // redoute au milieu d'une section : talus rond, palissade, blockhaus de rondins
  const fini = etape === 4;
  assise(c, 15, 7.5, 2, etape === 0);
  if (!fini) { tasDeRondins(c, -12, 10.5); tasDeTerre(c, 11, 11, 7); }
  if (etape > 0) {
    c.beginPath(); c.ellipse(0, 2, 13, 6.5, 0, 0, 7); plein(c, TERRE);
    c.beginPath(); c.ellipse(0, 1.2, 9.5, 4.3, 0, 0, 7); plein(c, '#c9b88c', 0.5);
  }
  if (etape > 2) palissade(c, 11.5, 5.4, 1.4, Math.PI, 2 * Math.PI, k => !breche(degats, k));
  if (etape > 1 && !fini) echafaudage(c, 0, 3.5, 13, 11);
  if (etape > 1) murDeRondins(c, -4.5, 4.5, 3.5, etape === 2 ? 2 : 4);
  if (etape > 2) { c.fillStyle = ENCRE; c.fillRect(-1.7, -2.7, 3.4, 1.3); }
  const toit = fini && degats < 2;
  if (toit) {
    c.beginPath(); c.moveTo(-6.2, -5.3); c.lineTo(0, -10.5); c.lineTo(6.2, -5.3); c.closePath(); plein(c, '#6b5540', 0.6);
    c.fillStyle = 'rgba(59,47,36,0.25)'; c.beginPath(); c.moveTo(0.4, -5.3); c.lineTo(0, -10.5); c.lineTo(6.2, -5.3); c.closePath(); c.fill();
  }
  const hampe = fini ? mat(c, 0, toit ? -10 : -5.3, -21) : null;
  if (degats) brulure(c, 6.5, 3, 4);
  if (fini) palissade(c, 11.5, 5.4, 1.4, 0, Math.PI, (k, x) => Math.abs(x) > 2.6 && !breche(degats, k + 1));
  return hampe;
}

function griser(c) {   // chantier arrêté : la figure garde ses formes et perd ses couleurs
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-atop';
  c.fillStyle = 'rgba(158,154,146,0.6)'; c.fillRect(0, 0, c.canvas.width, c.canvas.height);
}

const BRECHES = [0.24, 0.71, 0.45, 0.9, 0.08];   // où une section cède, dans cet ordre, le long du segment (de 0 à 1)

// Muraille de campagne d'une section, du centre (x, y) vers ses deux bouts (u : direction, d : demi-longueur en pixels).
// Dessinée à chaque image, car sa longueur à l'écran change avec le zoom. part : portion bâtie, de 0 à 1.
function muraille(ctx, x, y, e, ux, uy, d, part, chantier, tenue, fige, selection, t) {
  ctx.lineCap = 'round';
  if (selection) {   // anneau laiton allongé autour du segment
    const r = 10 * e + 5, k = 0.5 + 0.5 * Math.sin(t * 4.5), an = Math.atan2(uy, ux);
    ctx.beginPath(); ctx.arc(x + ux * d, y + uy * d, r, an - Math.PI / 2, an + Math.PI / 2); ctx.arc(x - ux * d, y - uy * d, r, an + Math.PI / 2, an + Math.PI * 1.5); ctx.closePath();
    ctx.strokeStyle = 'rgba(43,49,56,0.5)'; ctx.lineWidth = 4.6; ctx.stroke();
    ctx.globalAlpha = 0.7 + 0.3 * k; ctx.strokeStyle = LAITON; ctx.lineWidth = 2.6; ctx.stroke(); ctx.globalAlpha = 1;
  }
  if (chantier) {   // tracé au cordeau, sur toute la longueur prévue
    ctx.setLineDash([3, 4]); ctx.strokeStyle = 'rgba(59,47,36,0.55)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(x - ux * d, y - uy * d); ctx.lineTo(x + ux * d, y + uy * d); ctx.stroke(); ctx.setLineDash([]);
  }
  const a = d * part;
  if (a < 2) return;
  const x0 = x - ux * a, y0 = y - uy * a, x1 = x + ux * a, y1 = y + uy * a;
  // talus : ombre au pied, terre, crête éclairée
  ctx.beginPath(); ctx.moveTo(x0, y0 + 2.6 * e); ctx.lineTo(x1, y1 + 2.6 * e); ctx.strokeStyle = 'rgba(59,47,36,0.22)'; ctx.lineWidth = 8 * e; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
  ctx.strokeStyle = TRAIT; ctx.lineWidth = 7 * e + 1.6; ctx.stroke();
  ctx.strokeStyle = fige ? '#9a958a' : TERRE; ctx.lineWidth = 7 * e; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x0, y0 - 1.7 * e); ctx.lineTo(x1, y1 - 1.7 * e); ctx.strokeStyle = fige ? '#b5b0a5' : '#bca878'; ctx.lineWidth = 2.4 * e; ctx.stroke();
  // palissade : pendant le chantier elle suit le talus avec retard ; une section abîmée en perd des pans entiers
  const ap = chantier ? d * Math.max(0, 2 * part - 1) : d, pas = 3.2 * e, nb = (ap / pas) | 0;
  const trous = chantier ? 0 : Math.min(5, Math.ceil((1 - tenue) * 5)), demi = 5 * e / (2 * d);
  ctx.lineCap = 'butt';
  for (let passe = 0; passe < 2; passe++) {   // un filet d'encre, puis le bois
    ctx.beginPath();
    for (let i = -nb; i <= nb; i++) {
      const f = 0.5 + i * pas / (2 * d), plus = passe ? 0 : 0.5;
      let debout = true;
      for (let k = 0; k < trous; k++) if (Math.abs(f - BRECHES[k]) < demi) debout = false;
      if (!debout) continue;
      const px = x + ux * i * pas, py = y + uy * i * pas - 1.5 * e;
      ctx.moveTo(px, py + plus); ctx.lineTo(px, py - (6 + (i & 1) * 0.7) * e - plus);
    }
    ctx.strokeStyle = passe ? (fige ? '#8f8a80' : RONDIN) : TRAIT; ctx.lineWidth = 1.6 * e + (passe ? 0 : 1.2); ctx.stroke();
  }
  for (let k = 0; k < trous; k++) {   // brèches : terre éboulée et noircie
    const s = 2 * BRECHES[k] - 1;
    ctx.fillStyle = 'rgba(48,38,30,0.5)'; ctx.beginPath(); ctx.ellipse(x + ux * s * d, y + uy * s * d + e, 5.5 * e, 3.6 * e, 0, 0, 7); ctx.fill();
  }
  if (trous > 2) fumee(ctx, x + ux * (2 * BRECHES[0] - 1) * d, y + uy * (2 * BRECHES[0] - 1) * d - 3 * e, e * 0.7, t, false);
  if (!chantier) for (let s = -1; s <= 1; s += 2) {   // un poste de rondins à chaque bout
    const px = x + s * ux * d, py = y + s * uy * d;
    ctx.fillStyle = RONDIN; ctx.fillRect(px - 2.6 * e, py - 8 * e, 5.2 * e, 9.5 * e);
    ctx.strokeStyle = TRAIT; ctx.lineWidth = 1; ctx.strokeRect(px - 2.6 * e, py - 8 * e, 5.2 * e, 9.5 * e);
    ctx.fillStyle = '#a98a5c'; ctx.fillRect(px - 3.4 * e, py - 9.6 * e, 6.8 * e, 2 * e);
  }
}

function alerte(ctx, x, y, t) {   // triangle rouge sombre qui bat : un ennemi vise l'ouvrage ou s'en approche
  const k = 0.5 + 0.5 * Math.sin(t * 6), r = 8.5 + 1.5 * k;
  ctx.globalAlpha = 0.72 + 0.28 * k; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.95, y + r * 0.62); ctx.lineTo(x - r * 0.95, y + r * 0.62); ctx.closePath();
  ctx.fillStyle = '#8a2f22'; ctx.fill(); ctx.strokeStyle = IVOIRE; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = IVOIRE; ctx.fillRect(x - 0.9, y - r * 0.42, 1.8, r * 0.52); ctx.fillRect(x - 0.9, y + r * 0.24, 1.8, 1.8);
  ctx.globalAlpha = 1;
}

const OUVRAGES = { avantposte, bunker, section: redoute };

// Pour une section, le rayon est celui de la redoute centrale ; la muraille elle-même suit le segment.
export function rayonOuvrage(genre, z) {
  return Math.max(14, (genre === 'avantposte' ? 24 : genre === 'bunker' ? 21 : 17) * echelle(z));
}

// progres : de 0 à 1 pendant le chantier, null une fois l'ouvrage achevé ; solidite : part restante, de 0 à 1.
export function dessinerOuvrage(ctx, x, y, z, { genre, couleur, angle, longueur, progres, solidite, actif, menace, selection, t }) {
  const e = echelle(z), ton = couleur || NEUTRE, chantier = progres != null, part = chantier ? Math.min(1, Math.max(0, progres)) : 1;
  const tenue = solidite == null ? 1 : Math.min(1, Math.max(0, solidite)), fige = chantier && !actif;
  const etape = chantier ? Math.min(3, (part * 4) | 0) : 4, degats = chantier || tenue >= 0.67 ? 0 : tenue >= 0.34 ? 1 : 2;
  const section = genre === 'section', ux = section ? Math.cos(angle || 0) : 1, uy = section ? Math.sin(angle || 0) : 0, d = section ? (longueur || 0) / 2 : 0;
  ctx.save();
  if (section) muraille(ctx, x, y, e, ux, uy, d, part, chantier, tenue, fige, selection, t);
  else if (selection) anneau(ctx, x, y + 3 * e, rayonOuvrage(genre, z) + 4, t);
  const s = fixe('ouv' + genre + ton + e + etape + degats + fige, () => figure(e, 64, 46, 32, 29, 0, c => { const m = (OUVRAGES[genre] || avantposte)(c, ton, etape, degats); if (fige) griser(c); return m; }));
  const gx = Math.round(x - s.ax), gy = Math.round(y - s.ay);
  ctx.drawImage(s.cv, gx, gy);
  if (s.mat) drapeau(ctx, gx + s.ax + s.mat[0] * e + 0.5, gy + s.ay + s.mat[1] * e + 1, 10 * e, 6.5 * e, fige ? NEUTRE : ton, t, 1);
  if (chantier) {
    if (actif) {   // ouvriers à la tâche (aux deux bouts du mur pour une section, et devant l'ouvrage) et poussière
      
      for (let k = 0; k < 3; k++) {
        const cote = k === 2 ? 0 : k ? 1 : -1, wx = x + (section ? cote * ux * d * part : cote * 18 * e) + (k === 2 ? 3 * e : 0), wy = y + (section ? cote * uy * d * part : 0) + (k === 2 ? 14 : 9) * e;
        const pose = 2 + (((t * 2.6 + k * 0.7) | 0) & 1), f = fixe('genie'+k+ton+pose+e,()=>figure(e,12,18,3.5,16.8,k===1,c=>ingenieur(c,ton,pose,k===1))), q = (t * 0.8 + k * 0.33) % 1;
        ctx.globalAlpha = 0.34 * (1 - q); ctx.fillStyle = '#d8c7a4';
        ctx.beginPath(); ctx.arc(wx + (k === 1 ? -5 : 5) * e, wy - (1 + q * 7) * e, (1.6 + q * 3.2) * e, 0, 7); ctx.fill();
        ctx.globalAlpha = 1;
        ctx.drawImage(f.cv, Math.round(wx - f.ax), Math.round(wy - f.ay));
      }
    }
    const jx = Math.round(x - 15), jy = Math.round(y + 17 * e + 3);   // jauge d'avancement
    ctx.fillStyle = 'rgba(43,49,56,0.85)'; ctx.fillRect(jx - 1, jy - 1, 32, 6);
    ctx.fillStyle = fige ? '#9a958a' : LAITON; ctx.fillRect(jx, jy, 30 * part, 4);
  } else if (degats) fumee(ctx, x + 4 * e, y - 5 * e, e * 0.7, t, false);
  if (menace) alerte(ctx, x + 21 * e, y - 22 * e, t);
  ctx.restore();
}

// ——— Route et combat ———

export function dessinerRoute(ctx, points, { couleur, t, texte }) {
  const n = points.length;
  if (n < 2) return;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < n - 1; i++) ctx.quadraticCurveTo(points[i][0], points[i][1], (points[i][0] + points[i + 1][0]) / 2, (points[i][1] + points[i + 1][1]) / 2);
  ctx.lineTo(points[n - 1][0], points[n - 1][1]);
  ctx.setLineDash([7, 7]); ctx.lineDashOffset = -(t * 16) % 14;   // le pointillé défile vers l'arrivée
  ctx.strokeStyle = '#172c34df'; ctx.lineWidth = 5.2; ctx.stroke();
  ctx.strokeStyle = couleur; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.setLineDash([]);
  const ax = points[n - 1][0], ay = points[n - 1][1], d = Math.hypot(ax - points[n - 2][0], ay - points[n - 2][1]) || 1, ux = (ax - points[n - 2][0]) / d, uy = (ay - points[n - 2][1]) / d;
  ctx.beginPath(); ctx.moveTo(ax + ux * 5, ay + uy * 5); ctx.lineTo(ax - ux * 7 - uy * 6, ay - uy * 7 + ux * 6); ctx.lineTo(ax - ux * 3.5, ay - uy * 3.5); ctx.lineTo(ax - ux * 7 + uy * 6, ay - uy * 7 - ux * 6); ctx.closePath();
  ctx.fillStyle = couleur; ctx.fill(); ctx.strokeStyle = 'rgba(43,49,56,0.85)'; ctx.lineWidth = 1.4; ctx.stroke();
  if (texte) cartouche(ctx, ax, ay - 30, texte, null);
  ctx.restore();
}

export function dessinerCombat(ctx, x, y, z, { t }) {
  const e = echelle(z), cy = y - 20 * e, choc = Math.sin(t * 9) * 0.07;
  ctx.save();
  fumee(ctx, x, y - 2 * e, e * 1.25, t);
  ctx.beginPath(); ctx.arc(x, cy, 12 * e, 0, 7); ctx.fillStyle = 'rgba(43,49,56,0.86)'; ctx.fill(); ctx.strokeStyle = LAITON; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.lineCap = 'round';
  for (const s of [-1, 1]) {   // épées croisées, qui s'entrechoquent
    ctx.save(); ctx.translate(x, cy + 1.5 * e); ctx.rotate(s * (0.66 + choc));
    ctx.strokeStyle = '#e6e8e4'; ctx.lineWidth = 1.9 * e; ctx.beginPath(); ctx.moveTo(0, 4.5 * e); ctx.lineTo(0, -9.5 * e); ctx.stroke();
    ctx.strokeStyle = LAITON; ctx.lineWidth = 1.7 * e; ctx.beginPath(); ctx.moveTo(-2.8 * e, 4.5 * e); ctx.lineTo(2.8 * e, 4.5 * e); ctx.moveTo(0, 4.5 * e); ctx.lineTo(0, 8 * e); ctx.stroke();
    ctx.restore();
  }
  const n = (t * 10) | 0;
  if (n % 3 === 0) {   // éclats au croisement des lames
    ctx.strokeStyle = '#fff6d8'; ctx.lineWidth = 1.1; ctx.beginPath();
    for (let k = 0; k < 5; k++) { const a = k * 1.257 + n, r0 = 2 * e, r1 = (4.5 + (n * 3 + k) % 3) * e; ctx.moveTo(x + Math.cos(a) * r0, cy - 1.5 * e + Math.sin(a) * r0); ctx.lineTo(x + Math.cos(a) * r1, cy - 1.5 * e + Math.sin(a) * r1); }
    ctx.stroke();
  }
  ctx.restore();
}

