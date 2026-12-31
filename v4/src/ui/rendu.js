// Compose chaque image de la carte, du terrain aux pertes qui s'envolent.
import { terrainEn } from '../moteur/chemins.js';
import { positionMer, routeMer } from '../moteur/marine.js';
import { navire } from './navires.js';
import { dessinerEdifices, dessinerVoies } from './amenagements.js';
import { OUVRAGES } from '../moteur/regles.js';
import { MONDE } from '../moteur/monde.js';
import { voilePara, forme, soldat } from './soldats.js';
import { PLACES, ROYAUMES, effectif, travailleurs, rempartsMax, blocageRestant, protegee } from '../moteur/etat.js';
import { ravitaillee } from '../moteur/marches.js';
import { peindreTerrain, peindreTerritoires, peindreMiniCarte } from './terrain.js';
import { dessinerPlace, dessinerVillage, dessinerGisement, dessinerArmee, dessinerRoute, dessinerCombat, dessinerOuvrage, rayonPlace } from './sprites.js';
import { vue, versEcran, visible, borner, centrer } from './vue.js';
import { ui, existe, combatDe, mouvementDe, positionDe, positionVue, pasAvantArrivee, restant, armeeChoisie, menacesDe, chantierEnCours } from './jeu.js';
import { fmtDuree, fmtNombre } from './texte.js';

const POLICE = '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';
const DIRECTION_ENNEMIE = 90;  // longueur montrée de la route d'une armée ennemie, en unités de carte
const DUREE_PERTE = 1.8;
const MINI = { largeur: 264, hauteur: 165 };

let terrain, mini, couleurMer, renduCel;
let teintes, peintes = '', peintesA = -1;

const miniCarte = () => (mini ??= peindreMiniCarte(MINI.largeur * 2, MINI.hauteur * 2));

// Quelques secondes de peinture au premier appel, rien ensuite.
export function preparerCarte() {
  peintes = '';
  if (terrain && renduCel===ui.cel) return;
  terrain = peindreTerrain(ui.cel);
  renduCel=ui.cel;
  miniCarte();
  const goutte = document.createElement('canvas');
  goutte.width = goutte.height = 1;
  const ctx = goutte.getContext('2d');
  ctx.drawImage(terrain, 0, 0, 1, 1, 0, 0, 1, 1);
  couleurMer = `rgb(${[...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)].join(' ')})`;
}

const couleurDe = royaume => (royaume ? ROYAUMES[royaume].couleur : null);

function actualiserTeintes(t) {
  const proprios = Object.fromEntries(MONDE.territoires.map(z => [z.id, ui.state.places[z.place].proprio]));
  const cle = Object.values(proprios).join();
  // Pendant un rattrapage les prises s'enchaînent : deux peintures par seconde au plus.
  if (cle === peintes || (peintes && t - peintesA < 0.5)) return;
  teintes = peindreTerritoires(proprios);
  peintes = cle;
  peintesA = t;
}

// Dimensionne le canvas en pixels réels et rend un contexte en pixels d'écran.
function preparerContexte(canvas, largeur, hauteur) {
  const densite = Math.min(2, window.devicePixelRatio || 1);
  const l = Math.round(largeur * densite), h = Math.round(hauteur * densite);
  if (canvas.width !== l || canvas.height !== h) Object.assign(canvas, { width: l, height: h });
  const ctx = canvas.getContext('2d');
  ctx.setTransform(densite, 0, 0, densite, 0, 0);
  ctx.imageSmoothingQuality = 'high';
  return ctx;
}

// Recopie la part de l'image qui se trouve dans la vue.
function recopier(ctx, image) {
  const demiL = vue.largeur / 2 / vue.z, demiH = vue.hauteur / 2 / vue.z;
  const x0 = Math.max(0, vue.x - demiL), x1 = Math.min(MONDE.largeur, vue.x + demiL);
  const y0 = Math.max(0, vue.y - demiH), y1 = Math.min(MONDE.hauteur, vue.y + demiH);
  const kx = image.width / MONDE.largeur, ky = image.height / MONDE.hauteur;
  ctx.drawImage(image, x0 * kx, y0 * ky, (x1 - x0) * kx, (y1 - y0) * ky,
    ...versEcran(x0, y0), (x1 - x0) * vue.z, (y1 - y0) * vue.z);
}

const ecart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function tronquer(points, longueur) {
  const garde = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const pas = ecart(a, b);
    if (pas >= longueur) {
      const k = longueur / pas;
      return [...garde, [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]];
    }
    garde.push(b);
    longueur -= pas;
  }
  return garde;
}

