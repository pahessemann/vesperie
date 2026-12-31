import test from 'node:test';
import assert from 'node:assert/strict';
import { nouvellePartie, PLACES, ROYAUMES } from '../src/moteur/etat.js';
import { avancer } from '../src/moteur/pas.js';
import { ecouterCarte } from '../src/ui/entrees.js';
import { vue, versCarte, centrer } from '../src/ui/vue.js';
import { ui, choisir, preparerEnvoi, repartirEnvoi } from '../src/ui/jeu.js';
import { ecouler } from '../src/ui/temps.js';
import { validerPartie, texteSauvegarde, bilanDe } from '../src/ui/sauvegarde.js';
import { poser, devant, cible, troupes } from './aides.mjs';

function carte() {
  const events = {};
  ecouterCarte({ style: {}, setPointerCapture() {}, addEventListener(name, fn) { events[name] = fn; } });
  Object.assign(ui,{ state: nouvellePartie(), pret:true, essai:true, selection:null, glisse:null, envoi:null, vise:null });
  Object.assign(vue,{ largeur:800, hauteur:360, z:1 });
  centrer(2000,1200);
  return (type,id,x,y) => events[type]({ type, pointerId:id, clientX:x, clientY:y, pointerType:'touch' });
}

test('pincer pour zoomer conserve la cible sous les doigts et ne lance aucun ordre',()=>{
  const send = carte(), point = versCarte(400,180);
  ui.selection = {genre:'place',id:ROYAUMES.r1.cite};
  send('pointerdown',1,350,180);
  send('pointerdown',2,450,180);
  send('pointermove',1,300,180);
  send('pointermove',2,500,180);
  assert.equal(vue.z,2);
  assert.deepEqual(versCarte(400,180),point);
  send('pointerup',1,300,180);
  send('pointerup',2,500,180);
  assert.equal(ui.selection.id,ROYAUMES.r1.cite);
});

test('la section est sélectionnable par son extrémité et un geste annulé reste sans effet',()=>{
  const send=carte();
  ui.state.ouvrages.o1={id:'o1',genre:'section',royaume:'r1',x:2000,y:1200,angle:0};
  send('pointerdown',1,482,180);
  send('pointerup',1,482,180);
  assert.equal(ui.selection.id,'o1');
  send('pointerdown',2,560,130);
  send('pointercancel',2,560,130);
  send('pointerup',2,560,130);
  assert.equal(ui.selection.id,'o1');
});

test('fermer sous un siège et reprendre depuis le fichier restitue la chute et le bilan',()=>{
  const state=nouvellePartie(), cite=ROYAUMES.r1.cite;
  const siege=poser(state,'r2',devant(cite),troupes(20000,0,5000),cible('place',cite));
  avancer(state);
  assert.ok(siege.combat);
  const depart=Date.now()-3600000;
  Object.assign(ui,validerPartie(texteSauvegarde(state,depart,bilanDe(state))),{vu:depart,essai:true,retour:null,abimee:false,vitesse:1});
  for(let i=0;i<100 && !ui.retour?.fini;i++) ecouler(depart+3600000);
  assert.equal(ui.state.fin?.raison,'chute');
  assert.equal(ui.retour?.resume.citeTombee,true);
  assert.ok(ui.retour.resume.gueris < 100,'la fermeture de l’hôpital ne guérit pas ses patients');
  assert.ok(ui.retour.resume.perdues.includes(PLACES[cite].nom));
  const fin=ui.state.pas;
  ecouler(depart+3700000);
  assert.equal(ui.state.pas,fin);
});
import { preparerExercice } from '../src/ui/exercice.js';
import { soigner } from '../src/moteur/marches.js';
import { TEMPS } from '../src/moteur/regles.js';

test('un hôpital avec uniquement des ingénieurs soigne ses blessés',()=>{
  const s=nouvellePartie(), p=s.places[ROYAUMES.r1.cite];
  s.royaumes.r1.hopital.ingenieurs=10;
  p.blesses.ingenieurs=10;
  for (let i=1;i<=60;i++) {
    s.pas=i*TEMPS.pasParMinute;
    soigner(s);
  }
  assert.equal(p.garnison.ingenieurs,20);
});

test('exercices de frontière et de siège identiques à chaque lancement',()=>{
  const a=nouvellePartie(), ouvrage=preparerExercice(a,'frontiere');
  const o=a.ouvrages[ouvrage.id];
  assert.equal(o.chantier.fait,o.chantier.total/2);
  const reprise=validerPartie(texteSauvegarde(a,123,bilanDe(a))).state;
  for(let i=0;i<4*TEMPS.pasParHeure;i++) { avancer(a); avancer(reprise); }
  assert.equal(o.chantier,null);
  assert.deepEqual(reprise,a);
  const b=nouvellePartie();
  preparerExercice(b,'siege');
  assert.equal(Object.keys(b.combats).length,1);
  for(let i=0;i<TEMPS.pasParHeure && !b.fin;i++) avancer(b,true);
  assert.equal(b.fin?.raison,'chute');
});

