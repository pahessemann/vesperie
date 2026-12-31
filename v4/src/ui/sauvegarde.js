// Sauvegarde locale, export et import. L'horloge, l'état et le bilan partent dans la même écriture.
import { comptoir, outremer, finMer } from '../moteur/marine.js';
import { MER } from '../moteur/regles.js';
import { sites, ligne } from '../moteur/infrastructures.js';
import { grade } from '../moteur/commandement.js';
import { GENERAUX, SAUT, TYPES, TRAVAUX, VERSION_REGLES, REGLES, TEMPS } from '../moteur/regles.js';
import { MONDE } from '../moteur/monde.js';
import { PLACES, migrer, effectif } from '../moteur/etat.js';

const CLE = 'vesperie4.sauvegarde';

export function compterBataille(bilan, bataille, joueur) {
  const mien = bataille.camps.find(c => c.royaume === joueur);
  if (!mien) return;
  bilan.batailles += 1;
  bilan.morts += mien.morts;
  bilan.blesses += mien.blesses;
  for (const c of bataille.camps) if (c !== mien) bilan.adverses += c.morts + c.blesses;
}

// L'état ne garde que les dernières batailles : le bilan de fin de partie se tient à côté.
export function bilanDe(state) {
  const bilan = { batailles: 0, morts: 0, blesses: 0, adverses: 0, partiel: state.batailles.length >= REGLES.batailles };
  for (const b of state.batailles) compterBataille(bilan, b, state.joueur);
  return bilan;
}

function forcesValides(e){
  const troupe=t=>t&&TYPES.every(k=>Number.isSafeInteger(t[k])&&t[k]>=0);
  const chefs=new Set();
  const chef=(royaume,id)=>{
    if(!id)return true;
    if(typeof id!=='string'||!Object.hasOwn(GENERAUX,id)||chefs.has(royaume+id))return false;
    chefs.add(royaume+id);return true;
  };
  const place=id=>typeof id==='string' && Object.hasOwn(PLACES,id);
  for(const p of MONDE.places){
    const g=e.places[p.id];
    if(!Number.isFinite(g.travail)||g.travail<0||g.travail>1||
      (g.rappel&&(!Number.isFinite(g.rappel.part)||g.rappel.part<0||g.rappel.part>g.travail||!Number.isSafeInteger(g.rappel.fin))))return false;
    if(g.postes&&(!troupe(g.postes)||TYPES.some(t=>g.postes[t]>g.garnison[t])))return false;
    if(!troupe(g.garnison)||!troupe(g.blesses)||(g.blocage&&!troupe(g.blocage.troupes))||(g.auTravail&&!troupe(g.auTravail)))return false;
  }
  for(const r of MONDE.royaumes){
    const a=e.royaumes[r.id];
    if(!a||!troupe(a.hopital)||!Array.isArray(a.recrutements))return false;
    const f=a.flotte,ch=f?.chantier;
    if(!f||typeof f.croiseur!=='boolean'||typeof f.corsaire!=='boolean'||
      (ch!==null&&(!ch||typeof ch.navire!=='string'||!Object.hasOwn(MER.chantier,ch.navire)||f[ch.navire]||
       !Number.isSafeInteger(ch.fin)||ch.fin<=e.pas||ch.fin>e.pas+MER.chantier[ch.navire].pas)))return false;
    for(const l of a.recrutements){
      if(!l||!TYPES.includes(l.type)||!Number.isSafeInteger(l.nombre)||l.nombre<1||!Number.isSafeInteger(l.fin))return false;
      if(l.place!==undefined && (!place(l.place)||e.places[l.place].proprio!==r.id))return false;
    }
    if(a.victoires!==undefined && (!a.victoires||typeof a.victoires!=='object'||Array.isArray(a.victoires)||
      Object.entries(a.victoires).some(([g,n])=>!Object.hasOwn(GENERAUX,g)||!Number.isSafeInteger(n)||n<0)))return false;
  }
  for(const c of MONDE.camps){
    const v=e.camps[c.id];
    if(!troupe(v?.troupes)||(v.retour!==null&&(!Number.isSafeInteger(v.retour)||v.retour<0)))return false;
  }
  for(const m of Object.values(e.marches)){
    if(!m||!troupe(m.troupes)||!troupe(m.blesses)||!chef(m.royaume,m.general))return false;
    if(m.butin!==undefined&&(!Number.isSafeInteger(m.butin)||m.butin<=0||m.butin>effectif(m.troupes)))return false;
    if(m.cible?.genre==='camp'&&(!['taxer','piller'].includes(m.cible.mode)||!Object.hasOwn(e.camps,m.cible.id)))return false;
    if(m.general && (!e.royaumes[m.royaume]||m.grade!==grade(e,m.royaume,m.general)))return false;
  }
  if(!e.convois||typeof e.convois!=='object'||Array.isArray(e.convois))return false;
  const mobilises=new Set();
  for(const [id,c] of Object.entries(e.convois)){
    if(!c||!/^n[1-9]\d*$/.test(id)||c.id!==id||!e.royaumes[c.royaume]?.vivant||!place(c.place)||!place(c.destination)||
       !['commerce','course','passage'].includes(c.mission)||!outremer(c.place,c.destination)||
       !(comptoir(c.destination)||c.mission==='passage')||
       !Number.isSafeInteger(c.debut)||c.debut<0||c.debut>e.pas||
       !(c.mission==='commerce'?[MER.aller,MER.port].includes(c.duree):c.duree===(c.mission==='course'?MER.chasse:MER.transport))||
       finMer(c)<=e.pas||typeof c.prise!=='boolean'||typeof c.escorte!=='boolean')return false;
    const flotte=e.royaumes[c.royaume].flotte,cle=c.royaume+(c.mission==='course'?'course':'cargo');
    if(mobilises.has(cle)||(c.mission==='course'&&!flotte.corsaire)||(c.escorte&&(!flotte.croiseur||c.mission!=='commerce')))return false;
    mobilises.add(cle);
    if(typeof c.achat!=='boolean'||(c.achat&&c.mission!=='commerce'&&!(c.mission==='course'&&c.prise)))return false;
    if(c.refoule!==undefined&&c.refoule!==true)return false;
    if(c.refoule&&(c.mission!=='commerce'||c.prise||e.pas<c.debut+c.duree))return false;
    if(c.prise&&(c.mission==='passage'||c.escorte||e.pas<c.debut+c.duree))return false;
    if(c.mission==='passage'&&e.pas<c.debut+c.duree&&!c.troupes)return false;
    if(c.troupes&&(c.mission!=='passage'||!troupe(c.troupes)||Object.keys(c.troupes).length!==TYPES.length||
       effectif(c.troupes)<1||effectif(c.troupes)>MER.places))return false;
    if(c.general&&(!c.troupes||!chef(c.royaume,c.general)))return false;
  }
  if(e.vols!==undefined){
    if(!e.vols||Array.isArray(e.vols)||typeof e.vols!=='object')return false;
    for(const [id,v] of Object.entries(e.vols)){
      if(!v||!/^a[0-9]+$/.test(id)||v.id!==id||e.marches[id]||!e.royaumes[v.royaume]?.vivant||
         !place(v.place)||v.cible?.genre!=='place'||!place(v.cible.id)||!chef(v.royaume,v.general)||
         !Number.isSafeInteger(v.nombre)||v.nombre<=0||!Number.isSafeInteger(v.debut)||!Number.isSafeInteger(v.fin)||
         v.debut>e.pas||v.fin<=e.pas||v.fin-v.debut!==SAUT.pas)return false;
    }
  }
  return true;
}

