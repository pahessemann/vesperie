import { OCCIDENT } from './occident.js';

// Étendre chaque ligne vers l’est conserve les coordonnées des anciennes parties.
const {maille,colonnes,lignes}=OCCIDENT;
const ajout=96;
const points=[
  ['Cap-Serein',39,37,'bois'],['Fort des Brisants',61,50,'fer'],
  ['Ormeval',36,61,'ble'],['Port-Safran',25,82,'or'],
  ['Fort des Cimes',53,83,'fer'],['Écume',72,86,'bois'],
  ['Riveclaire',39,119,'fer'],['Hautes-Terres',60,111,'ble'],
];
export const DETROIT=OCCIDENT.largeur;
export const LEVANT=points.map(([nom,c,l],i)=>({
  id:'l0'+(i+1),genre:nom.startsWith('Fort')?'fort':'ville',nom,
  x:(colonnes+c+.5)*maille,y:(l+.5)*maille,territoire:'tl'+i,royaume:null,niveau:[0,3,6].includes(i)?1:2,
}));
const territoires=LEVANT.map((p,i)=>({id:p.territoire,nom:'Côte de '+p.nom,place:p.id,ressource:points[i][3]}));
const grilles={terrain:'',altitude:'',zones:''};
for(let y=0;y<lignes;y++){
  for(const k in grilles)grilles[k]+=OCCIDENT[k].slice(y*colonnes,(y+1)*colonnes);
  for(let x=0;x<ajout;x++){
    let d=Infinity,proche;
    points.forEach(([,a,b],i)=>{const r=Math.hypot(x-a,y-b);if(r<d){d=r;proche=i;}});
    const cote=Math.hypot((x-49)/33,(y-78)/60)+.095*Math.sin(y*.28+x*.13)+.043*Math.cos(x*.54-y*.37)+.032*Math.sin(y*1.4+x);
    const mer=cote>1&&d>7;
    const crete=Math.abs(x-53-5*Math.sin(y*.14));
    const haut=crete<5&&d>6&&y>35&&y<120&&Math.sin(.19*y)>-.65;
    const foret=Math.sin(x*.48+y*.12)+Math.cos(y*.36-x*.23)>.65;
    const t=mer?'m':d<3?'p':haut?'M':crete<8?'c':foret?'f':'p';
    grilles.terrain+=t;
    grilles.altitude+=mer?0:haut?8:crete<8?5:Math.max(1,Math.round(4-3*cote));
    grilles.zones+=mer?'!':String.fromCharCode(48+OCCIDENT.territoires.length+proche);
  }
}
export const MONDE={...OCCIDENT,...grilles,colonnes:colonnes+ajout,largeur:(colonnes+ajout)*maille,
  places:[...OCCIDENT.places,...LEVANT],territoires:[...OCCIDENT.territoires,...territoires]};