const aEcran = points => points.map(([x, y]) => versEcran(x, y));

function tracerChemin(ctx, points, couleur) {
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  for (const [style, largeur, alpha] of [['#2b2620', 5, 0.35], [couleur, 2.5, 0.9]]) {
    Object.assign(ctx, { strokeStyle: style, lineWidth: largeur, globalAlpha: alpha });
    ctx.stroke();
  }
  ctx.restore();
}

function tracerRoutes(ctx, armees, t) {
  for (const { m, p } of armees) {
    const mien = m.royaume === ui.state.joueur;
    // Un ordre donné se voit aussitôt, même si l'armée ne part ou ne rompt le combat qu'au pas suivant.
    if (!m.route.length || (m.combat && !mien) || (!mien && !visible(...p))) continue;
    const couleur = couleurDe(m.royaume);
    const points = [p, ...(ecart(p, [m.x, m.y]) > 0.5 ? [[m.x, m.y]] : []), ...m.route];
    const choisie = mien && ui.selection?.genre === 'marche' && ui.selection.id === m.id;
    if (choisie) {
      const { trace } = mouvementDe(m);
      const arrivee = pasAvantArrivee(m);
      if (trace.length) tracerChemin(ctx, aEcran([...trace, p]), couleur);
      dessinerRoute(ctx, aEcran(points), { couleur:'#82ffdf', t, texte: arrivee === null ? undefined : fmtDuree(restant(arrivee)) });
      continue;
    }
    ctx.save();
    ctx.globalAlpha = 0.45;
    dessinerRoute(ctx, aEcran(mien ? points : tronquer(points, DIRECTION_ENNEMIE)), { couleur, t });
    ctx.restore();
  }
  if (ui.vise?.points) dessinerRoute(ctx, aEcran(ui.vise.points), { couleur:'#ffce73', t });
}

// Le cap tourne en douceur vers la direction de marche, ou vers l'adversaire pendant un combat.
function orienter(m, p, dt) {
  const mv = mouvementDe(m);
  const combat = m.combat && ui.state.combats[m.combat];
  const but = combat ? [combat.x, combat.y] : mv.x !== m.x || mv.y !== m.y ? [m.x, m.y] : m.route[0];
  const depart = combat ? p : but === m.route[0] ? [m.x, m.y] : [mv.x, mv.y];
  if (but && ecart(but, depart) > 0.5) {
    const vise = Math.atan2(but[1] - depart[1], but[0] - depart[0]);
    const tour = mv.cap === null ? 0 : vise - mv.cap;
    mv.cap = mv.cap === null ? vise : mv.cap + Math.atan2(Math.sin(tour), Math.cos(tour)) * Math.min(1, dt * 8);
  }
  return mv.cap ?? 0;
}

function ecrire(ctx, texte, x, y, textAlign = 'left') {
  Object.assign(ctx, { font: `bold 12px ${POLICE}`, textAlign, lineJoin: 'round', lineWidth: 3, strokeStyle: '#2b2620', fillStyle: '#efe6d0' });
  ctx.strokeText(texte, x, y);
  ctx.fillText(texte, x, y);
}

/* Petits signes d'état à droite d'une place, chacun sur une pastille d'ardoise */

const SIGNES = {
  // Garnison bloquée le temps de rétablir l'ordre.
  cadenas(ctx, x, y) {
    ctx.fillRect(x - 4, y - 1, 8, 6);
    ctx.arc(x, y - 1, 2.8, Math.PI, 0);
    ctx.stroke();
  },
  // Échafaudage d'un chantier de fortification.
  chantier(ctx, x, y) {
    for (const dx of [-4, 4]) { ctx.moveTo(x + dx, y - 5); ctx.lineTo(x + dx, y + 5); }
    for (const dy of [-2, 3]) { ctx.moveTo(x - 6, y + dy); ctx.lineTo(x + 6, y + dy); }
    ctx.moveTo(x - 4, y + 3);
    ctx.lineTo(x + 4, y - 2);
    ctx.stroke();
  },
  // Place protégée par la trêve d'absence.
  bouclier(ctx, x, y) {
    ctx.moveTo(x - 5, y - 5);
    ctx.lineTo(x + 5, y - 5);
    ctx.lineTo(x + 5, y);
    ctx.quadraticCurveTo(x + 4, y + 5, x, y + 6.5);
    ctx.quadraticCurveTo(x - 4, y + 5, x - 5, y);
    ctx.closePath();
    ctx.fill();
  },
};