function travauxValides(e) {
  const voies=new Set();
  if(e.voies!==undefined){
    if(!Array.isArray(e.voies))return false;
    for(const v of e.voies){
      if(!Array.isArray(v)||v.length!==2||!ligne(...v)||v[0]>=v[1]||voies.has(v.join('-')))return false;
      voies.add(v.join('-'));
    }
  }
  for(const {id} of MONDE.places){
    const {batiments,projet}=e.places[id];
    if(batiments!==undefined){
      if(!batiments||typeof batiments!=='object'||Array.isArray(batiments))return false;
      for(const [type,val] of Object.entries(batiments)){
        if(!Object.hasOwn(TRAVAUX,type)||!sites(id)[type]||val!==(type==='mine'?sites(id).mine.genre:true))return false;
      }
    }
    if(projet!==undefined){
      if(!projet||typeof projet.type!=='string'||!Object.hasOwn(TRAVAUX,projet.type))return false;
      const {type,destination,reste}=projet;
      if(!Number.isInteger(reste)||reste<=0||reste>TRAVAUX[type].pas)return false;
      if(type==='rail'){
        const voie=ligne(id,destination);
        if(!voie||voies.has(voie.cle))return false;
        voies.add(voie.cle);
      }else if(destination!==null||!sites(id)[type]||batiments?.[type])return false;
    }
  }
  return true;
}

// Rend { horloge, state, bilan }, ou lève une erreur lisible par le joueur.
export function validerPartie(texte) {
  let s;
  try { s = JSON.parse(texte); } catch { s = null; }
  if (!Number.isInteger(s?.version)) throw new Error('Ce fichier n\'est pas une sauvegarde de Vespérie.');
  if (s.version > VERSION_REGLES) throw new Error('Cette sauvegarde vient d\'une version plus récente du jeu : elle n\'est pas compatible.');
  // Un état d'une version antérieure est converti sur place par le moteur, qui rend null quand il ne sait pas le faire.
  let e = null;
  try { e = s.state?.version === VERSION_REGLES ? s.state : s.state && migrer(s.state); } catch { /* état illisible : traité comme incompatible */ }
  if (!e) throw new Error('Cette sauvegarde vient d\'une version antérieure du jeu : elle n\'est plus compatible.');
  const entiere = Number.isFinite(s.horloge) && e.version === VERSION_REGLES && Number.isInteger(e.royaumes?.[e.joueur]?.palier) && e.marches && e.camps && e.combats && e.ouvrages
    && Number.isInteger(e.pas) && Array.isArray(e.batailles) && Array.isArray(e.journal) && MONDE.places.every(p => e.places?.[p.id]?.garnison);
  if (!entiere || !travauxValides(e) || !forcesValides(e)) throw new Error('Cette sauvegarde est incomplète.');
  return { horloge: s.horloge, state: e, bilan: s.bilan ?? bilanDe(e) };
}

export const texteSauvegarde = (state, horloge, bilan) => JSON.stringify({ version: VERSION_REGLES, horloge, state, bilan });

export function enregistrer(texte) {
  try {
    localStorage.setItem(CLE, texte);
    return true;
  } catch {
    return false;
  }
}

// Rend la partie, { erreur } si la sauvegarde est illisible ou d'une autre version, null s'il n'y en a pas.
export function lireSauvegarde() {
  let texte = null;
  try { texte = localStorage.getItem(CLE); } catch { /* stockage interdit : comme s'il était vide */ }
  if (texte === null) return null;
  try { return validerPartie(texte); } catch (e) { return { erreur: e.message }; }
}

export function exporterPartie(texte, pas) {
  const url = URL.createObjectURL(new Blob([texte], { type: 'application/json' }));
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = `vesperie-jour-${Math.floor(pas / TEMPS.pasParJour) + 1}.json`;
  lien.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
