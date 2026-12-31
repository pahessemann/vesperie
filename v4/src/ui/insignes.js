// Pictogrammes du poste de commandement, tracés sur une grille de 24.
const chemins = {
  cite:'M2 21H22M4 21V9H9M9 21V4H16V21M16 12H21V21M12.5 4V1.6M12 8h1m-1 4h1m-1 4h1M6.5 13v.1m0 3v.1M18.5 16v.1',
  marine:'M12 8v13M9 5a3 3 0 1 1 6 0 3 3 0 0 1-6 0ZM6 10h12M2 14q2 6 10 8 8-2 10-8M2 18v-4h4m12 0h4v4',
  armee:'M3 15l9-5 9 5M3 21l9-5 9 5M3 9l9-5 9 5',
  monde:'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3V5Zm7-3v17m6-14v17',
  journal:'M5 5a2 2 0 0 1 2-2h13v15H7a2 2 0 0 0 0 4h13M5 5v15m4-13h7m-7 4h5',
  menu:'M4 6h16M4 12h16M4 18h16',fermer:'M6 6l12 12M6 18 18 6',
  plus:'M4 12h16M12 4v16',moins:'M4 12h16',
  cible:'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M12 1v6m0 10v6M1 12h6m10 0h6M11 12h2',
  fleche:'M3 12h17m-7-7 7 7-7 7',ouvrir:'M5 15l7-7 7 7',replier:'M5 9l7 7 7-7',
  importer:'M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6',
  temps:'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M12 6v6l4 2',
  former:'M12 21v-8M3 10a9 8 0 0 1 18 0l1 3H2Zm2 3v4l4 3v-4m10-3v4l-4 3v-4M12 3v5',
  bouclier:'M12 2 3 5v6q0 7 9 11 9-4 9-11V5L12 2ZM8 12l3 3 5-6',
  marche:'M21 3 3 10l8 3 3 8 7-18Zm0 0L11 13',
  drapeau:'M5 22V3m0 1c6-5 9 4 16 0v10c-7 4-10-5-16 0',
  construction:'M4 4q8-4 13 1l4 4-4 4-4-4-3 1-3-4ZM10 10 2 19l3 3 8-11',
  combat:'M3 2l4 1 13 16-2 2L4 6 3 2Zm11 15 5-5M21 2l-4 1-4 5m7-2-4 5M9 17l-4 4-2-2 4-5m-3-2 6 6',
  valider:'M4 12l5 5L20 6', retour:'M9 5l-7 7 7 7M3 12h12q6 0 6 7',
  depot:'M3 19V8l9-5 9 5v11H3Zm4 0v-8h10v8M7 15h10',
  camions:'M2 17V5h12v12H9m5-9h4l4 5v4h-1M4 17a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0m12 0a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M14 13h8',
  alert:'M12 2 1 21h22L12 2Zm0 7v5m0 3v.4',
};
const stocks = {
  ble:'<path fill="#f3c362" d="M12 0q6 6 0 10-6-5 0-10ZM3 5q8 1 8 8-7 0-8-8Zm18 0q-8 1-8 8 7 0 8-8ZM3 12q8 1 8 8-7 0-8-8Zm18 0q-8 1-8 8 7 0 8-8ZM11 9h2v15h-2Z"/>',
  bois:'<path fill="#b67647" d="M1 10 13 2q6-1 6 6L7 17ZM8 15 19 8q5 0 5 6L12 22Z"/><path fill="#ecac6c" d="M2 9 14 2l3 1-12 8zm7 5L20 8l2 1-10 7Z"/><g stroke="#80442c" fill="#ffcf90"><circle cx="5" cy="13" r="4"/><circle cx="11" cy="18" r="4"/></g>',
  fer:'<path fill="#819cae" d="m1 16 4-9 10-5 7 4 1 10-8 6Z"/><path fill="#d2e3ed" d="M1 16 5 7l7 4 3 11Zm4-9 10-5 7 4-10 5Z"/><path fill="#596b86" d="m15 22 3-9 4-7 1 10Z"/>',
  or:'<g stroke="#ac6821" fill="#e1a132"><rect x="2" y="12" width="17" height="9" rx="4"/><rect x="5" y="6" width="17" height="10" rx="4"/><ellipse cx="13.5" cy="7" rx="8.5" ry="4.3" fill="#ffdc72"/></g><path fill="#fff1b1" d="m13 4 4 3-4 2-4-2Z"/>',
};
export function icone(nom) {
  const contenu = stocks[nom] || '<path d="'+chemins[nom]+'" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>';
  return '<svg class="icone" viewBox="0 0 24 24" aria-hidden="true">'+contenu+'</svg>';
}
// Blasons des royaumes : même écu d'or en couches, émail à la couleur du royaume, un meuble par royaume.
const ECU = 'M32 3Q45 9 58 8V36C58 52 46 63 32 69C18 63 6 52 6 36V8Q19 9 32 3Z';
const DEMI = 'M32 3Q19 9 6 8V36C6 52 18 63 32 69Z';   // moitié gauche, pour éclairer un côté et ombrer l'autre
const ENCRE = '#3b2f24';