function reflets(ctx,t){
  if(vue.z<.3)return;
  const pas=96;
  ctx.save();ctx.lineCap='round';ctx.lineWidth=1.5;
  for(let i=Math.floor((vue.x-vue.largeur/(2*vue.z))/pas)-1;i*pas<vue.x+vue.largeur/(2*vue.z)+pas;i++){
    for(let j=Math.floor((vue.y-vue.hauteur/(2*vue.z))/pas)-1;j*pas<vue.y+vue.hauteur/(2*vue.z)+pas;j++){
      const n=i*313+j*179,x=i*pas+38*Math.sin(n)+6*Math.cos(t+n),y=j*pas+33*Math.cos(n*4);
      if(terrainEn(x,y)!=='m'||terrainEn(x-24,y)!=='m'||terrainEn(x+24,y)!=='m')continue;
      const [a,b]=versEcran(x,y);
      ctx.strokeStyle='#c2fbf8';ctx.globalAlpha=.21+.13*Math.cos(n+t*1.1);
      ctx.beginPath();ctx.moveTo(a-9,b);ctx.quadraticCurveTo(a-2,b-2,a+7,b);
      ctx.moveTo(a+4,b+4);ctx.lineTo(a+11,b+4);ctx.stroke();
    }
  }
  ctx.restore();
}

function dessinerMarine(ctx,s,t){
  const presents=[];
  for(const c of Object.values(s.convois)){
    const mien=c.royaume===s.joueur,p=positionMer(c,s.pas+ui.fraction);
    const ton=couleurDe(c.royaume);
    if(mien){
      ctx.save();ctx.beginPath();
      for(const q of routeMer(c.place,c.destination))ctx.lineTo(...versEcran(...q));
      ctx.strokeStyle='#fff9cebf';ctx.lineWidth=2;ctx.setLineDash([6,7]);ctx.stroke();ctx.restore();
    }
    if(!visible(p.x,p.y))continue;
    let [x,y]=versEcran(p.x,p.y);
    while(presents.some(([a,b])=>Math.abs(a-x)<56&&Math.abs(b-y)<32))y+=35;
    presents.push([x,y]);
    const k=Math.max(.22,Math.min(.5,vue.z*.34));
    ctx.save();ctx.translate(x,y);
    ctx.scale(k*p.sens,k);navire(ctx,c.mission==='course'?'corsaire':'cargo',ton,t);
    if(c.escorte){ctx.translate(-50,45);ctx.scale(.74,.74);navire(ctx,'croiseur',ton,t);}
    ctx.restore();
    if(mien||vue.z>.55){
      ctx.save();ctx.font='bold 11px system-ui';ctx.textAlign='center';ctx.lineWidth=3;ctx.strokeStyle='#102431';ctx.fillStyle=mien?'#fff5b4':'#fff';
      const titre=(mien?'':ROYAUMES[c.royaume].court+' · ')+(c.mission==='course'?'Corsaire':c.troupes?'Transport':'Cargo');
      ctx.strokeText(titre,x,y-70*k-4);ctx.fillText(titre,x,y-70*k-4);ctx.restore();
    }
  }
}

function dessinerVols(ctx,s,t){
  for(const v of Object.values(s.vols||{})){
    const a=PLACES[v.place], b=PLACES[v.cible.id];
    const k=Math.min(1,(s.pas-v.debut+ui.fraction)/(v.fin-v.debut));
    const u=Math.min(1,k/.8),h=1-Math.max(0,k-.8)/.2;
    const [x,y]=versEcran(a.x+(b.x-a.x)*u,a.y+(b.y-a.y)*u);
    const ton=couleurDe(v.royaume);
    ctx.save();
    ctx.translate(x,y);
    ctx.fillStyle='#18253155';
    ctx.beginPath();ctx.ellipse(0,0,20,7,0,0,7);ctx.fill();
    ctx.translate(0,-62*h-8);
    if(k<.8){
      ctx.save();
      ctx.rotate(Math.atan2(b.y-a.y,b.x-a.x));
      ctx.lineJoin='round';
      forme(ctx,'M-23-3L-9-4L-3-24L3-24L6-4L19-3L25 0L19 3L6 4L3 24L-3 24L-9 4L-23 3L-25 10L-28 9L-27-9L-25-10Z','#92abb2','#172d39',1.8);
      forme(ctx,'M-24-2L17-2L22 0H-24Z','#d4e5e3');
      forme(ctx,'M11-2H16L19 0L16 2H11Z','#1b3646');
      forme(ctx,'M-5-17H4M-5 17H4M-21-2V2',null,ton,4);
      ctx.restore();
    }else{
      for(let j=-1;j<2;j++){
        ctx.save();ctx.translate(j*(16+14*h),j===0?-14:0);ctx.scale(.78,.78);
        voilePara(ctx,t*4+j*2,ton);ctx.restore();
      }
    }
    ecrire(ctx,fmtNombre(v.nombre)+' · '+fmtDuree(restant(v.fin-s.pas)),0,-(k<.8?35:67),'center');ctx.restore();
  }
}

