// État de l'interface et gestes du joueur. Rien d'ici n'entre dans l'état de la partie.
import { nombreArmees, grade, bonus } from '../moteur/commandement.js';
import { MER, VILLAGES, SAUT, TYPES, UNITES, COMBAT, REGLES, TEMPS, LOGISTIQUE, OUVRAGES } from '../moteur/regles.js';
import { MONDE } from '../moteur/monde.js';
import { PLACES, TERRITOIRES, effectif, disponibles, blocageRestant, lotMax, ecartOuvrage, gardiens, menaces, chantierActif, peutBatir } from '../moteur/etat.js';
import { routeMer, outremer, dureeMer } from '../moteur/marine.js';
import { trouverRoute, zoneEn } from '../moteur/chemins.js';
import { prelever, plusLente, pasDeRoute, prevoirCombat, ravitaillee, autonomieRestante } from '../moteur/marches.js';
import { verifierOrdre, appliquerOrdre } from '../moteur/ordres.js';
import { enregistrer, texteSauvegarde } from './sauvegarde.js';
import { troupesVides, fmtDuree } from './texte.js';

export const ui = {
  state: null,
  horloge: 0,         // instant réel, en millisecondes, où state.pas a été atteint : enregistré avec l'état, seule mesure du temps écoulé
  vu: 0,              // instant réel de la dernière image jouée : un écart trop long est une absence
  sauveA: 0,          // instant réel de la dernière sauvegarde
  pret: false,        // la carte est peinte, le jeu est à l'écran
  dev: false,         // adresse en « ?dev » : vitesses et sauts d'essai
  essai: false,       // adresse en « ?essai » : partie jetable, jamais enregistrée
  vitesse: 1,
  absenceDev: false,  // les sauts d'essai comptent comme une absence
  fraction: 0,        // part écoulée du pas en cours, de 0 à 1
  taille:'normal', onglet:'', ongletUnite:'infanterie', panneauGlobal:null, choixCible:null,
  selection: null,    // { genre: 'marche' | 'place' | 'camp' | 'ouvrage', id }
  armee: null,        // armée choisie juste avant d'ouvrir une de ses places ou un ouvrage
  assaut:null, prioritaire:null,
  envoi: null,        // { place, troupes, camions } : armée en préparation, le prochain clic donne la destination
  depot: null,        // troupes à laisser en garnison
  travail: null,      // { place, part } : part de la garnison au travail en cours de réglage, en pour cent
  levees: {},         // par type de troupe : nombre de soldats de la prochaine levée
  fabrication: 10,    // nombre de camions de la prochaine fabrication
  vise: null,         // { cible, points, trajet, prevision, refus } : attaque à confirmer
  suivre: null, escorte:true, achat:false, port:null,
  conseil: null,
  retour: null,       // rattrapage d'un temps écoulé sans le joueur, puis son résumé
  panne: null,        // message d'erreur affiché
  abimee: false,      // un pas a échoué en cours de calcul : la partie s'arrête et n'écrase plus la sauvegarde
  finMontree: false,
  mouvements: new Map(), // par marche : position au pas précédent, cap affiché, chemin parcouru
  pertes: [],
  messages: [],
  bilan: null,
  sale: true,         // les panneaux sont à rafraîchir
};

const hameaux='Aubépine Bellacour Valdor Montfaucon Rosière Sablons Clerval Montmerle Ravelle Lormont Bellelande Hautes-Rives Chênevert Riveclaire Aulnay Rochesaint Boisjoli La-Saule Moulinet Valperche Fleury Longpré Rochebrune Champdor Balme Vergers Prévert Saint-Orme Hautbois Brévine Clairmont Sorbier Fontenelle Tremblaie'.split(' ');
export const CAMPS=Object.fromEntries(MONDE.camps.map((c,i)=>[c.id,{...c,nom:hameaux[i]||'Village '+(i+1)}]));

/* Lectures */

export const numero = id => Number(id.slice(1));
export const armeesDe = royaume => Object.values(ui.state.marches).filter(m => m.royaume === royaume)
  .sort((a, b) => numero(a.id) - numero(b.id));
