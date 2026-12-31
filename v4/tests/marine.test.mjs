import { ui, choisir, ouvrirAssaut, choisirSource, repartirEnvoi, diriger, actualiserVise, donner } from '../src/ui/jeu.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { nouvellePartie, revenus, capacite, effectif, disponibles, ROYAUMES } from '../src/moteur/etat.js';
import { appliquerOrdre } from '../src/moteur/ordres.js';
import { avancer } from '../src/moteur/pas.js';
import { nombreArmees } from '../src/moteur/commandement.js';
import { MER, TEMPS, CITE } from '../src/moteur/regles.js';
import { LEVANT } from '../src/moteur/monde.js';
import { terrainEn } from '../src/moteur/chemins.js';
import { avancerMarine, routeMer, finMer, positionMer } from '../src/moteur/marine.js';
import { texteSauvegarde, validerPartie } from '../src/ui/sauvegarde.js';

function partie(){
  const s=nouvellePartie();
  for(const id of ['r2','r3','r4','r5'])s.royaumes[id].vivant=false;
  return s;
}
function jouer(s,n,absent=false){for(let i=0;i<n;i++)avancer(s,absent);return s;}
function ordre(s,o){return appliquerOrdre(s,{royaume:'r1',place:'c01',...o});}
function envoyer(s,o){
  const res=ordre(s,o);assert.ok(res.ok,res.raison);return s.convois[res.convoi];
}
const commerce={type:'mer',mission:'commerce',destination:'l07'};
const passage={type:'envoyer',cible:{genre:'place',id:'l04'},troupes:{infanterie:2000,cavalerie:400,artillerie:200}};
const relire=s=>validerPartie(texteSauvegarde(s,12500)).state;

