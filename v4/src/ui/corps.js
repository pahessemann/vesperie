import { TYPES, LOGISTIQUE } from '../moteur/regles.js';
import { effectif } from '../moteur/etat.js';
import { blinde } from './blindes.js';
import { soldat, disque, forme } from './soldats.js';

const nuit='#172937',or='#ffd783',ivoire='#fff0c8';
function roue(c,x,y,k,r){
  disque(c,x,y,r,nuit,'#151c25');disque(c,x,y,r*.63,'#778686');
  disque(c,x+Math.cos(k)*r*.35,y+Math.sin(k)*r*.35,r*.23,ivoire);
}
function camion(c,k,ton){
    forme(c,'M-15-5V-16Q-12-19-9-19H1V-16H9L15-9V-4H-15Z','#48513e',nuit,1.5);
    forme(c,'M-14-14Q-14-18-9-18H0V-14Z','#bca575');
    forme(c,'M3-14H8L12-9H3Z','#92bbbe',nuit);
    forme(c,'M-14-13H0V-7H-14Z',ton,nuit);
    forme(c,'M-9-12V-8M-5-12V-8',null,ivoire,1);
    disque(c,13,-7,1.3,or);
    roue(c,-9,-3,k,3.8);roue(c,9,-3,k,3.8);
}

// Attribution proportionnelle avec au moins une figurine par type présent.
export function silhouettes(troupes,camions=0,reduit=false){
  const n=effectif(troupes);
  if(!n)return [];
  const types=TYPES.filter(k=>troupes[k]>0), file=[...types];
  const cible=reduit?types.length:Math.min(15,Math.max(3,Math.round(Math.sqrt(n/38))));
  while(file.length<cible){
    const poids=k=>troupes[k]/(file.filter(v=>v===k).length+.5);
    file.push(types.reduce((a,b)=>poids(b)>poids(a)?b:a));
  }
  if(camions>0)file.push('camion');
  if(!reduit && camions*LOGISTIQUE.camion.soldats>=n/2)file.push('camion');
  const rang=['camion','artillerie','ingenieurs','paras','infanterie','cavalerie'];
  return file.sort((a,b)=>rang.indexOf(a)-rang.indexOf(b));
}
const ordres=new Map();
function disposition(troupes,camions,reduit,chef){
  const cle=TYPES.map(t=>troupes[t]).join(',')+':'+camions+':'+reduit+':'+chef;
  if(ordres.has(cle))return ordres.get(cle);
  const file=silhouettes(troupes,camions,reduit), rangs=[];
  if(chef)file.push('general');
  // La cavalerie ouvre la marche, le train et les pièces lourdes restent en queue.
  for(const groupe of [['camion','artillerie'],['ingenieurs','paras','infanterie','general'],['cavalerie']]){
    const elements=file.filter(type=>groupe.includes(type));
    const aPied=groupe.includes('infanterie');
    const largeur=aPied?20:36;
    const max=aPied?(file.length>12?4:3):(elements.length>8?3:2);
    const n=Math.ceil(elements.length/max);
    for(let i=0;i<n;i++)rangs.push({largeur,types:elements.splice(0,Math.ceil(elements.length/(n-i)))});
  }
  const plan=[];
  for(const [j,{largeur,types}] of rangs.entries()){
    const y=(j-(rangs.length-1)/2)*23;
    for(const [k,type] of types.entries()){
      const x=(k-(types.length-1)/2)*largeur+((j%2)-.5)*5;
      plan.push({type,x,y,i:plan.length});
    }
  }
  const limite=Math.max(29,...plan.map(p=>Math.hypot(p.x,p.y)+7));
  const resultat={plan,limite};
  if(ordres.size>=80)ordres.clear();
  ordres.set(cle,resultat);
  return resultat;
}

export function rayonArmee(troupes,z) {
  const base=effectif(troupes)>850?39:31;
  return z<.45?21:Math.round(base*Math.min(1.85,.78+z*.58));
}
export function corps(c,x,y,z,o){
  const {general,cap=0,t,couleur:ton,troupes,camions=0,enMarche,enCombat}=o;
  const r=rayonArmee(troupes,z), m=Math.cos(cap), a=Math.sin(cap);
  const {plan,limite}=disposition(troupes,camions,z<.45,!!general);
  const e=r/limite;
  c.save();c.translate(x,y);c.scale(e,e);c.lineJoin='round';c.lineCap='round';
  if(enMarche){
    c.save();c.rotate(cap);
    for(let i=0;i<6;i++) {
      const v=(t*.7+i/6)%1;
      c.globalAlpha=.48*(1-v);disque(c,-20-v*30,(i%3-1)*7,3+v*5,'#eed5a0');
    }
    c.restore();
  }
  for(const p of plan){p.u=p.y*m-p.x*a;p.v=(p.y*a+p.x*m)*.8+3;}
  plan.sort((p,q)=>p.v-q.v||p.i-q.i);
  for(const p of plan){
    c.save();c.translate(p.u,p.v);c.scale(m<0?-1:1,1);
    const k=enMarche?t*8+p.i*.68:0;
    const feu=enCombat&&Math.sin(t*18+p.i*3.2)>.93;
    if(p.type==='cavalerie'||p.type==='artillerie'){
      c.scale(.54,.54);blinde(c,k,ton,p.type==='artillerie',feu);
    }else if(p.type==='camion'){c.scale(.88,.88);camion(c,k,ton);}
    else {
      soldat(c,Math.sin(k),ton,p.type);
      if(feu && p.type!=='ingenieurs' && p.type!=='general')forme(c,'M10-15L18-21L16-16L22-14L13-12Z',or);
    }
    c.restore();
  }
  c.restore();
}
