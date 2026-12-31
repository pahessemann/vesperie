// Le site appartient au territoire. Les ingénieurs restent mobilisables et leur départ suspend le chantier.
import { MONDE } from './monde.js';
import { TRAVAUX, UNITES, LOGISTIQUE, COMBAT } from './regles.js';
import { zoneEn, terrainEn, trouverRoute } from './chemins.js';
import { PLACES, IDS_PLACES, disponibles, manque, combatDe, noter } from './etat.js';

export const urbaine = id => ['cite','ville'].includes(PLACES[id]?.genre);
const siteParPlace = new Map();
const pas = MONDE.maille;
export function sites(id) {
  if (siteParPlace.has(id)) return siteParPlace.get(id);
  const p = PLACES[id], ville=urbaine(id)?p:null, locaux = {ecole:ville,caserne:ville,aerodrome:ville};
  locaux.mine = MONDE.gisements.find(g=>['or','fer'].includes(g.genre) && zoneEn(g.x,g.y)===p.territoire);
  const eau = (x,y)=>terrainEn(x,y)==='m';
  let quai = Infinity;
  for(let y=pas/2;y<MONDE.hauteur;y+=pas)for(let x=pas/2;x<MONDE.largeur;x+=pas){
    if(zoneEn(x,y)!==p.territoire || !['p','f','c'].includes(terrainEn(x,y)))continue;
    const d=Math.hypot(p.x-x,p.y-y);
    if(d<80 || (locaux.mine && Math.hypot(locaux.mine.x-x,locaux.mine.y-y)<60)) continue;
    if(d<quai && (eau(x-pas,y)||eau(x+pas,y)||eau(x,y-pas)||eau(x,y+pas))){
      locaux.port={x,y};quai=d;
    }
  }
  for(const [type,dx,dy] of [['usine',110,-70],['ferme',-100,90]]){
    let meilleur=Infinity;
    for(let i=-12;i<=12;i++)for(let j=-12;j<=12;j++){
      const x=p.x+i*pas,y=p.y+j*pas,d=Math.hypot(i*pas-dx,j*pas-dy);
      if(d>=meilleur || zoneEn(x,y)!==p.territoire || terrainEn(x,y)!=='p' || Math.hypot(i*pas,j*pas)<85) continue;
      if(Object.values(locaux).some(q=>q && Math.hypot(q.x-x,q.y-y)<68) || MONDE.camps.some(q=>Math.hypot(q.x-x,q.y-y)<70))continue;
      locaux[type]={x,y};meilleur=d;
    }
  }
  siteParPlace.set(id,locaux);
  return locaux;
}

