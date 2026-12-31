// Souris, clavier et boutons.
import { TYPES } from '../moteur/regles.js';
import { MONDE } from '../moteur/monde.js';
import { PLACES, effectif, disponibles, ecartOuvrage } from '../moteur/etat.js';
import { edifices } from './amenagements.js';
import { rayonArmee } from './corps.js';
import { rayonPlace, rayonOuvrage } from './sprites.js';
import { vue, versEcran, versCarte, centrer, deplacer, zoomer } from './vue.js';
import { ui, existe, estMien, positionVue, armeeChoisie, citeDe, choisir, annuler, ordonner, donner, diriger, preparerEnvoi, repartirEnvoi, ouvrirAssaut, choisirSource, confirmerAssaut, leveeMax, camionsMax, message } from './jeu.js';
import { preparerCarte } from './rendu.js';
import { sauter, changerVitesse } from './temps.js';
import { ouvrirRapport, ouvrirFin, ouvrirRetour, passerConseil } from './panneaux.js';
import { lireSauvegarde, exporterPartie, texteSauvegarde } from './sauvegarde.js';
import { commencer, reprendre, importer, quitter } from './partie.js';
import { troupesVides } from './texte.js';

const $ = id => document.getElementById(id);

/* Carte */

function ciblesSous(ex, ey) {
  const pres = (genre, id, x, y, rayon) => {
    const [px, py] = versEcran(x, y);
    const d = Math.hypot(px - ex, py - ey) / rayon;
    return d <= 1 ? [{ cible: { genre, id }, d }] : [];
  };
  const [mx, my] = versCarte(ex, ey);
  const trouves = [
    ...Object.values(ui.state.marches).flatMap(m => pres('marche', m.id, ...positionVue(m), Math.max(21, rayonArmee(m.troupes, vue.z)))),
    ...MONDE.places.flatMap(p => pres('place', p.id, p.x, p.y, Math.max(21, rayonPlace(p.genre, p.niveau, vue.z)))),
    ...MONDE.camps.filter(c => existe({ genre: 'camp', id: c.id })).flatMap(c => pres('camp', c.id, c.x, c.y, Math.max(21, 28 * vue.z))),
    ...Object.values(ui.state.ouvrages).flatMap(o => {
      const centre = pres('ouvrage', o.id, o.x, o.y, Math.max(21, rayonOuvrage(o.genre, vue.z)));
      if (centre.length || o.genre !== 'section') return centre;
      const d = ecartOuvrage(o, mx, my) * vue.z / 20;
      return d <= 1 ? [{ cible: { genre: 'ouvrage', id: o.id }, d }] : [];
    }),
  ].sort((a, b) => a.d - b.d);
  if(!trouves.length && !ui.envoi && !armeeChoisie()){
    for(const {id,x,y,e} of edifices(ui.state)){
      if(Math.hypot(x-ex,y-ey)<Math.max(22,18*e))return [{genre:'place',id}];
    }
  }
  return trouves.map(f=>f.cible);
}

function cliquer(ex, ey) {
  const cibles=ciblesSous(ex,ey);
  if (cibles.length>1) {
    ui.choixCible=cibles;
    ui.taille='normal';
    ui.panneauGlobal=null;
    ui.sale=true;
    return;
  }
  const [x,y]=versCarte(ex,ey);
  traiter(cibles[0]??null,{genre:'point', x:Math.min(MONDE.largeur-1,Math.max(0,Math.round(x))),y:Math.min(MONDE.hauteur-1,Math.max(0,Math.round(y)))});
}

function traiter(cible,point){
  ui.panneauGlobal=ui.choixCible=null;
  ui.taille='normal';
  ui.sale=true;
  const mien = cible !== null && estMien(cible);
  if(ui.assaut){
    if((cible?.genre==='place'||cible?.genre==='camp') && cible.id!==ui.assaut.cible.id)choisir(cible);
    return;
  }
  if (ui.envoi) {
    if (!effectif(ui.envoi.troupes)) message('Choisissez d\'abord les troupes à envoyer.', { genre: 'refus' });
    else if (cible?.id === ui.envoi.place) message('Ces troupes y sont déjà : choisissez une autre destination.', { genre: 'refus' });
    else diriger(!cible || (mien && cible.genre === 'marche') ? point : cible);
  } else if (cible?.genre === 'place' || cible?.genre === 'camp' || cible?.genre === 'ouvrage') choisir(cible); // son panneau propose d'y envoyer ou d'y faire attaquer l'armée choisie
  else if (armeeChoisie() && !mien) diriger(cible ?? point);
  else choisir(cible);
}

