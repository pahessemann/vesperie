// Exercices jetables uniquement. Ils ne lisent et n'écrivent aucune sauvegarde.
import { appliquerOrdre } from '../moteur/ordres.js';
import { PLACES, ROYAUMES, disponibles } from '../moteur/etat.js';
import { avancer } from '../moteur/pas.js';
import { TEMPS } from '../moteur/regles.js';

import { vue } from './vue.js';
import { ui, choisir, preparerEnvoi, diriger, donner } from './jeu.js';

// Les aperçus passent par les mêmes ordres que les commandes tactiles.
export function preparerApercu(mode) {
  if (!ui.essai || !ui.dev || !['cite','attaque','marche','genie','assaut','village','production','ville','marine'].includes(mode)) return;
  const place = ROYAUMES[ui.state.joueur].cite;
  choisir({ genre:'place', id:place });
  ui.conseil = null;
  if(mode==='marine'){
    const s=ui.state;
    choisir(null);ui.panneauGlobal='marine';ui.taille='grand';ui.vitesse=8;
    Object.assign(s.royaumes[s.joueur].flotte,{croiseur:true,corsaire:true});
    s.royaumes.r2.flotte.corsaire=true;
    appliquerOrdre(s,{type:'mer',royaume:'r2',place:'c02',destination:'l04',mission:'course'});
    appliquerOrdre(s,{type:'mer',royaume:'r3',place:'c03',destination:'l07',mission:'commerce'});
    vue.x=4500;vue.y=1380;vue.z=.58;
    return;
  }
  if(['ville','production','village'].includes(mode)){
    const p=ui.state.places[place];
    p.travail=.4;
    vue.z=1.12;
    ui.vitesse=8;
    if(mode==='village')choisir({genre:'camp',id:'b01'});
    if(mode==='production'){ui.onglet='production';ui.taille='grand';}
    return;
  }
  if (mode === 'cite') {
    ui.onglet = 'troupes';
    ui.taille = 'grand';
    return;
  }
  if(mode==='assaut'){
    const s=ui.state, r=s.royaumes[s.joueur];
    Object.assign(r.ressources,{ble:12000,fer:8000,bois:10000,or:2000});
    s.places[place].batiments={ecole:true,aerodrome:true};
    Object.assign(s.places[place].garnison,{ingenieurs:250,paras:1800});
    s.places.v10.proprio=s.joueur;
    s.places.v10.batiments={caserne:true,usine:true};
    Object.assign(s.places.v10.garnison,{infanterie:1700,artillerie:480,ingenieurs:150});
    const cible={genre:'point',x:PLACES[place].x+110,y:PLACES[place].y};
    const avis=appliquerOrdre(s,{type:'envoyer',place,royaume:s.joueur,general:'arden',troupes:{infanterie:1100,cavalerie:350,artillerie:100},cible});
    if(!avis.ok)throw Error(avis.raison);
    for(let i=0;i<32 && s.marches[avis.marche].route.length;i++)avancer(s);
    choisir({genre:'place',id:'v25'});
    vue.z=.72;
    ui.vitesse=8;
    return;
  }
  if(mode==='genie'){ 
    for(const id of [place,'v25']){
      ui.state.places[id].proprio=ui.state.joueur;
      ui.state.places[id].garnison.ingenieurs=200;
    }
    Object.assign(ui.state.royaumes[ui.state.joueur].ressources,{bois:10000,fer:8000,or:2000});
    choisir({genre:'place',id:'v25'});
    vue.z=.8;
    ui.onglet='travaux';
    ui.taille='grand';
    ui.vitesse=8;
    return;
  }
  if(mode==='marche'){
    ui.state.places[place].garnison.ingenieurs=200;
    ui.state.places[place].batiments={ecole:true};
    ui.state.royaumes[ui.state.joueur].camions=20;
  }
  preparerEnvoi(place);
  if(mode==='marche') Object.assign(ui.envoi,{camions:20,general:'vega'});
  Object.assign(ui.envoi.troupes, disponibles(ui.state, place));
  const col = { genre:'place', id:'k02' };
  diriger(col);
  if (mode === 'marche') {
    donner(col);
    for (let i=0; i<TEMPS.pasParMinute; i++) avancer(ui.state);
    ui.suivre = ui.selection.id;
    vue.z=1.22;
    ui.taille = 'mini';
    ui.vitesse = 8;
  }
}

export function preparerExercice(s, mode) {
  const cite = PLACES[ROYAUMES.r1.cite];
  const siege = mode === 'siege';
  const royaume = siege ? 'r2' : 'r1', place = ROYAUMES[royaume].cite;
  const troupes = siege ? { infanterie: 15000, cavalerie: 0, artillerie: 3000, ingenieurs: 0 }
    : { infanterie: 1000, cavalerie: 0, artillerie: 0, ingenieurs: 500 };
  const cible = siege ? { genre: 'place', id: cite.id } : { genre: 'point', x: cite.x - 140, y: cite.y };
  s.royaumes[royaume].camions = 75;
  for (const [type,n] of Object.entries(troupes)) s.places[place].garnison[type] += n;
  const envoi = appliquerOrdre(s, {type:'envoyer', royaume, place, troupes, cible, camions:75});
  if (!envoi.ok) throw Error(envoi.raison);
  const m = s.marches[envoi.marche];
  if (siege) {
    Object.assign(m, { x:cite.x - 30, y:cite.y, route:[] });
    avancer(s);
    return { genre:'place', id:cite.id };
  }
  for(let n=0; m.route.length && n<60; n++) avancer(s);
  Object.assign(s.royaumes.r1.ressources, { bois:10000, fer:8000, or:1000 });
  const chantier = appliquerOrdre(s, {type:'batir', royaume, marche:m.id, ouvrage:'section'});
  if (!chantier.ok) throw Error(chantier.raison);
  for(let n=0; n<4*TEMPS.pasParHeure; n++) avancer(s);
  return { genre:'ouvrage', id:chantier.ouvrage };
}