const routes = new Map();
const caseDe=(x,y)=>Math.floor(x/pas)+MONDE.colonnes*Math.floor(y/pas);
// Les voies relient des villes voisines. Elles empruntent un chemin praticable entièrement chez elles.
export function ligne(a,b) {
  if(typeof a!=='string'||typeof b!=='string'||!urbaine(a)||!urbaine(b)||a===b)return null;
  if(a>b)return ligne(b,a);
  const cle=a+'-'+b;
  if(routes.has(cle))return routes.get(cle);
  const p=PLACES[a],q=PLACES[b], debut=[p.x,p.y];
  const route=trouverRoute(debut,[q.x,q.y]);
  const cases=new Set(), zones=[p.territoire,q.territoire];
  let valide=Boolean(route),[x,y]=debut;
  for(const [u,v] of route?.points||[]){
    const n=Math.max(1,Math.ceil(Math.hypot(u-x,v-y)/(pas/4)));
    for(let k=0;k<=n;k++){
      const xx=x+(u-x)*k/n, yy=y+(v-y)*k/n;
      if(!zones.includes(zoneEn(xx,yy))) {valide=false;break;}
      cases.add(caseDe(xx,yy));
    }
    if(!valide)break;
    x=u;y=v;
  }
  const voie=valide?{cle,a,b,cases,points:[debut,...route.points]}:null;
  routes.set(cle,voie);
  return voie;
}
export function destinations(state,id) {
  if(!urbaine(id))return [];
  return IDS_PLACES.filter(b=>state.places[b].proprio===state.places[id].proprio && ligne(id,b));
}
export function surRail(state,royaume,x,y) {
  if(!state.voies?.length)return false;
  const cell=caseDe(x,y);
  return state.voies.some(([a,b])=>state.places[a].proprio===royaume && state.places[b].proprio===royaume && ligne(a,b).cases.has(cell));
}
export function dureeLot(state,royaume,type,n) {
  const camion=type==='camion', cle=camion?'usine':'ecole';
  const base=camion?LOGISTIQUE.camion.pasPar10/10:UNITES[type].pasPar100/100;
  const equipe=IDS_PLACES.some(id=>state.places[id].proprio===royaume && state.places[id].batiments?.[cle]);
  return Math.ceil(n*base*(equipe?TRAVAUX[cle].delai:1));
}
export function equipeLocale(state,id) {
  const royaume=state.places[id].proprio;
  let n=disponibles(state,id).ingenieurs;
  for(const m of Object.values(state.marches)){
    if(m.royaume!==royaume || m.combat || m.route.length || m.repli>=state.pas || !m.troupes.ingenieurs) continue;
    if(zoneEn(m.x,m.y)!==PLACES[id].territoire)continue;
    if(Object.values(state.ouvrages).some(o=>o.chantier && o.royaume===royaume && Math.hypot(m.x-o.x,m.y-o.y)<=COMBAT.portee))continue;
    n+=m.troupes.ingenieurs;
  }
  return n;
}
export function interruption(state,id,type,destination){
  if(combatDe(state,'place',id))return 'La place est attaquée.';
  if(type==='rail' && state.places[destination]?.proprio!==state.places[id].proprio) return 'Reprenez la ville d’arrivée.';
  const n=TRAVAUX[type].ingenieurs;
  return equipeLocale(state,id)<n ? n+' ingénieurs requis dans la garnison ou à l’arrêt sur ce territoire.' : '';
}
export function verifierTravaux(state,{place:id,batiment:type,destination},p){
  const refus=raison=>({ok:false,raison});
  if(typeof type!=='string'||!Object.hasOwn(TRAVAUX,type))return refus('Chantier inconnu.');
  if(p.projet)return refus('Un chantier civil est en cours.');
  if(type==='rail'){
    const v=ligne(id,destination);
    if(!v || state.places[destination].proprio!==p.proprio)return refus('Reliez deux villes voisines sur vos terres.');
    if(state.voies?.some(([a,b])=>a===v.a&&b===v.b) || (state.places[destination].projet?.type==='rail' && state.places[destination].projet.destination===id)) return refus('Ces villes sont déjà reliées ou en cours de liaison.');
  }else{
    if(type==='caserne'&&PLACES[id].genre==='cite')return refus('La capitale possède déjà une caserne.');
    if(p.batiments?.[type])return refus('Déjà construit.');
    if(!sites(id)[type])return refus(({port:'Un littoral est nécessaire.',mine:'Aucun gisement de fer ou d’or.',ecole:'Réservée aux villes et capitales.'})[type]||'Aucun terrain adapté.');
  }
  const raison=interruption(state,id,type,destination);
  if(raison)return refus(raison);
  return manque(state.royaumes[p.proprio].ressources, TRAVAUX[type].cout)?refus('Ressources insuffisantes.'):{ok:true};
}
export function avancerProjet(state,id,p){
  const {type,destination}=p.projet;
  if(type==='rail' && state.places[destination].proprio!==p.proprio){
    delete p.projet;
    noter(state,'chantier','Liaison de '+PLACES[id].nom+' annulée après la perte de '+PLACES[destination].nom+'.',[p.proprio]);
    return;
  }
  if(interruption(state,id,type,destination) || --p.projet.reste>0)return;
  if(type==='rail'){
    const {a,b}=ligne(id,destination);
    (state.voies??=[]).push([a,b]);
  }else (p.batiments??={})[type]=type==='mine'?sites(id).mine.genre:true;
  delete p.projet;
  noter(state,'chantier',TRAVAUX[type].nom+' en service à '+PLACES[id].nom+(destination?' vers '+PLACES[destination].nom:'')+'.',[p.proprio]);
}