function dessinerSignes(ctx, x, y, id) {
  const s = ui.state, { chantier, proprio } = s.places[id];
  // Une cité montre aussi le chantier de son palier ; le décompte est celui de l'échéance la plus proche.
  const elevation = proprio && ROYAUMES[proprio].cite === id ? s.royaumes[proprio].elevation : null;
  const fins = [chantier, elevation].filter(Boolean).map(c => c.fin);
  const signes = [blocageRestant(s, id) > 0 && 'cadenas', fins.length > 0 && 'chantier', protegee(s, id) && 'bouclier'].filter(Boolean);
  if (!signes.length) return;
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const signe of signes) {
    ctx.beginPath();
    ctx.arc(x, y, 9.5, 0, 2 * Math.PI);
    ctx.fillStyle = '#2f3640';
    ctx.fill();
    Object.assign(ctx, { strokeStyle: '#b08d4a', lineWidth: 1 });
    ctx.stroke();
    Object.assign(ctx, { strokeStyle: '#efe6d0', fillStyle: '#efe6d0', lineWidth: 1.5 });
    ctx.beginPath();
    SIGNES[signe](ctx, x, y);
    x += 22;
  }
  if (fins.length) ecrire(ctx, fmtDuree(restant(Math.min(...fins) - s.pas)), x - 8, y + 4);
  ctx.restore();
}

// Ouvrages de campagne : le dessin vient de sprites.js ; ici, le rayon de ravitaillement et le temps du chantier.
function dessinerOuvrages(ctx, t) {
  const s = ui.state;
  const rayon = OUVRAGES.avantposte.rayon * vue.z;
  const montrerRayons = Boolean(armeeChoisie());
  for (const o of Object.values(s.ouvrages)) {
    if (!visible(o.x, o.y, 200 + rayon)) continue;
    const regle = OUVRAGES[o.genre];
    const [x, y] = versEcran(o.x, o.y);
    const actif = chantierEnCours(o);
    ctx.save();
    if (montrerRayons && o.royaume === s.joueur && o.genre === 'avantposte' && !o.chantier && o.solidite > 0) {
      ctx.setLineDash([6, 6]);
      Object.assign(ctx, { strokeStyle: ROYAUMES[o.royaume].couleur, lineWidth: 1.5, globalAlpha: 0.8 });
      ctx.beginPath();
      ctx.arc(x, y, rayon, 0, 2 * Math.PI);
      ctx.stroke();
    }
    ctx.restore();
    dessinerOuvrage(ctx, x, y, vue.z, {
      genre: o.genre, couleur: ROYAUMES[o.royaume].couleur, angle: o.angle,
      longueur: o.genre === 'section' ? regle.longueur * vue.z : 0,
      progres: o.chantier ? o.chantier.fait / o.chantier.total : null, solidite: o.solidite / regle.solidite,
      actif, menace: menacesDe(o).length > 0,
      selection: ui.selection?.genre === 'ouvrage' && ui.selection.id === o.id, t,
    });
    if (!o.chantier) continue;
    ctx.save();
    ecrire(ctx, actif ? fmtDuree(restant(o.chantier.total - o.chantier.fait)) : 'interrompu', x, y - Math.max(58, 60 * vue.z), 'center');
    ctx.restore();
  }
}

