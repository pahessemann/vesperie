import test from 'node:test';
import assert from 'node:assert/strict';
import { partie, troupes } from './aides.mjs';
import { PLACES, nouvellePartie, effectif, disponibles } from '../src/moteur/etat.js';
import { GENERAUX, TRAVAUX, TYPES, UNITES, VERSION_REGLES, SAUT } from '../src/moteur/regles.js';
import { bonus, promouvoir, nombreArmees } from '../src/moteur/commandement.js';
import { jouerIA } from '../src/moteur/ia.js';
import { verifierOrdre, appliquerOrdre } from '../src/moteur/ordres.js';
import { avancer } from '../src/moteur/pas.js';
import { allure, plusLente, pasDeRoute, prevoirCombat } from '../src/moteur/marches.js';
import { texteSauvegarde, validerPartie } from '../src/ui/sauvegarde.js';
import { ecouler, partir } from '../src/ui/temps.js';
import { bilanDe } from '../src/ui/sauvegarde.js';
import { ui, pasAvantArrivee, choisir, ouvrirAssaut, choisirSource, confirmerAssaut, actualiserVise, repartirEnvoi, diriger, nettoyer, annuler } from '../src/ui/jeu.js';
import { preparerApercu } from '../src/ui/exercice.js';
import { silhouettes } from '../src/ui/corps.js';
import { ecouterCarte } from '../src/ui/entrees.js';
import { vue, centrer } from '../src/ui/vue.js';

