// Les mêmes figurines et décors servent à la carte, aux boutons et aux fiches.
import { agglomeration, village } from './sprites.js';
import { forme, disque, soldat } from './soldats.js';
import { navire } from './navires.js';
import { blinde } from './blindes.js';

export const scene = (sujet,niveau=1) => '<canvas class="fresque" width="720" height="180" aria-hidden="true" data-sujet="'+sujet+'" data-niveau="'+niveau+'"></canvas>';
export const medaille = sujet => '<canvas class="medaille" width="120" height="120" data-sujet="'+sujet+'" aria-hidden="true"></canvas>';
const tracees=new WeakMap();

function paysage(c,soir){
  const ciel=c.createLinearGradient(0,0,0,69);
  ciel.addColorStop(0,soir?'#ff9b73':'#62bbd3');ciel.addColorStop(1,'#ffecb6');
  c.fillStyle=ciel;c.fillRect(0,0,360,90);
  disque(c,268,30,22,'#fff6bc');
  forme(c,'M-3 15H20Q28 5 41 13Q55 11 62 17H89L108 20H-3ZM145 26H168Q178 19 186 24Q204 19 211 26H235L250 29H136ZM246 22H282L293 19H308Q321 10 332 17L360 16V23Z','#fff8d9');
  forme(c,'M0 56V31L46 15 76 34 85 29 118 46 149 31 182 46 222 35 246 49 273 39 288 43 325 27 360 42V64Z','#80a6a4');
  forme(c,'M15 27 46 15 66 28 44 21 41 26 36 22ZM310 34 325 27 339 33 325 31 320 35Z','#fff5dc');
  forme(c,'M0 37Q64 56 100 48T175 52Q249 40 270 49T360 37V75H0Z','#477c76');
  for(let i=0;i<42;i++){
    const x=i*9-4,y=(i*17%12)+34+10*Math.sin(x*.014);
    c.fillStyle=i%2?'#2d6159':'#578760';c.beginPath();c.moveTo(x,y);c.lineTo(x-7,64);c.lineTo(x+7,64);c.fill();
  }
  forme(c,'M0 58Q69 51 149 61T360 52V90H0Z','#c6cc6b');
  forme(c,'M0 62Q113 51 219 76L288 90H0Z','#e7b259');
  forme(c,'M0 68L100 61 47 67 0 76ZM0 83L147 63 48 90H21L113 69Z','#f4d276');
  forme(c,'M360 60Q296 57 229 68T96 90H360Z','#7eaa59');
  forme(c,'M134 90Q149 80 222 72T244 60L227 56Q254 57 259 63Q273 70 222 77T196 90Z','#f3d996');
  for(const x of [3,20,330,346,363]){
    const y=25+(x*19%18);
    c.save();c.translate(x,y);
    forme(c,'M0 0L-9 24H-6L-14 40H-9L-17 55H17L8 40H13L5 24H9Z','#26564a');
    forme(c,'M0 0L-9 24H-6L-14 40H-9L-17 55L-4 49L2 17Z','#488759');
    c.restore();
  }
}

