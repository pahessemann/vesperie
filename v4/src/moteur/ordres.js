// Ordres du joueur et des IA : mêmes vérifications pour tous. ordre.type nomme l'ordre : { type: 'recruter', royaume, unite, nombre }.
import { verifierNavire, verifierMer, appareiller, outremer } from './marine.js';
import { MER } from './regles.js';
import { refusFormation, refusChef, grade, refusVol, nombreArmees } from './commandement.js';
import { SAUT } from './regles.js';
import { MONDE } from './monde.js';
import { verifierTravaux, dureeLot } from './infrastructures.js';
import { TRAVAUX, UNITES, TYPES, RESSOURCES, FORTIFICATIONS, COMBAT, CITE, LOGISTIQUE, OUVRAGES, REGLES } from './regles.js';
import { GENRES } from './genres.js';
import { dureeTexte } from './temps.js';
import { trouverRoute, zoneEn } from './chemins.js';
import { PLACES, TERRITOIRES, ROYAUMES, troupesVides, placesDe, marchesDe, effectif, lotMax, combatDe, blocageRestant, travailleurs, disponibles, enTreve, manque, peutBatir, dePlace } from './etat.js';
import { ajouterTroupes, retirerTroupes, trajetRetour, livrerButin } from './marches.js';

const refus = raison => ({ ok: false, raison });
const ecart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const coutDe = ({ unite, nombre }) => Object.fromEntries(RESSOURCES.map(r => [r, Math.round((UNITES[unite].cout[r] ?? 0) * nombre)]));
const payer = (ressources, cout) => { for (const r of RESSOURCES) ressources[r] = Math.max(0, ressources[r] - (cout[r] ?? 0)); };
const troupesValables = t => t && TYPES.every(type => Number.isInteger(t[type] ?? 0) && (t[type] ?? 0) >= 0);
const completer = t => ({ ...troupesVides(), ...Object.fromEntries(TYPES.map(type => [type, t[type] ?? 0])) });
const contient = (a, b) => TYPES.every(t => a[t] >= b[t]);

export function verifierOrdre(state, ordre) {
  const { ok, raison } = examiner(state, ordre);
  return ok ? { ok } : { ok, raison };
}

export function appliquerOrdre(state, ordre) {
  const examen = examiner(state, ordre);
  return examen.ok ? { ok: true, ...EFFETS[ordre.type](state, ordre, examen) } : examen;
}

// Rend { ok: true } et ce que l'effet n'aura pas à recalculer (route, cible, place…), ou un refus motivé.
function examiner(state, ordre) {
  const type = ordre?.type;
  if (state.fin) return refus('La partie est terminée.');
  if (!Object.hasOwn(EXAMENS, type)) return refus('Ordre inconnu.');
  if (!state.royaumes[ordre.royaume]?.vivant) return refus("Ce royaume n'existe plus.");
  if (DU_ROYAUME.includes(type)) return EXAMENS[type](state, ordre);
  if (SUR_PLACE.includes(type)) {
    const place = Object.hasOwn(PLACES, ordre.place) ? state.places[ordre.place] : null;
    return place?.proprio === ordre.royaume ? EXAMENS[type](state, ordre, place) : refus("Cette place n'est pas à vous.");
  }
  const m = state.marches[ordre.marche];
  if (m?.royaume !== ordre.royaume) return refus("Cette armée n'est pas à vous.");
  return EXAMENS[type](state, ordre, m);
}

