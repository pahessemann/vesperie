import { sites, ligne } from '../moteur/infrastructures.js';
import { IDS_PLACES } from '../moteur/etat.js';
import { TRAVAUX } from '../moteur/regles.js';
import { vue, versEcran, visible } from './vue.js';

// Les bâtiments civils ouvrent la fiche du territoire. Ils ne dévient pas les ordres de marche.
export function* edifices(s){
  if(vue.z<.45)return;
  for(const id of IDS_PLACES){
    const p=s.places[id];
    if(!p.projet && !p.batiments)continue;
    for(const type of Object.keys(TRAVAUX)){
      if(type==='rail'||(!p.batiments?.[type] && p.projet?.type!==type))continue;
      const {x,y}=sites(id)[type];
      if(!visible(x,y))continue;
      const [u,v]=versEcran(x,y);
      const e=Math.min(1.7,Math.max(.7,vue.z));
      const dx=type==='caserne'?29:type==='ecole'?-29:0, dy=type==='aerodrome'?46:dx?25:0;
      yield {id,type,x:u+dx*e,y:v-dy*e,e,projet:p.projet?.type===type?p.projet:null};
    }
  }
}

function voie(c,a,b,active,chantier){
  c.save();
  c.beginPath();
  for(const [x,y] of ligne(a,b).points)c.lineTo(...versEcran(x,y));
  c.globalAlpha=active?1:.45;
  c.lineJoin='round';
  const w=Math.min(1.6,Math.max(.5,vue.z));
  const tracer=(couleur,largeur,pointille=[])=>{
    c.strokeStyle=couleur;c.lineWidth=largeur*w;c.setLineDash(pointille);c.stroke();
  };
  if(chantier){
    tracer('#402c26',5,[6,6]);tracer('#ffd875',2,[6,6]);
  }else{
    tracer('#684833',9,[2*w,4*w]);
    tracer('#272c31',6);tracer('#eee2c3',4);tracer('#46464a',2);
  }
  c.restore();
}
export function dessinerVoies(c,s){
  for(const [a,b] of s.voies||[]) voie(c,a,b,s.places[a].proprio===s.places[b].proprio && !!s.places[a].proprio,false);
  for(const id of IDS_PLACES){
    const projet=s.places[id].projet;
    if(projet?.type==='rail')voie(c,id,projet.destination,true,true);
  }
}

const formes=new Map();
function miniature(c,type){
  const encre='#23303a', soleil='#ffda78', pierre='#ffdfab', toit='#c85337';
  function dessiner(d,f,b=encre,w=1.3){
    if(!formes.has(d))formes.set(d,new Path2D(d));
    const p=formes.get(d);
    if(f){c.fillStyle=f;c.fill(p);}
    if(b){c.strokeStyle=b;c.lineWidth=w;c.stroke(p);}
  }
  c.lineJoin='round';c.lineCap='round';
  c.beginPath();c.ellipse(2,3,17,5,0,0,7);c.fillStyle='#19262370';c.fill();
  switch(type){
    case 'ferme':
      dessiner('M-20 1L0-6L21 1L0 10Z','#e7a535','#785c2b');
      dessiner('M-14 3L6-4M-8 5L12-2M-2 7L17 0',null,'#ffe286',2.2);
      dessiner('M-12 1V-7L-6-12L0-7V1Z',pierre);
      dessiner('M-14-6L-7-15H1L7-6H0L-6-11L-11-6Z',toit);
      dessiner('M0-6H6V0L0 1ZM-8-4H-5V1H-8Z','#804837');
      break;
    case 'usine':
      dessiner('M-11-3L-10-19H-6L-5-3ZM-3-3L-2-14H2L3-3Z',toit);
      dessiner('M-10-16H-6M-2-11H2',null,pierre,2);
      dessiner('M-15 4V-5L-6-10V-5L3-10V-5L12-10V4Z','#d58d62');
      dessiner('M-12 0H-9M-4 0H-1M4 0H8',null,encre,3);
      dessiner('M-14 4H12',null,pierre,1);
      break;
    case 'port':
      dessiner('M-19 6H14M-12 10H17',null,'#c7fcfc',2);
      dessiner('M-17-2H18L12 5H-11Z','#365c72');
      dessiner('M-8-15H-4V-2H-8ZM-12-17H12V-14H-12Z',soleil);
      dessiner('M-6-8L2-15M10-14V-7L8-6L7-8',null,encre,1.8);
      dessiner('M-12-2H7',null,toit,2);
      break;
    case 'mine':
      dessiner('M-18 4L-9-8L2-5L8-9L16 3Z','#899298');
      dessiner('M-12 4L-5-17H2L8 4H4L-2-12L-8 4Z','#d38d4b');
      dessiner('M-9-18H5V-12H-9Z',toit);
      dessiner('M-12-12H7M-9-4H5',null,encre,2);
      dessiner('M1-2H15L12 4H4Z',soleil);
      break;
    case 'aerodrome':
      dessiner('M-13 2L8-10L15-6L-5 5Z','#818c8e');
      dessiner('M-8 1L10-8',null,'#f8eaca',1);
      dessiner('M-9-2V-16',null,encre,2);
      dessiner('M-9-17L5-14L5-11L-9-12Z',toit);
      dessiner('M-5-15V-13M0-14V-12',null,pierre,2);
      break;
    case 'caserne':
      dessiner('M-11-8H10V2H-11Z',pierre);
      dessiner('M-14-6L-8-12H9L14-6Z','#65826e');
      dessiner('M-7-3H-4M5-3H7M0-3V1',null,encre,2.4);
      break;
    case 'ecole':
      dessiner('M-10-9L0-13L10-9V0L0 7L-10 0Z','#193c50',soleil,1.8);
      dessiner('M0-10L2-6H7L3-3L4 2L0-1L-4 2L-3-3L-7-6H-2Z',soleil,null);
  }
}
export function dessinerEdifices(c,s) {
  for(const {x,y,e,type,projet} of edifices(s)){
    c.save();c.translate(x,y);c.scale(e,e);
    if(projet)c.globalAlpha=.66;
    miniature(c,type);
    if(projet){
      c.globalAlpha=1;
      c.fillStyle='#182835';c.fillRect(-15,8,30,5);
      c.fillStyle='#ffd46c';c.fillRect(-14,9,28*(1-projet.reste/TRAVAUX[type].pas),3);
    }
    c.restore();
  }
}