export function ecouterCarte(carte) {
  const doigts = new Map();
  const centre = () => {
    const [a, b = a] = doigts.values();
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) };
  };
  let glisse, armee;
  carte.addEventListener('pointerdown', e => {
    if (e.button || !ui.pret) return;
    carte.setPointerCapture(e.pointerId);
    doigts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    glisse = doigts.size > 1;
    ui.glisse = null;
    const m = !glisse && !ui.envoi && !ui.vise && armeeChoisie();
    armee = null;
    if (m) {
      const [x,y] = versEcran(...positionVue(m));
      if (Math.hypot(x - e.clientX, y - e.clientY) <= Math.max(22, rayonArmee(m.troupes, vue.z))) armee = m.id;
    }
  });
  carte.addEventListener('pointermove', e => {
    if (!ui.pret) return;
    if (!doigts.has(e.pointerId)) {
      if (!doigts.size) carte.style.cursor = ciblesSous(e.clientX, e.clientY).length ? 'pointer' : ui.envoi || armeeChoisie() ? 'crosshair' : 'grab';
      return;
    }
    const avant = centre(), x = e.clientX, y = e.clientY;
    if (!glisse && Math.hypot(x - avant.x, y - avant.y) < (e.pointerType === 'touch' ? 10 : 5)) return;
    glisse = true;
    doigts.set(e.pointerId, { x, y });
    if (ui.suivre) ui.sale = true;
    ui.suivre = null;
    if (armee) {
      ui.glisse = { id: armee, x, y };
      return;
    }
    carte.style.cursor = 'grabbing';
    const apres = centre();
    deplacer(apres.x - avant.x, apres.y - avant.y);
    if (avant.distance && apres.distance) zoomer(apres.distance / avant.distance, apres.x, apres.y);
  });
  const finir = e => {
    if (!doigts.delete(e.pointerId)) return;
    const viser = ui.glisse && armee === armeeChoisie()?.id;
    ui.glisse = null;
    if (doigts.size || !ui.pret || e.type !== 'pointerup') return;
    if (!glisse || (viser && document.elementFromPoint(e.clientX, e.clientY) === carte)) cliquer(e.clientX, e.clientY);
  };
  for (const nom of ['pointerup', 'pointercancel', 'lostpointercapture']) carte.addEventListener(nom, finir);
  carte.addEventListener('wheel', e => {
    e.preventDefault();
    zoomer(Math.exp(-e.deltaY * (e.deltaMode ? 30 : 1) * 0.0015), e.clientX, e.clientY);
  }, { passive: false });
}

function allerVoir(x, y) {
  ui.suivre = null;
  ui.sale = true;
  centrer(x, y);
}

function voirCite() {
  const cite = citeDe(ui.state.joueur);
  allerVoir(cite.x, cite.y);
  return cite;
}

function ecouterMini(mini) {
  const viser = e => {
    if (!(e.buttons & 1)) return;
    const cadre = mini.getBoundingClientRect();
    allerVoir((e.clientX - cadre.left) / cadre.width * MONDE.largeur, (e.clientY - cadre.top) / cadre.height * MONDE.hauteur);
  };
  mini.addEventListener('pointerdown', e => { mini.setPointerCapture(e.pointerId); viser(e); });
  mini.addEventListener('pointermove', viser);
}

/* Boutons : l'attribut data-action nomme le geste, les autres data-* en donnent les valeurs. */