// Étoile à n branches, de rayons R (pointes) et r (creux).
const etoile = (x, y, n, R, r) => {
  let s = '';
  for (let i = 0; i < 2 * n; i++) {
    const a = i * Math.PI / n, q = i % 2 ? r : R;
    s += (i ? 'L' : 'M') + (x + q * Math.sin(a)).toFixed(1) + ' ' + (y - q * Math.cos(a)).toFixed(1);
  }
  return s + 'Z';
};

// [silhouette, détails à l'encre] : tour, soleil, chêne, épée, croissant à l'étoile.
const MEUBLES = {
  r1: ['M21 52L23 31H20V20H24.5V24H29V20H35V24H39.5V20H44V31H41L43 52Z', 'M29 52V45a3 3 0 0 1 6 0V52ZM31 34h2v5h-2Z'],
  r2: [etoile(32, 36, 8, 17, 9.5), 'M27.5 36a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0-9 0Z'],
  r3: ['M30 53Q31 47 30 42Q23 44 19.5 39Q16 33 21 29Q20 22 27 21Q31 16 37 20Q44 20 44 27Q49 32 45 38Q41 44 34 42Q33 47 35 53Q38 54 39 55H25Q27 54 30 53Z', 'M32 41V30M32 36l-5-4M32 33l5-5'],
  r4: ['M32 15L36 22V40H42Q44.5 40 44.5 42T42 44H34.5V50Q37 51 37 53T32 55.5T27 53T29.5 50V44H22Q19.5 44 19.5 42T22 40H28V22Z', 'M32 23V38'],
  r5: ['M40 25A14 14 0 1 0 40 49A12 12 0 0 1 40 25Z' + etoile(39.5, 37, 5, 6.5, 2.7), ''],
};

// Une couche de l'écu, réduite autour de son centre ; kx négatif : moitié droite.
const couche = (d, kx, ky, attributs) =>
  `<path d="${d}" transform="translate(32 36) scale(${kx} ${ky}) translate(-32 -36)" ${attributs}/>`;

export function blason(id, couleur) {
  const email = /^#[0-9a-f]{3,8}$/i.test(couleur) ? couleur : '#8a8478';
  const [forme, details] = MEUBLES[id] || MEUBLES.r1;
  return '<svg viewBox="0 0 64 72" class="blason" aria-hidden="true">'
    + `<path d="${ECU}" transform="translate(0 2)" opacity=".3"/>`
    + couche(ECU, 1, 1, 'fill="#6e5119"')
    + couche(ECU, 0.93, 0.93, 'fill="#d9b150"')
    + couche(DEMI, 0.93, 0.93, 'fill="#fff" opacity=".25"')
    + couche(ECU, 0.85, 0.85, 'fill="#f6e3a1"')
    + couche(ECU, 0.82, 0.82, 'fill="#8a6522"')
    + couche(ECU, 0.77, 0.77, `fill="${email}"`)
    + couche(DEMI, 0.77, 0.77, 'fill="#fff" opacity=".16"')
    + couche(DEMI, -0.77, 0.77, 'fill="#000" opacity=".14"')
    + `<path d="${forme}" transform="translate(1.2 1.8)" opacity=".35"/>`
    + `<path d="${forme}" fill="#f6ecd2" stroke="${ENCRE}" stroke-width="1.3" stroke-linejoin="round"/>`
    + `<path d="${details}" fill="${ENCRE}" stroke="${ENCRE}" stroke-linecap="round"/>`
    + '</svg>';
}