const DU_ROYAUME = ['navire','recruter', 'elever', 'fabriquer'], SUR_PLACE = ['mer','envoyer', 'affecter', 'fortifier', 'amenager'];
const EXAMENS = {
  navire:verifierNavire,
  mer:(s,o)=>verifierMer(s,o),
  amenager:verifierTravaux,
  recruter(state, ordre) {
    const { ressources, recrutements, palier } = state.royaumes[ordre.royaume], max = lotMax(state, ordre.royaume);
    if (typeof ordre.unite!=='string' || !Object.hasOwn(UNITES, ordre.unite)) return refus('Unité inconnue.');
    if (!Number.isInteger(ordre.nombre) || ordre.nombre <= 0) return refus('Nombre de soldats invalide.');
    const place=ordre.place??ROYAUMES[ordre.royaume].cite;
    const motif=refusFormation(state,ordre.royaume,place,ordre.unite);
    if(motif)return refus(motif);
    const enCours = recrutements.find(l => l.type === ordre.unite && (l.place??ROYAUMES[ordre.royaume].cite)===place);
    if (enCours) return refus('Une levée ' + (['cavalerie','artillerie','paras'].includes(ordre.unite) ? 'de ' : "d'") + UNITES[ordre.unite].nom.toLowerCase() + ' est déjà en cours (encore ' + dureeTexte(enCours.fin - state.pas) + ').');
    if (ordre.nombre > max) return refus('Votre cité forme au plus ' + max + ' soldats par levée (palier ' + palier + ').');
    const cout = coutDe(ordre);
    return manque(ressources, cout) ? refus('Ressources insuffisantes.') : { ok: true, cout };
  },
  elever(state, ordre) {
    const { ressources, palier, elevation } = state.royaumes[ordre.royaume], suivant = CITE.paliers[palier];
    if (!suivant) return refus('Votre cité a atteint son plus haut palier.');
    if (elevation) return refus('Votre cité est déjà en travaux (encore ' + dureeTexte(elevation.fin - state.pas) + ').');
    if (combatDe(state, 'place', ROYAUMES[ordre.royaume].cite)) return refus('Votre cité est attaquée.');
    return manque(ressources, suivant.cout) ? refus('Ressources insuffisantes.') : { ok: true, suivant };
  },
  fabriquer(state, ordre) {
    const { ressources, palier, fabrication } = state.royaumes[ordre.royaume], max = LOGISTIQUE.camion.lot * palier;
    if (!Number.isInteger(ordre.nombre) || ordre.nombre <= 0) return refus('Nombre de camions invalide.');
    if (fabrication) return refus('Une fabrication de camions est déjà en cours (encore ' + dureeTexte(fabrication.fin - state.pas) + ').');
    if (ordre.nombre > max) return refus('Votre cité fabrique au plus ' + max + ' camions à la fois (palier ' + palier + ').');
    const cout = Object.fromEntries(Object.entries(LOGISTIQUE.camion.cout).map(([r, prix]) => [r, prix * ordre.nombre]));
    return manque(ressources, cout) ? refus('Ressources insuffisantes.') : { ok: true, cout };
  },
  envoyer(state, ordre, place) {
    const camions = ordre.camions ?? 0;
    if (!Number.isInteger(camions) || camions < 0) return refus('Nombre de camions invalide.');
    if (camions > state.royaumes[ordre.royaume].camions) return refus('Le parc ne compte pas assez de camions.');
    if (!troupesValables(ordre.troupes)) return refus('Troupes invalides.');
    const troupes = completer(ordre.troupes);
    if (!effectif(troupes)) return refus('Choisissez des troupes.');
    if (!contient(place.garnison, troupes)) return refus('La garnison ne compte pas assez de soldats.');
    if (!contient(disponibles(state, ordre.place), troupes)) {
      const restant = blocageRestant(state, ordre.place);
      const bloques = restant && TYPES.some(t => troupes[t] > place.garnison[t] - place.blocage.troupes[t]);
      return refus(bloques ? 'La garnison ' + dePlace(ordre.place) + " rétablit l'ordre encore " + dureeTexte(restant) + '.'
        : 'Ces soldats travaillent : rappelez-les d’abord (' + dureeTexte(GENRES.rappelPas) + ').');
    }
    if (nombreArmees(state, ordre.royaume) >= REGLES.marchesMax) return refus(REGLES.marchesMax + ' armées au plus en campagne.');
    if (ordre.cible?.genre === 'place' && ordre.cible.id === ordre.place) return refus('Ces troupes y sont déjà.');
    const motif=refusChef(state,ordre.royaume,ordre.general);
    if(motif)return refus(motif);
    if(!ordre.saut&&ordre.cible?.genre==='place'&&typeof ordre.cible.id==='string'&&Object.hasOwn(PLACES,ordre.cible.id)&&outremer(ordre.place,ordre.cible.id)){
      if(camions)return refus('Les camions ne peuvent pas embarquer.');
      const avis=verifierMer(state,{...ordre,mission:'passage',destination:ordre.cible.id},troupes);
      return avis.ok?{ok:true,mer:true,troupes,camions,cible:ordre.cible}:avis;
    }
    if(ordre.saut){
      const raison=refusVol(state,ordre,troupes,effectif(troupes));
      if(raison)return refus(raison);
    }
    const trajet = tracer(state, ordre.royaume, PLACES[ordre.place], ordre.cible);
    return trajet.ok ? { ...trajet, troupes, camions } : trajet;
  },
  affecter(state, ordre) {
    if (!(Number.isFinite(ordre.part) && ordre.part >= 0 && ordre.part <= GENRES.travailMax)) return refus('Part de la garnison invalide.');
    return combatDe(state, 'place', ordre.place) ? refus('La place est attaquée.') : { ok: true };
  },
  fortifier(state, ordre, place) {
    const suivant = FORTIFICATIONS[place.fortification];
    if (!suivant) return refus('Les fortifications sont achevées.');
    if (place.chantier) return refus('Un chantier est déjà en cours.');
    if (combatDe(state, 'place', ordre.place)) return refus('La place est attaquée.');
    return manque(state.royaumes[ordre.royaume].ressources, suivant.cout) ? refus('Ressources insuffisantes.') : { ok: true, suivant };
  },
  marcher: (state, ordre, m) => tracer(state, ordre.royaume, m, ordre.cible),
  batir: (state, ordre, m) => peutBatir(state, m, ordre.ouvrage),
  arreter: () => ({ ok: true }),
  rentrer: (state,ordre,m)=>trajetRetour(state,m),
  garnir(state, ordre, m) {
    if (m.combat || m.route.length) return refus("L'armée doit être arrêtée.");
    const place = placesDe(state, m.royaume).filter(id => ecart(m, PLACES[id]) <= COMBAT.portee)
      .sort((a, b) => ecart(m, PLACES[a]) - ecart(m, PLACES[b]))[0];
    if (!place) return refus("L'armée n'est pas devant une de vos places.");
    if (!troupesValables(ordre.troupes)) return refus('Troupes invalides.');
    const troupes = completer(ordre.troupes);
    if (!effectif(troupes)) return refus('Choisissez des troupes.');
    return contient(m.troupes, troupes) ? { ok: true, place, troupes } : refus("L'armée ne compte pas assez de soldats.");
  },
};