export const territoiresTenus = royaume => MONDE.territoires.filter(t => ui.state.places[t.place].proprio === royaume);
export const citeDe = royaume => MONDE.places.find(p => p.royaume === royaume);

export const existe = c => (c.genre === 'marche' ? c.id in ui.state.marches : c.genre === 'ouvrage' ? c.id in ui.state.ouvrages
  : c.genre !== 'camp' || !!ui.state.camps[c.id]);
export const positionDe = c => (c.genre === 'place' ? PLACES[c.id] : c.genre === 'camp' ? CAMPS[c.id]
  : c.genre === 'marche' ? ui.state.marches[c.id] : c.genre === 'ouvrage' ? ui.state.ouvrages[c.id] : c);
export const proprietaire = c => (c.genre === 'place' ? ui.state.places[c.id].proprio
  : c.genre === 'marche' ? ui.state.marches[c.id]?.royaume : c.genre === 'ouvrage' ? ui.state.ouvrages[c.id]?.royaume : null);
export const estMien = c => proprietaire(c) === ui.state.joueur;
export const combatDe = c => Object.values(ui.state.combats)
  .find(k => c.genre === 'ouvrage' ? k.ouvrage === c.id : k.camps.some(camp => camp.some(p => p.genre === c.genre && p.id === c.id)));

export function armeeChoisie() {
  const c = ui.selection;
  return c?.genre === 'marche' && existe(c) && estMien(c) ? ui.state.marches[c.id] : null;
}

// Place de son royaume à cette distance de l'armée : COMBAT.portee pour y laisser des troupes, COMBAT.porteeGarde pour la défendre.
export const placeProche = (m, portee) => MONDE.places.find(p => ui.state.places[p.id].proprio === m.royaume
  && Math.hypot(p.x - m.x, p.y - m.y) <= portee);
// Soldats des armées du propriétaire qui campent aux portes d'une place et la défendront.
export const auxPortes = id => gardiens(ui.state, id).reduce((n, m) => n + effectif(m.troupes), 0);

// Position affichée : la carte montre le pas qui vient d'être joué, de son début à sa fin.
export function mouvementDe(m) {
  if (!ui.mouvements.has(m.id)) ui.mouvements.set(m.id, { x: m.x, y: m.y, cap: null, trace: [] });
  return ui.mouvements.get(m.id);
}
export function positionVue(m) {
  const avant = mouvementDe(m);
  return [avant.x + (m.x - avant.x) * ui.fraction, avant.y + (m.y - avant.y) * ui.fraction];
}

// Secondes réelles avant une échéance située à tant de pas : le pas en cours est déjà entamé.
export const restant = pas => Math.max(0, pas - ui.fraction) * TEMPS.secondesParPas;

// Lisible comme [x, y] et comme { x, y } : la spécification ne fixe pas la forme du départ et de l'arrivée d'une route.
const point = p => Object.assign([p.x, p.y], { x: p.x, y: p.y });

// Le décompte reste stable tant que la route et les facteurs d’allure sont inchangés.
const arrivees = new Map();
export const oublierArrivees = () => arrivees.clear();
export function pasAvantArrivee(m) {
  if (!m.route.length || m.combat) return null;
  const { pas } = ui.state;
  const cle = [m.route.length, m.route.at(-1), plusLente(m.troupes), m.vivres===0, m.grade,
    m.camions, m.camions && effectif(m.troupes)+effectif(m.blesses)].join('|');
  let a = arrivees.get(m.id);
  if (a?.cle !== cle || a.pas <= pas) {
    a = { cle, pas: pas + Math.max(1, Math.ceil(pasDeRoute(ui.state, m.royaume, m.troupes, point(m), m.route))) };
    arrivees.set(m.id, a);
  }
  return a.pas - pas;
}

/* Ravitaillement et ouvrages de campagne */

export const GENRES_OUVRAGES = ['avantposte', 'bunker', 'section'];

// État du ravitaillement d'une armée ; pas : pas restants avant la disette.
export function vivresDe(m) {
  const { ok, source } = ravitaillee(ui.state, m);
  return { ok, source, pas: ok ? Infinity : autonomieRestante(ui.state, m) };
}