const actions = {
  port(d){ui.port=d.id;},
  escorte(){ui.escorte=!ui.escorte;},
  achat(d){ui.achat=d.sens==='acheter';},
  suivreMer(d){
    if(!ui.state.convois[d.id])return;
    choisir(null);ui.suivre=d.id;vue.z=1;
  },
  mission({place,destination,mission}){
    if(mission==='passage'){
      const cible={genre:'place',id:destination};
      choisir(cible);
      if(estMien(cible)){
        preparerEnvoi(place);
        if(ui.envoi){ui.envoi.cible=cible;repartirEnvoi(50);}
      }else{
        ouvrirAssaut();choisirSource('place',place);
      }
      ui.taille='grand';
    }else if(ordonner({type:'mer',mission,place,destination,achat:mission==='commerce'&&ui.achat,escorte:mission==='commerce'&&ui.escorte&&ui.state.royaumes[ui.state.joueur].flotte.croiseur}).ok){
      message('Départ vers '+PLACES[destination].nom+'.',{vie:3000});
    }
  },
  navire({navire}){
    if(ordonner({type:'navire',navire}).ok)message('Construction lancée.',{vie:3000});
  },
  terrain() { ui.cel=!ui.cel; preparerCarte(); },
  global(d) {
    const actif=ui.panneauGlobal===d.zone;
    choisir(null);
    if(!actif) ui.panneauGlobal=d.zone;
    if(!actif&&d.zone==='marine')ui.taille='grand';
  },
  onglet(d) { ui.onglet=d.zone;
    ui.travail=null;
    ui.taille=d.zone?'grand':'normal';
    ui.depot=null; },
  unite(d) { ui.ongletUnite=d.unite; },
  plier() { ui.taille=ui.taille==='mini'?'normal':'mini'; },
  taille() { ui.taille=ui.taille==='grand'?'normal':'grand'; },
  zoom(d) { zoomer(Number(d.n),vue.largeur/2,vue.hauteur/2); },
  aide() { choisir(null); ui.conseil=0; },
  part(d) { repartirEnvoi(Number(d.n)); },
  assaut:d=>ouvrirAssaut(d.mode),
  operation(d){if(ui.vise?.cible.genre==='camp')ui.vise.cible.mode=d.mode;},
  source:d=>choisirSource(d.genre,d.id),
  general(d){if(ui.envoi)ui.envoi.general=d.id||null;},
  parachuter(){
    if(!ui.envoi)return;
    ui.envoi.saut=!ui.envoi.saut;
    ui.envoi.camions=0;
    repartirEnvoi(ui.envoi.saut?100:50);
  },
  depuisCite() {
    const cible=ui.selection, id=citeDe(ui.state.joueur).id;
    choisir({genre:'place',id});
    preparerEnvoi(id);
    if(ui.envoi)ui.envoi.cible=cible;
  },
  destination() {
    const cible=ui.envoi.cible;
    if(cible && existe(cible)) diriger(cible);
    else ui.taille='mini';
  },
  genie() {
    actions.cite();
    ui.ongletUnite='ingenieurs';
    actions.onglet({zone:'troupes'});
  },
  amenager(d) {
    if(ordonner({type:'amenager',place:d.id,batiment:d.batiment,destination:d.destination}).ok) {
      ui.onglet='';ui.taille='normal';
      message('Chantier ouvert à '+PLACES[d.id].nom+'.',{vie:3500});
    }
  },
  place(d) { choisir({genre:'place',id:d.id}); allerVoir(PLACES[d.id].x,PLACES[d.id].y); },
  cibler(d) {
    const cible=ui.choixCible?.[Number(d.n)];
    if (!cible || !existe(cible)) return annuler();
    const m=cible.genre==='marche' && ui.state.marches[cible.id];
    traiter(cible,m?{genre:'point',x:Math.round(m.x),y:Math.round(m.y)}:null);
  },
  nouvelle() {
    if (lireSauvegarde() && !window.confirm('Remplacer la campagne enregistrée par une nouvelle partie ?')) return;
    const choix = new FormData(document.querySelector('#accueil form'));
    commencer({ graine: Date.now() % 2147483647, joueur: choix.get('joueur'), difficulte: choix.get('difficulte') });
  },
  reprendre,
  importer: () => $('fichier').click(),
  exporter() {
    const partie = ui.abimee ? lireSauvegarde() : ui;
    if (partie?.state) exporterPartie(texteSauvegarde(partie.state, partie.horloge, partie.bilan), partie.state.pas);
    else message('Aucune partie saine à exporter.', { genre: 'refus' });
  },
  accueil() {
    if (ui.essai) return location.replace(location.pathname);
    $('boite').close();
    quitter();
  },
  bilan: ouvrirFin,
  resume: ouvrirRetour,
  ignorer() { ui.panne = null; },
  conseil() { ui.conseil = null; },
  suivant: passerConseil,

  // Mode développement seulement : aucun de ces boutons n'existe en jeu normal.
  vitesse(d) { if (ui.dev) changerVitesse(Number(d.n)); },
  saut(d) { if (ui.dev) sauter(Number(d.pas)); },

  lieu(d) { $('boite').close(); choisir(null); allerVoir(Number(d.x), Number(d.y)); },
  rapport: d => ouvrirRapport(d.bataille),
  fermerBoite: () => $('boite').close(),

  armee(d) {
    if (!ui.state.marches[d.id]) return;
    choisir({ genre: 'marche', id: d.id });
    centrer(...positionVue(ui.state.marches[d.id]));
  },
  cite: () => choisir({ genre: 'place', id: voirCite().id }),
  fermer: () => choisir(null),
  annuler,
  arreter: () => ordonner({ type: 'arreter', marche: ui.selection.id }),
  rentrer: () => ordonner({ type: 'rentrer', marche: ui.selection.id }),
  suivre() { ui.suivre = ui.suivre ? null : ui.selection.id; },
  entrerIci: d => ordonner({ type: 'marcher', marche: ui.selection.id, cible: { genre: 'place', id: d.id } }),
  batir: d => ordonner({ type: 'batir', marche: ui.selection.id, ouvrage: d.genre }),
  ouvrage(d) {
    choisir({ genre: 'ouvrage', id: d.id });
    centrer(ui.state.ouvrages[d.id].x, ui.state.ouvrages[d.id].y);
  },
  // Depuis le panneau d'un ouvrage : l'armée choisie le rejoint s'il est à soi, l'attaque sinon.
  versOuvrage() {
    const cible = ui.selection;
    choisir({ genre: 'marche', id: ui.armee });
    diriger(cible);
  },
  depot() { ui.depot = troupesVides(); },
  deposer() {
    if (ordonner({ type: 'garnir', marche: ui.selection.id, troupes: { ...ui.depot } }).ok) ui.depot = null;
  },
  envoi: () => preparerEnvoi(ui.selection.id),
  tout() {
    if (ui.envoi) Object.assign(ui.envoi.troupes, disponibles(ui.state, ui.envoi.place));
    else Object.assign(ui.depot, armeeChoisie().troupes);
  },
  quantite(d) { ui.levees[d.unite] = Number(d.n); },
  maximum(d) {
    const n = leveeMax(d.unite);
    if (n) ui.levees[d.unite] = n;
    else message('Vos ressources ne permettent de former aucun soldat de ce type.', { genre: 'refus' });
  },
  former: d => ordonner({ type: 'recruter', place:ui.selection.id, unite: d.unite, nombre: ui.levees[d.unite] }),
  elever: () => ordonner({ type: 'elever' }),
  lot(d) { ui.fabrication = Number(d.n); },
  maxCamions() {
    const n = camionsMax();
    if (n) ui.fabrication = n;
    else message('Vos ressources ne permettent de fabriquer aucun camion.', { genre: 'refus' });
  },
  fabriquer: () => ordonner({ type: 'fabriquer', nombre: ui.fabrication }),
  affecter() {
    if(ui.travail&&ordonner({type:'affecter',place:ui.travail.place,part:ui.travail.part/100}).ok){
      ui.travail=null;
      ui.onglet='';
      ui.taille='normal';
    }
  },
  fortifier: () => ordonner({ type: 'fortifier', place: ui.selection.id }),
  attaquer: confirmerAssaut,
  viser(d) {
    const cible = ui.selection;
    choisir({ genre: 'marche', id: d.id });
    diriger(cible);
  },
  entrer() {
    const place = ui.selection;
    choisir({ genre: 'marche', id: ui.armee });
    donner(place);
  },
};

