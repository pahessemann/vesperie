import test from 'node:test';
import assert from 'node:assert/strict';
import { partie, poser, troupes } from './aides.mjs';
import { PLACES, revenus } from '../src/moteur/etat.js';
import { VERSION_REGLES, TEMPS, TRAVAUX } from '../src/moteur/regles.js';
import { appliquerOrdre } from '../src/moteur/ordres.js';
import { avancer } from '../src/moteur/pas.js';
import { avancerProjet, ligne, dureeLot, surRail } from '../src/moteur/infrastructures.js';
import { pasDeRoute } from '../src/moteur/marches.js';
import { trouverRoute } from '../src/moteur/chemins.js';
import { texteSauvegarde, validerPartie } from '../src/ui/sauvegarde.js';
import { silhouettes } from '../src/ui/corps.js';

function chantier(){
  const s=partie();
  s.places.v25.proprio='r1';
  for(const id of ['v25','c01'])s.places[id].garnison.ingenieurs=200;
  Object.assign(s.royaumes.r1.ressources,{bois:9000,fer:9000,or:2000});
  return s;
}
const faire=(s,batiment,place='v25',destination)=>appliquerOrdre(s,{type:'amenager',royaume:'r1',place,batiment,destination});
function terminer(s,id='v25'){
  const p=s.places[id];
  p.projet.reste=1;
  avancerProjet(s,id,p);
  assert.equal(p.projet,undefined);
}
const relire=s=>validerPartie(texteSauvegarde(s,5000)).state;
test('Génie • littoral, gisement, propriétaire et financement contrôlés avant paiement',()=>{
  const s=chantier(), avant=structuredClone(s);
  for(const [type,id] of [['port','c01'],['mine','c01'],['usine','c02'],['ecole','k02'],['aucun','v25']])
    assert.equal(faire(s,type,id).ok,false);
  assert.deepEqual(s,avant);
  s.royaumes.r1.ressources.fer=0;
  assert.equal(faire(s,'usine').ok,false);
});
test('Génie • une équipe à l’arrêt suffit, départ et retour, recharge exacte',()=>{
  const s=chantier(), p=s.places.v25;
  p.garnison.ingenieurs=0;
  assert.equal(faire(s,'ferme').ok,false);
  const m=poser(s,'r1',[PLACES.v25.x,PLACES.v25.y],troupes(0,0,0,50));
  assert.ok(faire(s,'ferme').ok);
  assert.equal(faire(s,'ferme').ok,false);
  assert.equal(s.royaumes.r1.ressources.bois,9000-TRAVAUX.ferme.cout.bois);
  m.route=[[3100,800]];
  avancerProjet(s,'v25',p);
  assert.equal(p.projet.reste,TRAVAUX.ferme.pas);
  m.route=[];
  avancer(s);
  assert.equal(p.projet.reste,TRAVAUX.ferme.pas-1);
  const copie=relire(s);
  for(const etat of [s,copie])for(let i=1;i<TRAVAUX.ferme.pas;i++)avancer(etat);
  assert.deepEqual(copie,s);
  assert.ok(p.batiments.ferme);
});
test('Génie • production agricole, mine et port, effets transférés à la conquête',()=>{
  const s=chantier(), avant=revenus(s,'r1');
  for(const type of ['ferme','mine','port']){
    assert.ok(faire(s,type).ok);
    terminer(s);
    assert.ok(!faire(s,type).ok);
  }
  assert.deepEqual(revenus(s,'r1'),{...avant,ble:avant.ble+65,or:avant.or+32});
  assert.deepEqual(relire(s),s);
  s.places.v25.proprio='r2';
  const acquis=revenus(s,'r2');
  delete s.places.v25.batiments;
  assert.equal(acquis.or-revenus(s,'r2').or,32);
});
test('Génie • école et usine, durée du devis égale à la durée commandée, sans cumul',()=>{
  const s=chantier();
  for(const id of ['v25','c01'])for(const type of ['usine','ecole']){
    assert.ok(faire(s,type,id).ok);
    terminer(s,id);
  }
  assert.equal(dureeLot(s,'r1','ingenieurs',100),48);
  assert.equal(dureeLot(s,'r1','camion',10),9);
  assert.ok(appliquerOrdre(s,{type:'recruter',royaume:'r1',unite:'ingenieurs',nombre:100}).ok);
  assert.ok(appliquerOrdre(s,{type:'fabriquer',royaume:'r1',nombre:10}).ok);
  assert.equal(s.royaumes.r1.recrutements[0].fin-s.pas,48);
  assert.equal(s.royaumes.r1.fabrication.fin-s.pas,9);
});
test('Rail • voie unique, bonus sur le trajet, perte de la destination',()=>{
  const s=chantier(), route=ligne('c01','v25').points;
  const duree=()=>pasDeRoute(s,'r1',troupes(500),route[0],route.slice(1));
  const avant=duree();
  assert.ok(faire(s,'rail','v25','c01').ok);
  assert.ok(!faire(s,'rail','c01','v25').ok);
  terminer(s);
  assert.ok(!faire(s,'rail','c01','v25').ok);
  assert.ok(duree()<=avant*.55);
  assert.deepEqual(relire(s),s);
  s.places.v25.proprio='r2';
  assert.ok(!surRail(s,'r1',...route[0]));
  assert.ok(duree()>=avant);
  const autre=chantier();
  assert.ok(faire(autre,'rail','c01','v25').ok);
  autre.places.v25.proprio='r2';
  avancer(autre);
  assert.ok(!autre.places.c01.projet);
});
test('Import • anciennes parties et refus de chantiers ou de voies illisibles',()=>{
  const s=chantier();
  s.version=6;
  assert.equal(relire(s).version,VERSION_REGLES);
  for(const p of [{projet:{type:'faux',reste:1}},{batiments:{mine:'bois'}},{projet:{type:'rail',reste:2,destination:'intrus'}}]){
    const f=chantier();
    Object.assign(f.places.v25,p);
    assert.throws(()=>relire(f));
  }
  s.voies=[['v25','inconnue']];
  assert.throws(()=>relire(s));
});
test('Marche • les deux villes les plus proches de chaque capitale sont à 5–10 minutes',()=>{
  const s=partie(), villes=Object.values(PLACES).filter(p=>['cite','ville'].includes(p.genre));
  for (const p of villes.filter(v=>v.royaume)){
    const d=q=>Math.hypot(p.x-q.x,p.y-q.y);
    for(const q of villes.filter(q=>p!==q).sort((a,b)=>d(a)-d(b)).slice(0,2)){
      const a=[p.x,p.y], b=[q.x,q.y];
      const min=pasDeRoute(s,p.royaume,s.places[p.id].garnison,a,trouverRoute(a,b).points)/TEMPS.pasParMinute;
      assert.ok(min>=5&&min<=10,p.nom+' → '+q.nom+' '+min);
    }
  }
});
test('Silhouettes • chaque type présent, aucune troupe fantôme, infanterie majoritaire',()=>{
  const t=troupes(3000,900,300,200);
  assert.deepEqual(silhouettes(t,5,true),['camion','artillerie','ingenieurs','infanterie','cavalerie']);
  const groupe=silhouettes(t);
  assert.ok(groupe.filter(x=>x==='infanterie').length>groupe.length/2);
  assert.ok(silhouettes(troupes(0,500)).every(x=>x==='cavalerie'));
  assert.ok(!groupe.includes('camion'));
});