const cible={genre:'place',id:'v25'};
function essai(){
  Object.assign(ui,{dev:true,essai:true,pret:true,state:nouvellePartie(),messages:[],mouvements:new Map(),fraction:0});
  preparerApercu('assaut');
  return ui.state;
}
const relire=s=>validerPartie(texteSauvegarde(s,5000)).state;
const jouer=(s,n)=>{for(let i=0;i<n;i++)avancer(s)};
test('Allure • toutes les compositions marchent à la vitesse de leur unité la plus lente',()=>{
  const s=partie(), p=PLACES.c01;
  const duree=t=>pasDeRoute(s,'r1',t,p,[[p.x+85,p.y]]);
  const vitesse=t=>allure(s,{...p,royaume:'r1',vivres:1,troupes:t,blesses:troupes(),camions:0});
  for(let m=1;m<(1<<TYPES.length);m++){
    const t=troupes();
    TYPES.forEach((type,i)=>{if(m&(1<<i))t[type]=type==='cavalerie'?10000:1;});
    const lente=TYPES.filter(k=>t[k]).sort((a,b)=>UNITES[a].vitesse-UNITES[b].vitesse)[0];
    const seul={...troupes(),[lente]:1};
    assert.equal(plusLente(t),lente);
    assert.equal(duree(t),duree(seul));
    assert.equal(vitesse(t),vitesse(seul));
    assert.deepEqual(new Set(silhouettes(t)),new Set(TYPES.filter(k=>t[k])));
  }
});
test('Villes • production locale parallèle, coût et livraison sur place',()=>{
  const s=essai(), p=s.places.v10;
  const former=(place,unite)=>appliquerOrdre(s,{type:'recruter',royaume:'r1',place,unite,nombre:100});
  assert.ok(!former('v25','infanterie').ok);
  assert.ok(!former('v10','paras').ok);
  const a=p.garnison.infanterie, b=s.places.c01.garnison.infanterie;
  assert.ok(former('v10','infanterie').ok);
  assert.ok(former('c01','infanterie').ok);
  assert.ok(!former('v10','infanterie').ok);
  assert.ok(former('v10','artillerie').ok);
  assert.ok(former('c01','paras').ok);
  const copie=relire(s);
  for(const etat of [s,copie])jouer(etat,60);
  assert.equal(p.garnison.infanterie,a+100);
  assert.equal(s.places.c01.garnison.infanterie,b+100);
  assert.equal(p.garnison.artillerie,580);
  assert.equal(s.places.c01.garnison.paras,1900);
  assert.deepEqual(s,copie);
});
test('Villes • construire les bâtiments débloque la formation dans cette ville',()=>{
  const s=essai(),p=s.places.v10;
  delete p.batiments;
  for(const [batiment,unite] of [['caserne','infanterie'],['aerodrome','paras'],['usine','cavalerie']]){
    const ordre={type:'recruter',royaume:'r1',place:'v10',unite,nombre:100};
    assert.ok(!verifierOrdre(s,ordre).ok);
    assert.ok(appliquerOrdre(s,{type:'amenager',royaume:'r1',place:'v10',batiment}).ok);
    assert.equal(p.projet.reste,TRAVAUX[batiment].pas);
    p.projet.reste=1;
    avancer(s);
    assert.ok(verifierOrdre(s,ordre).ok);
  }
});
test('Généraux • école, commandement exclusif, progression bornée et conservation',()=>{
  const s=essai(),m=s.marches.a1;
  const envoi={type:'envoyer',royaume:'r1',place:'c01',troupes:troupes(600),cible,general:'arden'};
  assert.ok(!verifierOrdre(s,envoi).ok);
  assert.ok(!verifierOrdre(s,{...envoi,general:'faux'}).ok);
  assert.ok(verifierOrdre(s,{...envoi,general:'sorel'}).ok);
  delete s.places.c01.batiments.ecole;
  assert.ok(!verifierOrdre(s,{...envoi,general:'sorel'}).ok);
  assert.equal(bonus(m,'arden'),GENERAUX.arden.bonus);
  for(let i=0;i<12;i++)promouvoir(s,m);
  assert.equal(m.grade,3);
  assert.ok(bonus(m,'arden')>GENERAUX.arden.bonus);
  assert.deepEqual(relire(s),s);
});
test('Généraux • les spécialités ont un effet réel et distinct',()=>{
  const s=essai(),m=s.marches.a1;
  const mesure=general=>{
    m.general=general;
    const p=prevoirCombat(s,m.troupes,cible);
    return [allure(s,m),p.pertes,p.pas];
  };
  const [v,pertes,duree]=mesure(null);
  assert.ok(mesure('vega')[0]>v);
  assert.ok(mesure('sorel')[1]<pertes);
  assert.ok(mesure('arden')[2]<duree);
});
test('Assaut • toucher une ville en ayant déjà une armée sélectionnée ne lance rien',()=>{
  const s=essai(),events={};
  choisir({genre:'marche',id:'a1'});
  Object.assign(vue,{largeur:390,hauteur:844,z:1});centrer(PLACES.v25.x,PLACES.v25.y);
  ecouterCarte({style:{},setPointerCapture(){},addEventListener(n,f){events[n]=f;}});
  for(const type of ['pointerdown','pointerup'])events[type]({type,pointerId:1,clientX:195,clientY:422,pointerType:'touch'});
  assert.equal(ui.selection.id,'v25');
  assert.equal(ui.prioritaire,'a1');
  assert.ok(!ui.vise&&!ui.envoi);
  ouvrirAssaut();choisirSource('marche','a1');actualiserVise();
  assert.equal(ui.vise.cible.id,'v25');
  assert.equal(s.marches.a1.route.length,0);
  annuler();assert.ok(ui.assaut&&!ui.vise);
  choisirSource('place','v10');assert.equal(ui.envoi.place,'v10');
  diriger(ui.assaut.cible);annuler();assert.ok(ui.envoi&&!ui.vise);
  annuler();assert.ok(ui.assaut&&!ui.envoi);
  annuler();assert.equal(ui.selection.id,'v25');
  assert.ok(!ui.assaut);
  assert.equal(nombreArmees(s,'r1'),1);
});
test('Assaut • choix direct et création depuis chacune des deux villes, une seule confirmation',()=>{
  for(const source of ['a1','v10','c01']){
    const s=essai(), deja=source==='a1';
    ouvrirAssaut();choisirSource(deja?'marche':'place',source);
    if(!deja){repartirEnvoi(100);diriger(ui.assaut.cible);}
    actualiserVise();
    const total=ui.vise.engages;
    confirmerAssaut();confirmerAssaut();
    const m=Object.values(s.marches).filter(m=>m.cible?.id==='v25');
    assert.equal(m.length,1);
    assert.equal(effectif(m[0].troupes),total);
    if(!deja)assert.equal(effectif(disponibles(s,source)),0);
    jouer(s,330);
    assert.equal(s.places.v25.proprio,'r1');
    assert.ok(s.places.v25.blocage);
  }
});
test('Assaut • annulation si la cible ou la base change de mains, ou si la marche disparaît',()=>{
  for(const id of ['v10','v25','a1']){
    const s=essai();ouvrirAssaut();
    if(id==='a1'){choisirSource('marche',id);delete s.marches[id];}
    else{choisirSource('place','v10');diriger(cible);s.places[id].proprio='r2';}
    nettoyer();confirmerAssaut();
    assert.ok(!ui.vise&&!ui.envoi);
    assert.equal(nombreArmees(s,'r1'),id==='a1'?0:1);
  }
});
test('Parachutage • pas de blindé ni camion en vol, portée, sauvegarde puis assaut',()=>{
  const s=essai();
  const o={type:'envoyer',royaume:'r1',place:'c01',cible,troupes:{paras:1500},saut:true,general:'sorel'};
  for(const err of [{place:'v10'},{cible:{genre:'place',id:'c02'}},{troupes:{paras:5,infanterie:5}},{camions:1},{cible:{genre:'point',x:200,y:250}}])assert.ok(!verifierOrdre(s,{...o,...err}).ok);
  const id=appliquerOrdre(s,o).vol;
  assert.ok(s.vols[id]&&!s.marches[id]);
  assert.equal(nombreArmees(s,'r1'),2);
  assert.equal(s.places.c01.garnison.paras,300);
  jouer(s,SAUT.pas-1);
  const copie=relire(s);
  for(const etat of [s,copie]){
    avancer(etat);
    assert.ok(etat.marches[id].combat);
    assert.equal(etat.marches[id].general,'sorel');
    assert.ok(!etat.vols[id]);
    jouer(etat,170);
  }
  assert.deepEqual(copie,s);
});
test('Allure • le délai affiché réagit au départ du dernier char lourd et à la disette',()=>{
  const s=essai(),m=s.marches.a1;
  m.route=[[m.x+300,m.y]];
  m.troupes.infanterie=0;
  const lourd=pasAvantArrivee(m);
  m.troupes.artillerie=0;
  const rapide=pasAvantArrivee(m);
  assert.ok(rapide<lourd);
  m.vivres=0;
  assert.ok(pasAvantArrivee(m)>rapide);
});
test('Assaut • une bataille ou une disette survenue pendant la prévision impose de revoir le choix',()=>{
  for(const crise of [{combat:'b12'},{vivres:0}]){
    const s=essai();ouvrirAssaut();choisirSource('marche','a1');
    Object.assign(s.marches.a1,crise);
    confirmerAssaut();
    assert.equal(ui.selection.id,cible.id);
    assert.ok(ui.assaut && !ui.vise);
    assert.equal(s.marches.a1.route.length,0);
  }
});
test('Parachutage • une trêve commencée en vol fait rentrer les soldats et libère le général',()=>{
  const s=essai(),o={type:'envoyer',royaume:'r1',place:'c01',cible,troupes:{paras:1500},saut:true,general:'sorel'};
  assert.ok(!verifierOrdre(s,{...o,cible:{genre:'place',id:['v25']}}).ok);
  const id=appliquerOrdre(s,o).vol;
  s.places.v25.proprio=s.joueur='r2';
  s.pas=s.vols[id].fin-1;
  avancer(s,true);
  assert.ok(!s.vols[id]&&!s.marches[id]);
  assert.equal(s.places.c01.garnison.paras,1800);
  assert.equal(s.places.v25.proprio,'r2');
  assert.equal(nombreArmees(s,'r1'),1);
});
test('Absence • seule la ville qui livre effectivement ses recrues figure au bilan',()=>{
  const s=essai();
  Object.assign(ui,{vitesse:1,horloge:0,vu:0,retour:null,abimee:false,bilan:bilanDe(s)});
  const r=s.royaumes.r1;
  r.recrutements=[{type:'infanterie',nombre:50,place:'c01',fin:s.pas+1},{type:'infanterie',nombre:80,place:'v10',fin:s.pas+2}];
  partir(true);
  s.places.v10.proprio='r2';
  r.recrutements.pop();
  ecouler(15000);
  assert.equal(ui.retour.resume.formes.infanterie,50);
  ui.retour=null;
});
test('Migration • un état de version 7 sans paras garde ses effectifs et ses levées',()=>{
  const s=essai();
  appliquerOrdre(s,{type:'recruter',royaume:'r1',unite:'cavalerie',nombre:300});
  delete s.royaumes.r1.recrutements[0].place;
  const ancien=JSON.stringify({version:7,horloge:1000,state:{...s,version:7}},(k,v)=>k==='paras'?undefined:v);
  const lu=validerPartie(ancien).state;
  assert.equal(lu.version,VERSION_REGLES);
  assert.equal(lu.marches.a1.troupes.paras,0);
  assert.equal(lu.places.c01.garnison.cavalerie,s.places.c01.garnison.cavalerie);
  jouer(lu,130);
  assert.equal(lu.places.c01.garnison.cavalerie,s.places.c01.garnison.cavalerie+300);
});
test('Import • refus de nombres, grades et vols altérés',()=>{
  const s=essai();s.marches.a1.grade=20;assert.throws(()=>relire(s));
  s.marches.a1.grade=1;s.vols={a8:{}};assert.throws(()=>relire(s));
  delete s.vols;s.places.c01.garnison.paras=-1;assert.throws(()=>relire(s));
});
test('IA • avec une école et des aéroportés, elle parachute des renforts sur une cible prenable',()=>{
  const s=partie({joueur:'r2'}), p=s.places.c01;
  p.batiments={ecole:true,aerodrome:true};p.garnison.paras=15000;
  jouerIA(s,'r1');
  const vol=Object.values(s.vols??{})[0];
  assert.ok(vol?.general);
  assert.equal(vol.royaume,'r1');
  assert.equal(vol.fin,SAUT.pas);
  assert.ok(vol.nombre<=15000);
});