function ecouterPage() {
  const volet=$('panneau');
  let depart=null;
  volet.addEventListener('pointerdown', e=>{
    const zone = e.target.closest('.poignee,.entete .nom');
    if (!zone || !volet.querySelector('.poignee').offsetHeight) return;
    depart=e.clientY;
    zone.setPointerCapture(e.pointerId);
  });
  volet.addEventListener('pointercancel',()=>{depart=null;});
  volet.addEventListener('pointerup',e=>{
    if(depart===null) return;
    const dy=e.clientY-depart;
    depart=null;
    if(Math.abs(dy)<18) return;
    ui.taille=dy<0?(ui.taille==='mini'?'normal':'grand'):(ui.taille==='grand'?'normal':'mini');
    ui.sale=true;
    const bloquer=ev=>{ev.preventDefault();ev.stopPropagation();};
    volet.addEventListener('click',bloquer,{capture:true,once:true});
    setTimeout(()=>volet.removeEventListener('click',bloquer,true),200);
  });
  document.addEventListener('click', e => {
    const cible = e.target.closest('button, summary');
    if (!cible?.dataset.action) return;
    // Une action impossible dit pourquoi au lieu de rester muette.
    if (cible.getAttribute('aria-disabled') === 'true') message(cible.title, { genre: 'refus' });
    else actions[cible.dataset.action](cible.dataset);
    if(cible.closest('.outils') && cible.tagName==='BUTTON') cible.closest('.outils').open=false;
    ui.sale = true;
  });
  document.addEventListener('input', e => {
    const { troupe, part, levee, camions, fabrication, dev } = e.target.dataset;
    const troupes = ui.envoi?.troupes ?? ui.depot;
    const entier = () => Math.max(0, Math.floor(Number(e.target.value) || 0));
    if (TYPES.includes(troupe) && troupes) troupes[troupe] = Number(e.target.value);
    else if (TYPES.includes(levee)) ui.levees[levee] = entier();
    else if (camions !== undefined && ui.envoi) ui.envoi.camions = entier();
    else if (fabrication !== undefined) ui.fabrication = entier();
    else if (part !== undefined && ui.selection?.genre === 'place') ui.travail = { place: ui.selection.id, part: Number(e.target.value) };
    else if (dev) ui.absenceDev = e.target.checked;
    else return;
    ui.sale = true;
  });
  document.addEventListener('toggle', e => {
    const item = e.target;
    if (item.open && item.matches('#jeu details')) {
      for (const autre of document.querySelectorAll('#jeu details[open]')) if (autre !== item) autre.open = false;
    }
    ui.sale = true;
  }, true); // journal ou classement déplié
  $('boite').addEventListener('close', () => {
    if (ui.retour?.fini) ui.retour = null; // le résumé du retour est lu
    ui.sale = true;                        // l'écran de fin attendait qu'il soit refermé
  });
  $('fichier').addEventListener('change', e => {
    const [fichier] = e.target.files;
    if (fichier && (!lireSauvegarde() || window.confirm('Remplacer la campagne enregistrée par ce fichier ?'))) importer(fichier);
    e.target.value = ''; // le même fichier peut être choisi deux fois de suite
  });
  $('accueil').addEventListener('submit', e => { e.preventDefault(); actions.nouvelle(); });
}

function ecouterClavier() {
  document.addEventListener('keydown', e => {
    if (!ui.pret || e.ctrlKey || e.altKey || e.metaKey || $('boite').open) return;
    if (e.key === 'Escape') annuler();
    else if (e.key === 'Enter' && e.target.dataset?.levee) actions.former({ unite: e.target.dataset.levee });
    else if (e.key === 'Enter' && e.target.dataset?.fabrication !== undefined) actions.fabriquer();
    else if (e.key.toLowerCase() === 'c' && !e.target.closest?.('input')) voirCite();
  });
}

export function ecouter() {
  ecouterCarte($('carte'));
  ecouterMini($('mini'));
  ecouterPage();
  ecouterClavier();
}