function figurine(c,sujet,ton){
  if(sujet==='artillerie'||sujet==='cavalerie'){
    c.translate(-2,12);c.scale(.66,.66);blinde(c,0,ton,sujet==='artillerie',false);
  }else{
    c.translate(-2,18);c.scale(1.48,1.48);soldat(c,.08,ton,sujet);
  }
}
function peindre(c,sujet,niveau,ton,grand){
  c.lineCap=c.lineJoin='round';
  if(grand&&['cargo','croiseur','corsaire'].includes(sujet)){
    const g=c.createLinearGradient(0,0,0,90);
    g.addColorStop(0,'#83ced3');g.addColorStop(.58,'#ffe5ac');g.addColorStop(.6,'#50c0be');g.addColorStop(1,'#156078');
    c.fillStyle=g;c.fillRect(0,0,360,90);
    disque(c,287,30,18,'#fff7c0');
    forme(c,'M0 26L56 39L78 35L141 53H0ZM247 54L303 43L319 46L360 25V55Z','#629c98');
    forme(c,'M0 31L44 43L63 41L91 54H0ZM305 54L360 37V55Z','#2e696e');
    forme(c,'M327 46L329 20H336L339 45Z','#fff1ce');
    forme(c,'M326 23L332 15L339 23ZM328 32H337L338 37H327Z','#bf4538');
    for(let i=0;i<38;i++){c.fillStyle='#fffee98a';c.fillRect((i*71)%359,57+(i*19)%32,8+i%17,1);}
    c.translate(181,74);c.scale(1.02,.92);navire(c,sujet,ton,0);return;
  }
  if(grand){
    paysage(c,sujet==='village');
    c.translate(185,65);
    if(sujet==='village'){
      c.scale(2.4,2.4);village(c,niveau);
    }else if(sujet==='ville'||sujet==='cite'){
      const k=sujet==='cite'?1.35:1.9;
      c.scale(k,k);agglomeration(c,niveau,ton,sujet==='cite');
      if(sujet==='cite')forme(c,'M1-36V-44L17-42L13-39L17-36Z',ton,'#28404b',.65);
    }else{
      c.translate(-12,-18);c.scale(2.1,2.1);figurine(c,sujet,ton);
    }
    return;
  }
  c.translate(30,30);
  const fond=c.createLinearGradient(0,-24,0,26);
  fond.addColorStop(0,'#83bdc1');fond.addColorStop(1,'#234a61');
  disque(c,0,1,27,'#71452c');disque(c,0,-1,26,'#e1a34b','#553d2b',1.3);
  disque(c,0,-2,24.5,'#fff2b0');disque(c,0,-2,22.3,fond,'#925832',1.1);
  if(sujet==='marine'){
    forme(c,'M-19 0L-8 -3L0 -7L9 -3L19 0L11 12H-10Z','#f1dc9d','#132937',2);
    forme(c,'M-10 -4V-12H9V-4L0 -7Z','#f9f1d4','#132937',1.8);
    forme(c,'M-6 -9H6M0 -17V-12M0 -5V9',null,'#162e39',2);
    forme(c,'M-19 12Q-15 9 -9 12T0 12T10 12T20 12',null,'#99f7ea',3);
  }else if(sujet==='ville'){
    c.translate(0,5);c.scale(.67,.67);agglomeration(c,2,ton,true);
  }else if(sujet==='ordre'){
    forme(c,'M-18 17 L-7 -16 L-3 -17 L-12 18Z','#e6bf7d','#442e25',1.6);
    forme(c,'M-7 -16 C4 -24 7 -8 21 -14 L13 3 C2 11 0 -7 -12 3Z','#a22f27','#472729',1.6);
    forme(c,'M-6 -15 C4 -22 8 -6 20 -13 L15 -5 Q9 0 3 -6 L-9 -6Z','#f65c39');
    forme(c,'M0-15L2-11L7-10L3-8L3-4L-1-8L-5-7L-3-11Z','#ffe79f');
  }else if(sujet==='batir'){
    forme(c,'M-16 15L5-12L11-7L-9 20Z','#a35829','#452c24',2);
    forme(c,'M-14 15L6-10L8-9L-12 17Z','#f4ba67');
    forme(c,'M-15-9Q-4-25 8-17L20-7L11 3L1-7L-1-11L-3-13Z','#7a92a4','#263345',2);
    forme(c,'M-14-10Q-4-23 6-16L16-8L12-5L2-13L-4-15Z','#f0f5dd');
  }else if(sujet==='gerer'||sujet==='journal'){
    forme(c,'M-14-16L12-19L16 13L-11 17Z','#984631','#52261a',2);
    forme(c,'M-12-17L11-19L13 10L-9 13Z','#ffebac','#6a4026',1.6);
    forme(c,'M-7-10L6-11M-6-5L7-6M-6 0L6-1M-5 5L0 4',null,'#9b7147',1.65);
    disque(c,10,9,7,'#be352c','#752b26');disque(c,10,8,4,'#e65b35','#ffd578');
  }else if(sujet==='monde'){
    disque(c,0,-2,17,'#eed899','#4b3929',1.7);
    forme(c,'M-12 9L-4-7L12-14L4 2Z','#ede9d1','#634d36',1.5);
    forme(c,'M-4-7L12-14L4 2Z','#e14730');
    disque(c,0,-2,3,'#765031','#ffec93');
  }else figurine(c,sujet,ton);
}
export function illustrer(element,ton){
  for(const toile of element.querySelectorAll('canvas[data-sujet]')){
    const {sujet,niveau}=toile.dataset, cle=sujet+':'+niveau+':'+ton;
    if(tracees.get(toile)===cle)continue;
    const c=toile.getContext('2d');c.save();c.clearRect(0,0,toile.width,toile.height);
    c.scale(2,2);peindre(c,sujet,Number(niveau)||1,ton,toile.width===720);
    c.restore();tracees.set(toile,cle);
  }
}