import { annuler, nettoyer, diriger, actualiserVise, donner } from '../src/ui/jeu.js';
import { preparerApercu } from '../src/ui/exercice.js';
import { reserverEffectif } from '../src/ui/sprites.js';

test('un appui sur le chantier et ses ingénieurs demande de choisir avant tout ordre',()=>{
  const send=carte();
  ui.selection=preparerExercice(ui.state,'frontiere');
  const o=ui.state.ouvrages[ui.selection.id];
  centrer(o.x,o.y);
  Object.assign(ui,{fraction:0,mouvements:new Map(),choixCible:null});
  const avant=structuredClone(ui.state);
  const toucher=()=>{send('pointerdown',1,400,180);send('pointerup',1,400,180);};
  toucher();
  assert.deepEqual(ui.choixCible.map(c=>c.genre).sort(),['marche','ouvrage']);
  annuler();
  assert.equal(ui.choixCible,null);
  assert.equal(ui.selection.id,o.id);
  assert.deepEqual(ui.state,avant);
  toucher();
  delete ui.state.ouvrages[o.id];
  nettoyer();
  assert.equal(ui.choixCible,null);
  assert.equal(ui.selection,null);
});

test('la prévision conserve les troupes, la confirmation envoie une seule armée et rétablit les ordres',()=>{
  carte();
  Object.assign(ui,{dev:true,essai:false,mouvements:new Map(),fraction:0});
  preparerApercu('attaque');
  assert.equal(ui.selection,null,'une campagne normale ignore les exercices');
  ui.essai=true;
  const avant=structuredClone(ui.state);
  preparerApercu('attaque');
  actualiserVise();
  assert.equal(ui.vise.refus,null);
  assert.ok(ui.vise.prevision.pertes>0);
  annuler();
  assert.ok(ui.envoi);
  assert.deepEqual(ui.state,avant);
  const col={genre:'place',id:'k02'};
  diriger(col);
  donner(col);
  assert.equal(ui.selection.genre,'marche');
  assert.equal(ui.vise,null);
  assert.equal(ui.envoi,null);
  const m=ui.state.marches[ui.selection.id];
  ui.onglet='batir';ui.taille='mini';
  diriger({genre:'point',x:m.x-100,y:m.y});
  assert.equal(ui.onglet,'');
  assert.equal(ui.taille,'normal');
  assert.deepEqual(Object.keys(ui.state.marches),[m.id]);
});

test('les scènes de formation et de marche restent jouables sans sauvegarde',()=>{
  carte();
  Object.assign(ui,{dev:true,essai:true,mouvements:new Map(),fraction:0});
  preparerApercu('cite');
  assert.equal(ui.onglet,'troupes');
  assert.equal(ui.taille,'grand');
  preparerApercu('marche');
  const m=ui.state.marches[ui.suivre];
  assert.ok(m.route.length);
  assert.equal(ui.vitesse,8);
  assert.equal(ui.selection.id,m.id);
  assert.equal(ui.taille,'mini');
});

test('les effectifs évitent la légende de la place et les autres effectifs',()=>{
  const prises=[{x:100,debut:120,fin:155,largeur:65}];
  assert.equal(reserverEffectif(prises,114,118,66),66);
  assert.equal(reserverEffectif(prises,126,126,66),41);
  assert.equal(reserverEffectif(prises,325,126,66),126);
});


test('Déploiement • choix rapide sans ordre avant confirmation de l’assaut',()=>{
  const send=carte(), id=ROYAUMES.r1.cite;
  choisir({genre:'place',id});
  preparerEnvoi(id);
  assert.deepEqual(ui.envoi.troupes,troupes(1500,450,150));
  repartirEnvoi(25);
  assert.deepEqual(ui.envoi.troupes,troupes(750,225,75));
  repartirEnvoi(100);
  assert.deepEqual(ui.envoi.troupes,ui.state.places[id].garnison);
  centrer(PLACES.v25.x,PLACES.v25.y);
  send('pointerdown',1,400,180);
  send('pointerup',1,400,180);
  assert.equal(ui.vise.cible.id,'v25');
  assert.equal(Object.keys(ui.state.marches).length,0);
  annuler();
  assert.ok(ui.envoi);
  annuler();
  assert.equal(ui.envoi,null);
});

test('Exercice du génie • deux villes équipées et aucun changement de campagne',()=>{
  carte();
  ui.dev=true;
  preparerApercu('genie');
  assert.equal(ui.selection.id,'v25');
  assert.equal(ui.onglet,'travaux');
  assert.equal(ui.state.places.v25.garnison.ingenieurs,200);
  assert.ok(ui.essai);
});