test('chaque royaume peut rejoindre les trois comptoirs en pleine mer dans les deux sens',()=>{
  assert.equal(LEVANT.length,8);
  for(const {cite} of Object.values(ROYAUMES))for(const destination of Object.keys(MER.marches)){
    const points=routeMer(cite,destination);
    assert.deepEqual(routeMer(destination,cite),points.slice().reverse());
    assert.ok(points.length>1);
    const c={mission:'commerce',duree:MER.aller,debut:0,place:cite,destination};
    for(let i=0;i<points.length*10;i++){
      const p=positionMer(c,MER.aller*i/(points.length*10));
      assert.equal(terrainEn(p.x,p.y),'m',cite+' vers '+destination);
    }
  }
});
test('le troc réserve le blé puis livre une seule fois après la rotation, même hors ligne',()=>{
  const s=partie(),r=s.royaumes.r1;
  const c=envoyer(s,commerce);
  assert.equal(r.ressources.ble,2000);
  assert.equal(ordre(s,commerce).ok,false);
  assert.equal(ordre(s,passage).ok,false);
  jouer(s,finMer(c)-1,true);
  assert.equal(r.ressources.fer,1225);
  const a=relire(s);jouer(a,1,true);jouer(s,1,true);
  assert.deepEqual(a,s);assert.equal(r.ressources.fer,1450);
  assert.equal(Object.keys(s.convois).length,0);
  assert.ok(s.journal.some(e=>e.texte.includes('livraison de 200 fer')));
  jouer(s,1);assert.equal(r.ressources.fer,1450);
});
test('la flotte se construit avec des matériaux, le croiseur se mobilise à la demande et consomme de l’or',()=>{
  const s=partie(),r=s.royaumes.r1;
  assert.ok(ordre(s,{type:'navire',navire:'croiseur'}).ok);
  assert.equal(r.ressources.fer,500);
  assert.equal(ordre(s,{type:'navire',navire:'corsaire'}).ok,false);
  assert.deepEqual(relire(s),s);
  jouer(s,MER.chantier.croiseur.pas);
  assert.ok(r.flotte.croiseur);
  assert.equal(ordre(s,{type:'navire',navire:'croiseur'}).ok,false);
  const or=r.ressources.or;
  assert.equal(envoyer(s,{...commerce,escorte:true}).escorte,true);
  assert.equal(r.ressources.or,or-MER.escorte);
});
for(const escorte of [true,false])test('piraterie avec escorte '+escorte+' · une seule cargaison, aucune duplication',()=>{
  const s=partie(),r=s.royaumes.r2;
  r.vivant=true;r.flotte.corsaire=true;s.royaumes.r1.flotte.croiseur=escorte;
  const v=envoyer(s,{type:'mer',mission:'course',royaume:'r2',place:'c02',destination:'l07'});
  const c=envoyer(s,{...commerce,escorte});
  jouer(s,MER.aller,true);
  assert.equal(v.prise,!escorte);assert.equal(c.prise,!escorte);
  assert.deepEqual(relire(s),s);
  jouer(s,finMer(c)-s.pas,true);
  assert.equal(s.royaumes.r1.ressources.fer,1250+(escorte?200:0));
  jouer(s,finMer(v)-s.pas-1,true);
  const avant=r.ressources.fer;
  // Isoler le déchargement du butin terrestre et des revenus du même pas.
  s.pas++;avancerMarine(s);
  assert.equal(r.ressources.fer-avant,escorte?0:200);
  assert.ok(!s.convois[v.id]);
});
test('si le comptoir est pris avant l’escale, la cale revient avec le blé',()=>{
  const s=partie(),c=envoyer(s,commerce);
  s.places.l07.proprio='r2';
  jouer(s,finMer(c));
  assert.equal(s.royaumes.r1.ressources.ble,4100);
  assert.equal(s.royaumes.r1.ressources.fer,1250);
});
test('le port bâti accélère les rotations et sa perte déroute la livraison vers la capitale',()=>{
  const s=partie();
  const id='v01';s.places[id].proprio='r1';
  assert.equal(ordre(s,{...commerce,place:id}).ok,false);
  s.places[id].batiments={port:true};
  const c=envoyer(s,{...commerce,place:id});
  assert.equal(c.duree,MER.port);s.places[id].proprio='r2';jouer(s,finMer(c));
  assert.match(s.journal.at(-1).texte,/dérouté vers Brumeval/);
});
test('passage militaire, rations, débarquement, siège et garnison d’occupation',()=>{
  const s=partie(),net=revenus(s,'r1').ble,c=envoyer(s,passage);
  assert.equal(nombreArmees(s,'r1'),1);
  assert.equal(effectif(s.places.c01.garnison),1600);
  assert.ok(revenus(s,'r1').ble<net);
  jouer(s,c.duree-1);
  const b=relire(s);
  jouer(s,1);const m=Object.values(s.marches)[0];
  assert.ok(m.vivres<1);assert.ok(m.combat);
  assert.equal(nombreArmees(s,'r1'),1);
  assert.deepEqual(relire(s),s);
  jouer(s,200);jouer(b,201);assert.deepEqual(s,b);
  const p=s.places.l04;
  assert.equal(p.proprio,'r1');assert.ok(p.blocage);
  assert.equal(effectif(disponibles(s,'l04')),0);
  assert.equal(effectif(p.garnison),Math.ceil((effectif(m.troupes)+effectif(p.garnison))/10));
});
test('changement de drapeau en cours de traversée, les troupes reviennent intactes',()=>{
  const s=partie(),c=envoyer(s,passage);s.places.l04.proprio='r2';
  jouer(s,finMer(c));
  assert.equal(effectif(s.places.c01.garnison),4200);assert.equal(nombreArmees(s,'r1'),0);
});
test('la trêve empêche un débarquement adverse et préserve le contingent',()=>{
  const s=partie();s.royaumes.r2.vivant=true;s.places.l04.proprio='r1';
  const c=envoyer(s,{...passage,royaume:'r2',place:'c02'});
  jouer(s,c.duree,true);
  assert.equal(s.places.l04.proprio,'r1');assert.ok(c.troupes);
  assert.ok(s.journal.some(e=>e.texte.includes('Débarquement annulé')));
});
test('retour du Levant à la garnison, même coût humain au départ et à l’arrivée',()=>{
  const s=partie();s.places.l04.proprio='r1';
  const c=envoyer(s,{...passage,place:'l04',troupes:{infanterie:300},cible:{genre:'place',id:'c01'}});
  jouer(s,c.duree);assert.equal(effectif(s.places.c01.garnison),4500);
});
test('un cargo refuse le surnombre, les soldats indisponibles et les ordres incohérents',()=>{
  const s=partie();s.places.c01.travail=1;
  assert.ok(!ordre(s,passage).ok);
  s.places.c01.travail=0;s.places.c01.garnison.infanterie=8000;
  assert.ok(!ordre(s,{...passage,troupes:{infanterie:5001}}).ok);
  for(const destination of ['__proto__','l05',{},null])assert.ok(!ordre(s,{...commerce,destination}).ok);
  assert.ok(!ordre(s,{...commerce,mission:'passage'}).ok);
  assert.ok(!ordre(s,{...commerce,mission:'course'}).ok);
  s.royaumes.r1.ressources.ble=999;
  assert.ok(!ordre(s,commerce).ok);
});
test('une sauvegarde corrompue ne crée ni navire ni ressource',()=>{
  const s=partie(),c=envoyer(s,commerce);
  for(const modif of [{duree:0},{destination:'l05'},{prise:true},{mission:'passage'},{escorte:true},{debut:50}]){
    const t=structuredClone(s);Object.assign(t.convois[c.id],modif);
    assert.throws(()=>relire(t));
  }
});
test('l’agrandissement des dépôts permet tous les paliers, le surplus acquis demeure',()=>{
  const s=partie(),r=s.royaumes.r1;r.ressources.bois=99999;
  jouer(s,TEMPS.pasParMinute);assert.equal(r.ressources.bois,99999);
  for(const p of CITE.paliers.slice(1)){
    const max=capacite(s,'r1');
    for(const [k,n] of Object.entries(p.cout))assert.ok(max[k]>=n);
    r.palier++;
  }
});
test('les IA utilisent la même cale et cherchent une route marchande',()=>{
  const s=nouvellePartie();
  jouer(s,2*TEMPS.pasParHeure);
  assert.ok(Object.values(s.royaumes).some(r=>r.memoire.echange));
});