function dessinerPertes(ctx, t) {
  ui.pertes = ui.pertes.filter(p => t - p.debut < DUREE_PERTE);
  ctx.save();
  ctx.font = `bold 16px ${POLICE}`;
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = '#2b2620';
  for (const p of ui.pertes) {
    if (!visible(p.x, p.y)) continue;
    const age = Math.max(0, (t - p.debut) / DUREE_PERTE);
    const [x, y] = versEcran(p.x, p.y);
    const texte = '−' + fmtNombre(p.nombre);
    const position = [x + (p.camp ? 30 : -30), y - 26 - 42 * age];
    ctx.globalAlpha = 1 - age * age;
    ctx.fillStyle = p.mien ? '#ff9d88' : '#fff6e4';
    ctx.strokeText(texte, ...position);
    ctx.fillText(texte, ...position);
  }
  ctx.restore();
}

// Réserver au volet sa place sans verrouiller la caméra quand le joueur explore.
let cadre, dx = 0, dy = 0;
function cadrer(rotation) {
  const cible = ui.vise?.cible ?? ui.selection;
  const changement = cadre !== cible || rotation;
  cadre = cible;
  if (!cible || (!changement && !ui.suivre)) return borner();
  if (changement) {
    const volet = document.getElementById('panneau');
    const bas = volet.offsetWidth > vue.largeur * 0.8;
    dx = bas ? 0 : (volet.offsetWidth - 64) / 2;
    dy = bas ? vue.hauteur / 2 - Math.max(100, Math.min(vue.hauteur * .28, volet.offsetTop - 58)) : -24;
  }
  const p = positionDe(cible);
  if (!p) return borner();
  const [x,y] = cible.genre === 'marche' ? positionVue(p) : [p.x,p.y];
  centrer(x + dx/vue.z, y + dy/vue.z);
}