// Part d'une armée portée par ses camions, et son allure dans son territoire.
export function motorisation(camions, soldats) {
  const part = soldats ? Math.min(1, camions * LOGISTIQUE.camion.soldats / soldats) : 0;
  return { part, allure: 1 + (LOGISTIQUE.camion.allure - 1) * part };
}

export function nomOuvrage(o) {
  const zone = zoneEn(o.x, o.y);
  return OUVRAGES[o.genre].nom + (zone ? ` (${TERRITOIRES[zone].nom})` : '');
}

// Les lectures du moteur sur un ouvrage et sur une armée passent toutes par ici.
export const gardiensDe = o => gardiens(ui.state, o.id);
export const menacesDe = o => menaces(ui.state, o.id);
export const chantierEnCours = o => Boolean(o.chantier) && chantierActif(ui.state, o.id);
export const avisBatir = (m, genre) => peutBatir(ui.state, m.id, genre);

// Armées de son royaume qui se battent devant l'ouvrage.
export const gardesAuCombat = o => armeesDe(o.royaume).filter(m => m.combat && ecartOuvrage(o, m.x, m.y) <= COMBAT.porteeGarde);

// Pourquoi un chantier n'avance pas, d'après la règle : il lui faut une armée de son royaume arrêtée sur place,
// hors combat, avec assez d'ingénieurs valides.
export function arretChantier(o) {
  const pres = m => Math.hypot(m.x - o.x, m.y - o.y) <= COMBAT.portee;
  const surPlace = armeesDe(o.royaume).filter(pres);
  if (combatDe({ genre: 'ouvrage', id: o.id }) || gardesAuCombat(o).length) return 'il est attaqué, ses gardes se battent';
  if (menacesDe(o).some(m => ecartOuvrage(o, m.x, m.y) <= COMBAT.portee)) return 'l\'ennemi le sape, faute de gardes';
  if (!surPlace.length) return 'aucune armée de son royaume n\'est arrêtée sur le chantier';
  if (surPlace.every(m => m.route.length)) return 'l\'armée sur place est en mouvement';
  return `il faut ${OUVRAGES[o.genre].ingenieurs} ingénieurs valides sur place`;
}

/* Messages et sauvegarde */

let dernierMessage = 0;
// vie : millisecondes d'affichage restantes, décomptées par la boucle d'affichage.
export function message(texte, details = {}) {
  ui.messages = ui.messages.filter(m => m.texte !== texte); // un refus répété ne s'empile pas
  ui.messages.push({ id: ++dernierMessage, texte, vie: 20000, ...details });
  ui.messages = ui.messages.slice(-5);
  ui.sale = true;
}

export function sauver() {
  if (!ui.state || ui.abimee || ui.essai) return;
  ui.sauveA = Date.now();
  if (!enregistrer(texteSauvegarde(ui.state, ui.horloge, ui.bilan))) {
    message('Sauvegarde impossible dans ce navigateur : exportez votre partie.', { genre: 'refus' });
  }
}

/* Gestes */

export function choisir(cible) {
  ui.assaut=null;
  ui.prioritaire=(cible?.genre==='place'||cible?.genre==='camp')&&!estMien(cible)?armeeChoisie()?.id:null;
  ui.onglet='';
  ui.panneauGlobal=ui.choixCible=null;
  ui.taille='normal';
  const garde = cible?.genre === 'ouvrage' || (cible?.genre === 'place' && estMien(cible));
  ui.armee = garde ? armeeChoisie()?.id ?? null : null;
  if (ui.suivre !== cible?.id) ui.suivre = null;
  ui.selection = cible;
  ui.vise = ui.envoi = ui.depot = ui.travail = null;
  ui.sale = true;
}

export function ouvrirAssaut(mode){
  const cible=ui.selection?.genre==='camp'?{...ui.selection,mode}:ui.selection;
  if(!cible||!['place','camp'].includes(cible.genre)||estMien(cible))return;
  if(cible.genre==='camp' && (!['taxer','piller'].includes(mode)||ui.state.camps[cible.id].retour!==null))return;
  ui.assaut={cible,proprio:proprietaire(cible)};
  ui.taille='grand';
  ui.sale=true;
}