test('sur mobile le raccourci de remplissage respecte les 5 000 places, puis le cargo part',()=>{
  Object.assign(ui,{state:nouvellePartie(),pret:true,essai:true});
  ui.state.places.c01.garnison.infanterie=30000;
  const cible={genre:'place',id:'l04'};
  choisir(cible);ouvrirAssaut();choisirSource('place','c01');
  assert.equal(effectif(ui.envoi.troupes),2500);
  repartirEnvoi(100);assert.equal(effectif(ui.envoi.troupes),5000);
  diriger(cible);actualiserVise();
  assert.equal(ui.vise.refus,null);assert.equal(ui.vise.trajet,MER.transport);
  donner(cible);
  assert.equal(ui.panneauGlobal,'marine');
  assert.equal(effectif(Object.values(ui.state.convois)[0].troupes),5000);
});

test('rachat de blé, pas de profit circulaire et frais d’escorte inclus',()=>{
  const s=partie(),r=s.royaumes.r1;
  r.flotte.croiseur=true;
  const vente=envoyer(s,commerce);
  jouer(s,finMer(vente));
  const avant={...r.ressources},c=envoyer(s,{...commerce,achat:true});
  assert.equal(avant.fer-r.ressources.fer,400);
  assert.deepEqual(relire(s),s);
  jouer(s,finMer(c)-s.pas);
  assert.equal(r.ressources.ble-avant.ble,2100);
  assert.equal(r.ressources.fer,1000+20*25-200);
  r.ressources.or=210;
  assert.ok(!ordre(s,{...commerce,destination:'l04',achat:true,escorte:true}).ok);
  assert.equal(r.ressources.or,210);
});
test('un corsaire qui intercepte un achat ramène du blé, jamais du fer',()=>{
  const s=partie(),r=s.royaumes.r2;
  r.vivant=true;r.flotte.corsaire=true;
  const v=envoyer(s,{type:'mer',mission:'course',royaume:'r2',place:'c02',destination:'l07'});
  envoyer(s,{...commerce,achat:true});
  jouer(s,MER.aller);
  assert.deepEqual(relire(s),s);
  const avant={...r.ressources};
  s.pas=finMer(v);avancerMarine(s);
  assert.equal(r.ressources.ble-avant.ble,1000);
  assert.equal(r.ressources.fer,avant.fer);
});
test('le port fermé restitue la marchandise réellement chargée',()=>{
  const s=partie(),c=envoyer(s,{...commerce,achat:true});
  s.places.l07.proprio='r2';
  jouer(s,finMer(c));
  assert.equal(s.royaumes.r1.ressources.ble,4100);
  assert.equal(s.royaumes.r1.ressources.fer,1250);
});