function tracer(state, royaume, depart, cible) {
  const { genre, id } = cible ?? {};
  let ou;
  if(depart.butin && (genre!=='place' || state.places[id]?.proprio!==royaume))return refus('Livrez la cargaison dans une de vos places avant une nouvelle mission.');
  if (genre === 'point') {
    if (!(cible.x >= 0 && cible.y >= 0 && cible.x < MONDE.largeur && cible.y < MONDE.hauteur)) return refus('Destination hors de la carte.');
    ou = cible;
  } else if (genre === 'place' && Object.hasOwn(PLACES, id)) {
    if (state.places[id].proprio !== royaume && enTreve(state, id)) return refus("La trêve d'absence protège cette place.");
    ou = PLACES[id];
  } else if (genre === 'ouvrage' && Object.hasOwn(state.ouvrages, id)) {
    ou = state.ouvrages[id];
    if (ou.royaume !== royaume && enTreve(state, ou)) return refus("La trêve d'absence protège cet ouvrage.");
  } else if (genre === 'camp' && Object.hasOwn(state.camps, id)) {
    if(typeof id!=='string' || (cible.mode!=='taxer' && cible.mode!=='piller'))return refus('Choisissez Taxer ou Piller.');
    if (state.camps[id].retour !== null) return refus('Le village reconstitue ses réserves.');
    if(cible.mode==='taxer' && combatDe(state,genre,id))return refus('Village attaqué.');
    ou = MONDE.camps.find(c => c.id === id);
  } else if (genre === 'marche' && Object.hasOwn(state.marches, id)) {
    ou = state.marches[id];
    if (ou.royaume === royaume) return refus('Cette armée est à vous.');
  } else return refus('Destination inconnue.');
  const route = trouverRoute(depart, ou);
  if (!route) return refus("Pas de route terrestre. Pour traverser, embarquez une garnison par la Marine.");
  const [x, y] = route.points.at(-1);
  return { ok: true, route: route.points, cible: genre === 'point' ? { genre, x, y } : genre==='camp'?{genre,id,mode:cible.mode}:{ genre, id } };
}

function diriger(state, ordre, { route, cible }) {
  const m = state.marches[ordre.marche], combat = state.combats[m.combat];
  m.route = route;
  m.cible = cible;
  // Changer de cible pour un adversaire qu'on affronte déjà n'est pas une rupture.
  if (combat) {
    if (cible.id && combatDe(state, cible.genre, cible.id) === combat) delete m.rupture;
    else m.rupture = true;
  }
}