export function choisirSource(genre,id){
  const cible=ui.assaut?.cible;
  if(!cible||ui.vise||ui.envoi||proprietaire(cible)!==ui.assaut.proprio)return;
  if(genre==='marche'){
    const m=ui.state.marches[id];
    if(m?.royaume!==ui.state.joueur)return;
    ui.assaut.combat=m.combat;
    ui.assaut.disette=m.vivres===0;
    ui.selection={genre,id};
    diriger(cible);
  }else{
    if(ui.state.places[id]?.proprio!==ui.state.joueur)return;
    preparerEnvoi(id);
    if(ui.envoi){
      ui.envoi.cible=cible;
      if(cible.genre==='place'&&outremer(id,cible.id))repartirEnvoi(50);
      if(cible.mode==='taxer'){
        let aPrendre=VILLAGES.taxer.stock*CAMPS[cible.id].niveau;
        const libres=disponibles(ui.state,id);
        for(const t of [...TYPES].sort((a,b)=>UNITES[b].vitesse-UNITES[a].vitesse)){
          ui.envoi.troupes[t]=Math.min(libres[t],aPrendre);
          aPrendre-=ui.envoi.troupes[t];
        }
      }
    }
  }
  ui.sale=true;
}
export function confirmerAssaut(){
  nettoyer();
  if(!ui.vise)return;
  actualiserVise();
  if(ui.vise.refus)return message(ui.vise.refus,{genre:'refus'});
  donner(ui.vise.cible);
}

export function annuler() {
  ui.taille='normal';
  if (ui.choixCible) ui.choixCible=null;
  else if(ui.assaut){
    if(ui.vise){ui.vise=null;ui.selection=ui.assaut.cible;}
    else if(ui.envoi)ui.envoi=null;
    else ui.assaut=null;
    if(ui.assaut)ui.taille='grand';
  }
  else if (ui.vise) ui.vise = null;
  else if (ui.depot) ui.depot = null;
  else if (ui.envoi) ui.envoi = null;
  else choisir(null);
  ui.sale = true;
}

export function ordonner(ordre) {
  const complet = { royaume: ui.state.joueur, ...ordre };
  const avis = verifierOrdre(ui.state, complet);
  if (avis.ok) {
    appliquerOrdre(ui.state, complet);
    sauver();
  } else message(avis.raison, { genre: 'refus' });
  oublierArrivees();
  ui.sale = true;
  return avis;
}

const ordreVers = cible => (ui.envoi
  ? { type: 'envoyer', place: ui.envoi.place, troupes: { ...ui.envoi.troupes }, camions: ui.envoi.camions, general:ui.envoi.general, saut:ui.envoi.saut, cible }
  : { type: 'marcher', marche: ui.selection.id, cible });

export function donner(cible) {
  const avant = new Set(Object.keys(ui.state.marches));
  if (!ordonner(ordreVers(cible)).ok) return;
  ui.assaut=null;
  if(ui.envoi&&cible.genre==='place'&&outremer(ui.envoi.place,cible.id)){
    choisir(null);
    ui.panneauGlobal='marine';ui.onglet='passage';
    message('Embarquement vers '+PLACES[cible.id].nom+'.',{vie:3500});
    return;
  }
  if(ui.envoi?.saut){
    choisir(null);
    message('Décollage vers '+PLACES[cible.id].nom+'.',{vie:4000});
    return;
  }
  ui.vise = ui.depot = null;
  ui.onglet = '';
  ui.taille = 'normal';
  if (!ui.envoi) return;
  ui.envoi = null;
  const formee = Object.keys(ui.state.marches).find(id => !avant.has(id));
  if (formee) choisir({ genre: 'marche', id: formee });
}

