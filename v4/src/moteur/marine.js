import { MONDE } from './monde.js';
import { MER, LOGISTIQUE } from './regles.js';
import { sites } from './infrastructures.js';
import { grade } from './commandement.js';
import { PLACES, ROYAUMES, combatDe, manque, noter, troupesVides, protegee, effectif } from './etat.js';

const {colonnes:w,maille,terrain}=MONDE;
const centre=i=>[(i%w+.5)*maille,(Math.floor(i/w)+.5)*maille];
const arbres=new Map(), routes=new Map(), quais=new Map();
// Un arbre de parcours en largeur par comptoir. Seule la haute mer est accessible.
function distances(depart){
  if(arbres.has(depart))return arbres.get(depart);
  const pred=new Int32Array(terrain.length).fill(-1),file=[depart];
  pred[depart]=depart;
  for(let i=0;i<file.length;i++){
    const a=file[i];
    for(const b of [a-w-1,a-w+1,a+w-1,a+w+1,a-1,a+1,a-w,a+w]){
      const dx=b%w-a%w;
      if(Math.abs(b-a)>1&&dx&&(terrain[a+dx]!=='m'||terrain[b-dx]!=='m'))continue;
      if(terrain[b]!=='m'||pred[b]!==-1||Math.abs(b%w-a%w)>1)continue;
      file.push(b);pred[b]=a;
    }
  }
  arbres.set(depart,pred);
  return pred;
}
function rade(id){
  if(quais.has(id))return quais.get(id);
  const p=sites(id).port||PLACES[id],mer=distances(0);
  let min=Infinity,quai;
  for(let i=0;i<mer.length;i++)if(mer[i]!==-1){
    const [x,y]=centre(i),d=(p.x-x)**2+(p.y-y)**2;
    if(d<min){quai=i;min=d;}
  }
  quais.set(id,quai);
  return quai;
}
export const comptoir=id=>typeof id==='string'&&Object.hasOwn(MER.marches,id);
export const portDe=(s,id,r)=>s.places[id]?.proprio===r&&(ROYAUMES[r].cite===id||comptoir(id)||!!s.places[id].batiments?.port);
export const outremer=(a,b)=>a?.startsWith('l')!==b?.startsWith('l');
export function routeMer(place,destination){
  const cle=place+' '+destination;
  if(!routes.has(cle)){
    const inverse=place.startsWith("l"),fin=rade(inverse?place:destination),pred=distances(fin),points=[];
    let i=rade(inverse?destination:place);
    while(i!==fin){points.push(centre(i));i=pred[i];}
    points.push(centre(fin));
    const lisse=points.map(([x,y],i)=>{
      if(!i||i===points.length-1)return [x,y];
      const [a,b]=points[i-1],[u,v]=points[i+1];
      return [(a+6*x+u)/8,(b+6*y+v)/8];
    });
    routes.set(cle,inverse?lisse:lisse.reverse());
  }
  return routes.get(cle);
}
export const missions=(s,royaume)=>Object.values(s.convois).filter(c=>c.royaume===royaume);
export const dureeMer=(s,place,mission)=>mission==='course'?MER.chasse:mission==='passage'?MER.transport:s.places[place].batiments?.port?MER.port:MER.aller;
export const finMer=c=>c.debut+2*c.duree+(c.mission==='course'?MER.patrouille:0);
export function positionMer(c,pas){
  const route=routeMer(c.place,c.destination);
  const f=Math.max(0,Math.min(1,(pas-c.debut)/c.duree,(finMer(c)-pas)/c.duree))*(route.length-1);
  const i=Math.floor(f),[x,y]=route[i],[a,b]=route[i+1]||route[i];
  return {x:x+(a-x)*(f-i),y:y+(b-y)*(f-i),sens:(pas>finMer(c)-c.duree?-1:1)*Math.sign(route[Math.min(route.length-1,i+5)][0]-route[Math.max(0,i-5)][0]||1)};
}
export function fret(destination,achat,retour){
  const lot=MER.marches[destination];
  if(achat===retour)return {cle:'ble',quantite:MER.ble};
  return {cle:lot.cle,quantite:lot.quantite*(achat?MER.rachat:1)};
}
const refus=raison=>({ok:false,raison});
export function verifierNavire(s,{royaume,navire}){
  const {flotte,ressources}=s.royaumes[royaume];
  if(typeof navire!=='string'||!Object.hasOwn(MER.chantier,navire))return refus('Navire inconnu.');
  if(flotte[navire])return refus('Déjà en service.');
  if(flotte.chantier)return refus('Chantier naval occupé.');
  const {cout}=MER.chantier[navire];
  return manque(ressources,cout)?refus('Matériaux insuffisants.'):{ok:true,cout};
}
export function verifierMer(s,{royaume,place,destination,mission,escorte,achat=false},troupes){
  if(typeof destination!=='string'||!Object.hasOwn(PLACES,destination))return refus('Destination inconnue.');
  if(!portDe(s,place,royaume))return refus('Embarquez depuis votre capitale, un port ou un comptoir.');
  if(combatDe(s,'place',place))return refus('Le port est assiégé.');
  const r=s.royaumes[royaume],course=mission==='course';
  if(!comptoir(destination)&&!(troupes&&portDe(s,destination,royaume)))return refus('Choisissez un comptoir sur la côte ou un port de retour.');
  if(!outremer(place,destination))return refus('La ligne relie l’Occident au Levant.');
  if(missions(s,royaume).some(c=>(c.mission==='course')===course))return refus(course?'Corsaire déjà en mer.':'Cargo en mer. Attendez son retour.');
  if(typeof achat!=='boolean'||(achat&&mission!=='commerce'))return refus('Échange invalide.');
  if(escorte!==undefined&&typeof escorte!=='boolean')return refus('Choix d’escorte invalide.');
  if(escorte&&mission!=='commerce')return refus('Seul le fret nécessite une escorte.');
  if(troupes){
    if(effectif(troupes)>MER.places)return refus('Le cargo embarque au plus '+MER.places+' soldats.');
    if(protegee(s,destination))return refus('La trêve protège la destination.');
  }else if(course){
    if(!r.flotte.corsaire)return refus('Construisez le Noroît.');
  }else if(mission==='commerce'){
    const proprio=s.places[destination].proprio;
    if(proprio&&proprio!==royaume)return refus('Comptoir occupé par un rival.');
    if(escorte&&!r.flotte.croiseur)return refus('Construisez le Fer-de-Houle.');
    const {cle,quantite}=fret(destination,achat,false);
    if(r.ressources[cle]<quantite)return refus('Il faut '+quantite+' '+(cle==='ble'?'blé':cle)+' pour remplir la cale.');
    if(escorte&&r.ressources.or-(cle==='or'?quantite:0)<MER.escorte)return refus('Or insuffisant pour l’escorte.');
  }else return refus('Mission inconnue.');
  return {ok:true};
}
export function appareiller(s,{royaume,place,destination,mission,escorte=false,achat=false},armee){
  const r=s.royaumes[royaume],id='n'+s.prochainId++;
  if(mission==='commerce'){
    const {cle,quantite}=fret(destination,achat,false);
    r.ressources[cle]-=quantite;
  }
  if(escorte)r.ressources.or-=MER.escorte;
  s.convois[id]={id,royaume,place,destination,mission,debut:s.pas,duree:dureeMer(s,place,mission),
    escorte,achat,prise:false,...armee};
  return {convoi:id};
}
function escale(s,c){
  const {destination:id,royaume}=c,proprio=s.places[id].proprio,nom=PLACES[id].nom;
  if(c.mission==='passage'){
    if((proprio!==c.proprio&&proprio!==royaume)||protegee(s,id)){
      noter(s,'marine','Débarquement annulé à '+nom+' après changement de contrôle ou trêve. Retour des troupes.',[royaume]);
      return;
    }
    const {x,y}=PLACES[id],cle='a'+s.prochainId++;
    const m={id:cle,royaume,x,y,troupes:c.troupes,blesses:troupesVides(),route:[],cible:{genre:'place',id},combat:null,vivres:1-c.duree/LOGISTIQUE.autonomiePas,camions:0};
    if(c.general)Object.assign(m,{general:c.general,grade:grade(s,royaume,c.general)});
    s.marches[cle]=m;
    delete c.troupes;delete c.general;
    noter(s,'marine',effectif(m.troupes)+' soldats débarquent à '+nom+'.',[royaume]);
  }
  if(c.mission!=='commerce')return;
  if(proprio&&proprio!==royaume){
    c.refoule=true;
    noter(s,'marine',nom+' est tombé. Le cargo revient avec sa cargaison.',[royaume]);
    return;
  }
  const pirate=Object.values(s.convois).find(v=>v.mission==='course'&&!v.prise&&v.royaume!==royaume&&v.destination===id&&s.pas>=v.debut+v.duree&&s.pas<finMer(v)-v.duree);
  if(!pirate)return;
  if(!c.escorte){c.prise=pirate.prise=true;pirate.achat=c.achat;}
  noter(s,'marine',nom+(c.escorte?' · Le croiseur repousse le corsaire.':' · Cargaison saisie par le corsaire de '+ROYAUMES[pirate.royaume].court+'.'),[royaume,pirate.royaume]);
}
function decharger(s,c){
  const {royaume,place,destination,mission}=c,r=s.royaumes[royaume];
  const retour=s.places[place].proprio===royaume?place:ROYAUMES[royaume].cite;
  let bilan=retour===place?'Retour à ':'Port perdu, dérouté vers ';
  bilan+=PLACES[retour].nom+' · ';
  if(c.troupes){
    for(const [t,n] of Object.entries(c.troupes))s.places[retour].garnison[t]+=n;
    bilan+='troupes rapatriées.';
  }else if(mission==='passage')bilan+='cargo disponible.';
  else if(c.refoule||c.prise===(mission==='course')){
    const {cle,quantite}=fret(destination,c.achat,!c.refoule);
    r.ressources[cle]+=quantite;
    bilan+=(c.refoule?'restitution de ':c.prise?'prise de ':'livraison de ')+quantite+' '+(cle==='ble'?'blé':cle)+'.';
  }else bilan+=mission==='course'?'patrouille sans prise.':'cargaison perdue.';
  if(s.joueur===royaume)noter(s,'marine',bilan,[royaume]);
  delete s.convois[c.id];
}
export function avancerMarine(s){
  for(const c of Object.values(s.convois)){
    if(s.pas===c.debut+c.duree)escale(s,c);
    if(s.pas>=finMer(c))decharger(s,c);
  }
  for(const r of Object.values(s.royaumes)){
    const ch=r.flotte.chantier;
    if(ch&&s.pas>=ch.fin){
      r.flotte[ch.navire]=true;r.flotte.chantier=null;
      noter(s,'marine',MER.chantier[ch.navire].nom+' entre en service.',[r.id]);
    }
  }
}