const EFFETS = {
  mer:(s,o)=>appareiller(s,o),
  navire(s,{royaume,navire},{cout}){
    const r=s.royaumes[royaume];
    payer(r.ressources,cout);
    r.flotte.chantier={navire,fin:s.pas+MER.chantier[navire].pas};
  },
  amenager(state,{place,royaume,batiment:type,destination}) {
    payer(state.royaumes[royaume].ressources,TRAVAUX[type].cout);
    state.places[place].projet={type,destination:type==='rail'?destination:null,reste:TRAVAUX[type].pas};
  },
  recruter(state, { royaume, unite, nombre, place=ROYAUMES[royaume].cite }, { cout }) {
    const r = state.royaumes[royaume];
    payer(r.ressources, cout);
    r.recrutements.push({ type: unite, nombre, place, fin: state.pas + dureeLot(state,royaume,unite,nombre) });
  },
  elever(state, { royaume }, { suivant }) {
    payer(state.royaumes[royaume].ressources, suivant.cout);
    state.royaumes[royaume].elevation = { fin: state.pas + suivant.pas };
  },
  fabriquer(state, { royaume, nombre }, { cout }) {
    const r = state.royaumes[royaume];
    payer(r.ressources, cout);
    r.fabrication = { nombre, fin: state.pas + dureeLot(state,royaume,'camion',nombre) };
  },
  envoyer(state, { royaume, place, general, saut }, { troupes, camions, route, cible, mer }) {
    const { x, y } = PLACES[place];
    const base=state.places[place];
    if(base.travail)base.postes=travailleurs(state,place);
    retirerTroupes(base.garnison, troupes);
    state.royaumes[royaume].camions -= camions;
    if(mer)return appareiller(state,{royaume,place,mission:'passage',destination:cible.id},{troupes,general:general||null,proprio:state.places[cible.id].proprio});
    const id='a'+state.prochainId++;
    if(saut){
      (state.vols??={})[id]={id,royaume,place,cible,nombre:troupes.paras,debut:state.pas,fin:state.pas+SAUT.pas,general:general||null};
      return {vol:id};
    }
    state.marches[id] = { id, royaume, x, y, troupes, blesses: troupesVides(), route, cible, combat: null, vivres: 1, camions };
    if(general)Object.assign(state.marches[id],{general,grade:grade(state,royaume,general)});
    return { marche: id };
  },
  affecter(state, { place, part }) {
    const p = state.places[place];
    if (part < p.travail) p.rappel = { part, fin: state.pas + GENRES.rappelPas };
    else Object.assign(p, { travail: part, rappel: null });
  },
  fortifier(state, { royaume, place }, { suivant }) {
    payer(state.royaumes[royaume].ressources, suivant.cout);
    state.places[place].chantier = { fin: state.pas + suivant.pas };
  },
  marcher: diriger,
  batir(state, { royaume, marche, ouvrage }) {
    const m = state.marches[marche], regle = OUVRAGES[ouvrage], id = 'o' + state.prochainId++;
    payer(state.royaumes[royaume].ressources, regle.cout);
    // Une section fait face à l'extérieur : perpendiculaire à la direction qui vient de la place du territoire.
    const place = ouvrage === 'section' ? PLACES[TERRITOIRES[zoneEn(m.x, m.y)].place] : null;
    const angle = place ? Math.atan2(m.y - place.y, m.x - place.x) + Math.PI / 2 : 0;
    state.ouvrages[id] = { id, genre: ouvrage, royaume, x: m.x, y: m.y, angle, solidite: 0, chantier: { fait: 0, total: regle.pas } };
    return { ouvrage: id };
  },
  arreter(state, ordre) {
    const m = state.marches[ordre.marche];
    m.route = [];
    m.cible = null;
    delete m.rupture;
  },
  rentrer: diriger,
  garnir(state, ordre, { place, troupes }) {
    const m = state.marches[ordre.marche];
    livrerButin(state,m,place);
    retirerTroupes(m.troupes, troupes);
    ajouterTroupes(state.places[place].garnison, troupes);
    // Les blessés n'ont de soins que dans les murs : ils entrent tous avec le détachement.
    ajouterTroupes(state.places[place].blesses, m.blesses);
    m.blesses = troupesVides();
    if (effectif(m.troupes)) return;
    state.royaumes[m.royaume].camions += m.camions;
    delete state.marches[m.id];
  },
};