// Destination de l'armée choisie ou en préparation : une cible hostile passe d'abord par la prévision.
// Un ouvrage à soi se rejoint comme un point de la carte ; un ouvrage ennemi s'attaque sans prévision, le moteur n'en donne pas.
export function diriger(cible) {
  ui.taille='normal';
  const o = cible.genre === 'ouvrage' && ui.state.ouvrages[cible.id];
  if (o && estMien(cible)) donner({ genre: 'point', x: Math.round(o.x), y: Math.round(o.y) });
  else if (o || cible.genre === 'point' || estMien(cible)) donner(cible);
  else {
    if(cible.genre==='camp'&&!cible.mode)cible={...cible,mode:'taxer'};
    ui.vise = { cible };
    ui.taille='grand';
  }
  ui.sale = true;
}

// Ce qui empêche de former une armée dans cette place, ou null.
export function refusEnvoi(place) {
  const s = ui.state;
  if (nombreArmees(s,s.joueur) >= REGLES.marchesMax) return `Vous avez déjà ${REGLES.marchesMax} armées en campagne : faites-en rentrer une.`;
  if (effectif(disponibles(s, place))) return null;
  const blocage = blocageRestant(s, place);
  return blocage ? `La garnison rétablit l'ordre encore ${fmtDuree(restant(blocage))} : aucun soldat ne peut sortir.`
    : 'Aucun soldat disponible dans cette place.';
}

// Plus grand nombre que le moteur accepte pour cet ordre, sous une borne et pour un coût à l'unité.
function plusGrand(ordre, borne, cout) {
  const s = ui.state, { ressources } = s.royaumes[s.joueur];
  const accord = n => verifierOrdre(s, { royaume: s.joueur, ...ordre, nombre: n }).ok;
  let n = Math.min(borne, ...Object.entries(cout).map(([r, prix]) => Math.floor((ressources[r] + 1e-6) / prix)));
  // Le moteur arrondit chaque coût à l'unité : l'estimation peut le dépasser d'une unité ou deux.
  for (let k = 0; k < 3 && n > 0 && !accord(n); k++) n -= 1;
  return Math.max(0, n);
}
// Plus grande levée que permettent le palier de la cité et les ressources.
export const leveeMax = unite => plusGrand({ type: 'recruter', unite, place:ui.selection?.id }, lotMax(ui.state, ui.state.joueur), UNITES[unite].cout);
export const lotCamions = () => LOGISTIQUE.camion.lot * ui.state.royaumes[ui.state.joueur].palier;
export const camionsMax = () => plusGrand({ type: 'fabriquer' }, lotCamions(), LOGISTIQUE.camion.cout);

export function preparerEnvoi(place) {
  const refus = refusEnvoi(place);
  if (refus) message(refus, { genre: 'refus' });
  else {
    ui.envoi = { place, troupes: troupesVides(), camions: 0 };
    repartirEnvoi(50);
  }
}
export function repartirEnvoi(part) {
  const dispo=disponibles(ui.state,ui.envoi.place);
  if(ui.envoi.cible?.genre==='place'&&outremer(ui.envoi.place,ui.envoi.cible.id)){
    ui.envoi.troupes=prelever(dispo,Math.ceil(Math.min(MER.places,effectif(dispo))*part/100));
    return;
  }
  for (const t of TYPES) ui.envoi.troupes[t]=ui.envoi.saut&&t!=='paras'?0:Math.ceil(dispo[t]*part/100);
  ui.sale = true;
}

export function actualiserVise() {
  const v = ui.vise;
  if (!v) return;
  const s = ui.state;
  const source = ui.envoi ? { ...PLACES[ui.envoi.place], troupes: ui.envoi.troupes } : armeeChoisie();
  const route = trouverRoute(point(source), point(positionDe(v.cible)));
  v.points = route && [[source.x, source.y], ...route.points];
  v.trajet = route && (route.points.length ? pasDeRoute(s, s.joueur, source.troupes, point(source), route.points, ui.envoi?.camions ?? 0) : 0);
  v.engages = effectif(source.troupes);
  if(ui.envoi?.general){
    source.general=ui.envoi.general;
    source.grade=grade(s,s.joueur,source.general);
    source.vivres=1;
    v.trajet/=1+bonus(source,'vega');
  }
  if(ui.envoi?.saut){
    v.trajet=SAUT.pas;
    v.points=[point(source),point(positionDe(v.cible))];
  }
  if(ui.envoi&&v.cible.genre==='place'&&outremer(ui.envoi.place,v.cible.id)){
    v.trajet=dureeMer(s,ui.envoi.place,'passage');
    if(verifierOrdre(s,{royaume:s.joueur,...ordreVers(v.cible)}).ok)v.points=routeMer(ui.envoi.place,v.cible.id);
  }
  v.prevision = prevoirCombat(s, source.troupes, v.cible,ui.envoi&&!source.general?null:source);
  const avis = verifierOrdre(s, { royaume: s.joueur, ...ordreVers(v.cible) });
  v.refus = avis.ok ? null : avis.raison;
}