function postesVille(c,x,y,z,ton,gardes,fixes,t){
  const largeur=Math.max(51,Math.min(72,z*52));
  for(const [sens,n,role,fond] of [[-1,gardes,'infanterie','#174468'],[1,fixes,'ingenieurs','#975123']]){
    if(!n)continue;
    c.save();c.translate(x+sens*largeur,y+1);
    c.save();c.scale(sens<0?.93:-.93,.93);soldat(c,sens<0?0:Math.sin(t*4)*.5,ton,role);c.restore();
    c.font='bold 11px system-ui';c.textAlign='center';c.textBaseline='middle';
    const txt=fmtNombre(n),w=c.measureText(txt).width+10;
    c.fillStyle=fond;c.strokeStyle='#ffefb3';c.beginPath();c.roundRect(-w/2,2,w,16,6);c.fill();c.stroke();
    c.fillStyle='white';c.fillText(txt,0,10);c.restore();
  }
}
export function dessiner(canvas, t, dt) {
  const rotation = vue.largeur !== window.innerWidth || vue.hauteur !== window.innerHeight;
  const s = ui.state;
  vue.largeur = window.innerWidth;
  vue.hauteur = window.innerHeight;
  const ctx = preparerContexte(canvas, vue.largeur, vue.hauteur);
  const armees = Object.values(s.marches).map(m => ({ m, p: positionVue(m) }));
  cadrer(rotation);
  if(s.convois[ui.suivre]){
    const p=positionMer(s.convois[ui.suivre],s.pas+ui.fraction);
    centrer(p.x,p.y);
  }
  actualiserTeintes(t);

  ctx.fillStyle = couleurMer;
  ctx.fillRect(0, 0, vue.largeur, vue.hauteur);
  recopier(ctx, terrain);
  recopier(ctx, teintes);
  reflets(ctx,t);
  dessinerVoies(ctx,s);

  for (const g of MONDE.gisements) if (visible(g.x, g.y)) dessinerGisement(ctx, ...versEcran(g.x, g.y), vue.z, g);
  for (const c of MONDE.camps) {
    const cible = { genre: 'camp', id: c.id };
    if (!visible(c.x, c.y) || !existe(cible)) continue;
    dessinerVillage(ctx,...versEcran(c.x,c.y),vue.z,{niveau:c.niveau,disponible:s.camps[c.id].retour===null,
      enCombat:!!combatDe(cible),selection:ui.selection?.id===c.id,t});
  }
  const prises = [];
  for (const p of MONDE.places) {
    if (!visible(p.x, p.y, 200)) continue;
    const { proprio, garnison, remparts } = s.places[p.id];
    const [x, y] = versEcran(p.x, p.y);
    const fixes=effectif(travailleurs(s,p.id)),gardes=effectif(garnison)-fixes;
    const montrer=proprio===s.joueur&&(vue.z>=.92 || ui.selection?.id===p.id);
    prises.push({x, debut:y+7, fin:y+(montrer?74:53), largeur:Math.max(montrer?60:32,p.nom.length*3.4)});
    dessinerPlace(ctx, x, y, vue.z, {
      genre: p.genre, niveau: p.niveau, nom: p.nom, couleur: couleurDe(proprio),
      remparts: remparts / rempartsMax(s, p.id), garnison: gardes, groupes: montrer,
      selection: ui.selection?.genre === 'place' && ui.selection.id === p.id,
      enCombat: Boolean(combatDe({ genre: 'place', id: p.id })), t,
    });
    if(montrer)postesVille(ctx,x,y,vue.z,couleurDe(proprio),gardes,fixes,t);
    dessinerSignes(ctx, x + rayonPlace(p.genre, p.niveau, vue.z) + 14, y, p.id);
  }

  dessinerEdifices(ctx,s);
  dessinerOuvrages(ctx, t);
  tracerRoutes(ctx, armees, t);
  armees.sort((a, b) => a.p[1] - b.p[1]);
  for (const { m, p } of armees) {
    const cap = orienter(m, p, dt);
    if (!visible(...p)) continue;
    const avant = mouvementDe(m);
    const options = {
      prises, general:m.general, couleur: couleurDe(m.royaume), troupes: m.troupes, blesses: m.blesses, cap,
      enMarche: !m.combat && (avant.x !== m.x || avant.y !== m.y),
      enCombat: Boolean(m.combat),
      selection: ui.selection?.genre === 'marche' && ui.selection.id === m.id, t,
    };
    // La jauge de vivres et les camions sont dessinés par sprites.js : vivres seulement pour une armée du joueur hors ravitaillement.
    if (m.royaume === s.joueur && !ravitaillee(s, m).ok) options.vivres = m.vivres;
    if (m.camions) options.camions = m.camions;
    dessinerArmee(ctx, ...versEcran(...p), vue.z, options);
  }
  dessinerMarine(ctx,s,t);
  if(s.vols)dessinerVols(ctx,s,t);
  for (const k of Object.values(s.combats)) if (visible(k.x, k.y)) dessinerCombat(ctx, ...versEcran(k.x, k.y), vue.z, { t });
  dessinerPertes(ctx, t);
  const g = ui.glisse;
  if (g && s.marches[g.id]) {
    const [x, y] = versEcran(...positionVue(s.marches[g.id]));
    ctx.save();
    ctx.strokeStyle = '#fff2a1';
    ctx.shadowColor = '#1c251d';
    ctx.shadowBlur = 4;
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 5]);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(g.x, g.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(g.x, g.y, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

export function dessinerMini(canvas) {
  const ctx = preparerContexte(canvas, MINI.largeur, MINI.hauteur);
  const kx = MINI.largeur / MONDE.largeur, ky = MINI.hauteur / MONDE.hauteur;
  ctx.drawImage(mini, 0, 0, MINI.largeur, MINI.hauteur);
  ctx.drawImage(teintes, 0, 0, MINI.largeur, MINI.hauteur);
  ctx.strokeStyle = '#2b2620';
  ctx.lineWidth = 1;
  for (const p of MONDE.places) {
    const cote = p.genre === 'cite' ? 7 : 4;
    ctx.fillStyle = couleurDe(ui.state.places[p.id].proprio) ?? '#b9b2a2';
    ctx.fillRect(p.x * kx - cote / 2, p.y * ky - cote / 2, cote, cote);
    ctx.strokeRect(p.x * kx - cote / 2, p.y * ky - cote / 2, cote, cote);
  }
  for (const o of Object.values(ui.state.ouvrages)) {
    const x = o.x * kx, y = o.y * ky;
    ctx.fillStyle = couleurDe(o.royaume);
    ctx.beginPath();
    ctx.moveTo(x, y - 3.5);
    ctx.lineTo(x + 3.5, y);
    ctx.lineTo(x, y + 3.5);
    ctx.lineTo(x - 3.5, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  for (const m of Object.values(ui.state.marches)) {
    const [x, y] = positionVue(m);
    ctx.fillStyle = couleurDe(m.royaume);
    ctx.beginPath();
    ctx.arc(x * kx, y * ky, m.royaume === ui.state.joueur ? 3.5 : 2.5, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
  }
  ctx.strokeStyle = '#fff6e4';
  ctx.lineWidth = 1.5;
  ctx.strokeRect((vue.x - vue.largeur / 2 / vue.z) * kx, (vue.y - vue.hauteur / 2 / vue.z) * ky,
    vue.largeur / vue.z * kx, vue.hauteur / vue.z * ky);
}
