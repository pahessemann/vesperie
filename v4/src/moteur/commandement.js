import { GENERAUX, COMMANDEMENT, FORMATION, TRAVAUX, SAUT } from './regles.js';
import { PLACES, IDS_PLACES, ROYAUMES, marchesDe, troupesVides, protegee, noter } from './etat.js';
import { urbaine } from './infrastructures.js';

export function refusFormation(s,royaume,id,type){
  if(typeof id!=='string'||!urbaine(id)||s.places[id].proprio!==royaume)return 'Choisissez une ville sous votre contrôle.';
  const cle=FORMATION[type];
  if(id===ROYAUMES[royaume].cite && cle!=='aerodrome')return '';
  return s.places[id].batiments?.[cle]?'':TRAVAUX[cle].nom+' à construire dans cette ville.';
}
export function aEcole(s,royaume){
  return IDS_PLACES.some(id=>s.places[id].proprio===royaume&&s.places[id].batiments?.ecole);
}
export function grade(s,royaume,general){
  return Math.min(COMMANDEMENT.max,1+Math.floor((s.royaumes[royaume].victoires?.[general]||0)/COMMANDEMENT.victoires));
}
export function bonus(m,chef){
  return m?.general===chef ? GENERAUX[chef].bonus+((m.grade||1)-1)*COMMANDEMENT.progression : 0;
}
export function refusChef(s,royaume,general){
  if(!general)return '';
  if(typeof general!=='string'||!Object.hasOwn(GENERAUX,general))return 'Général inconnu.';
  if(!aEcole(s,royaume))return 'Construisez une école militaire dans une ville.';
  if(marchesDe(s,royaume).some(m=>m.general===general)||Object.values(s.convois).some(v=>v.royaume===royaume&&v.general===general)||Object.values(s.vols||{}).some(v=>v.royaume===royaume&&v.general===general))return 'Ce général commande déjà une armée.';
  return '';
}
export function promouvoir(s,m){
  if(!m?.general)return;
  const r=s.royaumes[m.royaume], v=r.victoires??={};
  v[m.general]=(v[m.general]||0)+1;
  const avant=m.grade;
  m.grade=grade(s,m.royaume,m.general);
  if(m.grade!==avant)noter(s,'combat',GENERAUX[m.general].nom+' passe au grade '+m.grade+'.',[m.royaume]);
}

export const nombreArmees=(s,royaume)=>marchesDe(s,royaume).length+Object.values(s.convois).filter(v=>v.royaume===royaume&&v.troupes).length+Object.values(s.vols||{}).filter(v=>v.royaume===royaume).length;
export function refusVol(s,ordre,troupes,total){
  const {place,cible,royaume}=ordre;
  if(!s.places[place].batiments?.aerodrome)return 'Départ depuis un aérodrome uniquement.';
  if(troupes.paras!==total||ordre.camions)return 'Seuls les parachutistes peuvent embarquer, sans camions.';
  if(cible?.genre!=='place'||typeof cible.id!=='string'||!Object.hasOwn(PLACES,cible.id)||s.places[cible.id].proprio===royaume)return 'Visez une place adverse.';
  const a=PLACES[place],b=PLACES[cible.id];
  if(Math.hypot(a.x-b.x,a.y-b.y)>SAUT.portee)return 'Hors de portée de l’aérodrome.';
  return '';
}
// Les vols réservent une armée et un général. Seule la force débarquée peut combattre.
export function atterrir(s){
  for(const id in s.vols){
    const v=s.vols[id];
    if(s.pas<v.fin)continue;
    const {royaume,cible,nombre,general}=v;
    if(royaume!==s.joueur && protegee(s,cible.id)){
      const retour=s.places[v.place].proprio===royaume?v.place:ROYAUMES[royaume].cite;
      s.places[retour].garnison.paras+=nombre;
      delete s.vols[id];
      noter(s,'marche','Trêve en vigueur. Les parachutistes rentrent à '+PLACES[retour].nom+'.',[royaume]);
      continue;
    }
    const {x,y}=PLACES[cible.id];
    const m={id,royaume,x,y,troupes:{...troupesVides(),paras:nombre},blesses:troupesVides(),route:[],cible,combat:null,vivres:1,camions:0};
    if(general)Object.assign(m,{general,grade:grade(s,royaume,general)});
    s.marches[id]=m;
    delete s.vols[id];
    noter(s,'marche',nombre+' parachutistes atterrissent à '+PLACES[cible.id].nom+'.',[royaume]);
  }
}