// Le temps passe pendant que les panneaux sont ouverts : écarte ce qui a disparu ou changé de mains.
export function nettoyer() {
  const { places, marches, joueur } = ui.state;
  if (ui.choixCible && ui.choixCible.some(c=>!existe(c))) {
    ui.choixCible=null;
    message('Les cibles ont changé. Touchez de nouveau la carte.');
  }
  if(ui.assaut){
    const {cible,proprio}=ui.assaut;
    if(cible.genre==='camp' && ui.state.camps[cible.id].retour!==null){
      choisir(cible);
      message('Une autre armée a déjà pris les réserves du village.');
    }else if(proprietaire(cible)!==proprio){
      choisir(cible);
      message('La ville a changé de mains. Ordre annulé.');
    }else if((ui.envoi && places[ui.envoi.place].proprio!==joueur) || (ui.selection?.genre==='marche' && !armeeChoisie())){
      ui.vise=ui.envoi=null;ui.selection=cible;
      message('Départ indisponible. Choisissez une autre force.');
    }else if(ui.selection?.genre==='marche'){
      const m=armeeChoisie();
      if(m.combat!==ui.assaut.combat || (m.vivres===0)!==ui.assaut.disette){
        ui.vise=null;
        ui.selection=cible;
        message('La situation de l’armée a changé. Vérifiez votre choix.');
      }
    }
  }
  if (ui.selection && !existe(ui.selection)) ui.selection = null;
  if (ui.armee && !marches[ui.armee]) ui.armee = null;
  if (ui.suivre && !marches[ui.suivre] && !ui.state.convois[ui.suivre]) ui.suivre = null;
  if (ui.envoi && places[ui.envoi.place].proprio !== joueur) ui.envoi = null;
  if (ui.travail && (ui.selection?.id !== ui.travail.place || places[ui.travail.place].proprio !== joueur)) ui.travail = null;
  const armee = armeeChoisie();
  if (!armee || !placeProche(armee, COMBAT.portee)) ui.depot = null;
  if (ui.envoi) {
    plafonner(ui.envoi.troupes, disponibles(ui.state, ui.envoi.place));
    ui.envoi.camions = Math.min(ui.envoi.camions, ui.state.royaumes[joueur].camions);
  }
  if (ui.depot) plafonner(ui.depot, armee.troupes);
  if (!ui.vise) return;
  const possible = ui.envoi ? effectif(ui.envoi.troupes) > 0 : armee;
  if (!possible || !existe(ui.vise.cible) || estMien(ui.vise.cible)) {
    ui.vise = null;
    message('L\'attaque prévue n\'a plus lieu d\'être.');
  }
}

function plafonner(troupes, max) {
  for (const t of TYPES) troupes[t] = Math.min(troupes[t], max[t]);
}

/* Batailles et journal */

export const cleBataille = b => `${b.debut}|${b.x}|${b.y}`;

// Où s'est passé un événement du journal, et son rapport s'il existe encore.
export function situer(entree) {
  const b = ui.state.batailles.find(b => b.fin === entree.pas && entree.texte.includes(b.lieu));
  if (b) return { x: b.x, y: b.y, bataille: cleBataille(b) };
  const place = MONDE.places.find(p => entree.texte.includes(p.nom));
  return place ? { x: place.x, y: place.y } : {};
}
