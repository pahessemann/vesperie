// Accueil, et passage de l'accueil à une partie.
import { TYPES, DIFFICULTES } from '../moteur/regles.js';
import { MONDE } from '../moteur/monde.js';
import { PLACES, nouvellePartie } from '../moteur/etat.js';
import { ui, citeDe, oublierArrivees, sauver, message } from './jeu.js';
import { blason, icone } from './insignes.js';
import { panorama } from './panorama.js';
import { preparerCarte } from './rendu.js';
import { lireSauvegarde, validerPartie, bilanDe } from './sauvegarde.js';
import { fmtDate, fmtDuree, echapper, typographie } from './texte.js';
import { vue, centrer } from './vue.js';

const $ = id => document.getElementById(id);
export function afficherAccueil(){
  const sauvegarde = lireSauvegarde();
  const partie = sauvegarde?.state ? sauvegarde : null;
  const actif = partie?.state.joueur || MONDE.royaumes[0].id;
  const suivie = MONDE.royaumes.find(r=>r.id===actif) ?? MONDE.royaumes[0];
  const niveau = DIFFICULTES[partie?.state.difficulte] ?? DIFFICULTES.normal;
  const note = partie ? `${suivie.court} · ${niveau.nom} · ${fmtDate(partie.state.pas)} · ${partie.state.fin ? 'Campagne terminée' : 'Absence de '+fmtDuree(Math.max(0,Date.now()-partie.horloge)/1000)}`
    : sauvegarde?.erreur ?? '';
  $('entree').innerHTML = typographie(`<div class="paysage">${panorama()}
  <div class="titre">
  <h1>Vespérie</h1><p>La guerre des cinq royaumes</p></div></div>
  <form class="affiche">
    <div class="surtitre">Campagne solo</div>
    <h2>${partie ? 'Votre campagne' : 'Choisissez votre royaume'}</h2>
    ${partie ? '<div class="reprise">'+blason(suivie.id,suivie.couleur)+'<span>'+echapper(note)+'<small>Revenus des IA ×'+niveau.revenusIA.toLocaleString('fr-FR')+'</small></span></div>' : note ? '<p class="note">'+echapper(note)+'</p>' : ''}
    ${partie ? '<button type="button" class="principal continuer" data-action="reprendre">'+icone('retour')+' Reprendre</button><details class="autre"><summary>Nouvelle campagne</summary>' : ''}
    <fieldset><legend class="sr">Royaume</legend><div class="royaumes">${MONDE.royaumes.map(r=>
      `<label class="choix"><input type="radio" name="joueur" value="${r.id}"${r.id===actif?' checked':''}>
      ${blason(r.id,r.couleur)}<span>${r.court}</span></label>`).join('')}</div>
    <p class="identite">${icone('drapeau')} <b id="royaumeChoisi"></b> <span id="capitale"></span></p></fieldset>
    <fieldset><legend>Difficulté</legend><div class="difficultes">${Object.entries(DIFFICULTES).map(([id,f],i)=>
      `<label class="choix"><input type="radio" name="difficulte" value="${id}"${id==='normal'?' checked':''}><span class="niveau">${'<i></i>'.repeat(i+1)}</span>${f.nom}</label>`).join('')}</div>
    <p class="note" id="bonus"></p></fieldset>
    <button class="lancer ${partie?'':'principal'}" type="submit">Lancer la campagne${icone('fleche')}</button>${partie?'</details>':''}
    <div class="base"><button class="texte" type="button" data-action="importer">${icone('importer')} Importer</button><span>${icone('temps')} Temps réel</span></div>
    <p id="attente" role="status"></p></form>`);
  const form=$('entree').querySelector('form');
  function choix(){
    const r=MONDE.royaumes.find(r=>r.id===form.elements.joueur.value);
    $('entree').style.setProperty('--emai',r.couleur);
    $('royaumeChoisi').textContent=r.nom;
    $('capitale').textContent=PLACES[r.cite].nom;
    const gain=DIFFICULTES[form.elements.difficulte.value].revenusIA;
    $('bonus').textContent=gain===1?'Mêmes revenus et délais pour tous':'Revenus des IA ×'+gain.toLocaleString('fr-FR')+' · Délais identiques';
  }
  form.addEventListener('change',choix);
  choix();
  $('accueil').hidden=false;
  $('accueil').scrollTop=0;
  $('jeu').hidden=true;
}

// partie : { state, horloge, bilan }. L'horloge enregistrée dit depuis quand le monde tourne sans le joueur.
export function demarrer({ state, horloge, bilan }, nouvelle = false) {
  oublierArrivees();
  Object.assign(ui, {
    assaut:null, prioritaire:null, onglet:'', taille:'normal', ongletUnite:'infanterie', choixCible:null, panneauGlobal:null, state, horloge, vu: horloge, sauveA: Date.now(), bilan, pret: false, vitesse: 1, fraction: 0,
    selection: null, armee: null, envoi: null, depot: null, travail: null, vise: null, suivre: null,
    levees: Object.fromEntries(TYPES.map(t => [t, 100])), fabrication: 10,
    conseil: nouvelle ? 0 : null, retour: null, panne: null, abimee: false, finMontree: false,
    mouvements: new Map(), pertes: [], messages: [], sale: true,
  });
  const cite = citeDe(state.joueur);
  vue.largeur = window.innerWidth;
  vue.hauteur = window.innerHeight;
  vue.z = Math.min(vue.largeur, vue.hauteur) < 680 ? 0.56 : 0.79;
  centrer(cite.x, cite.y);
  if ($('attente')) $('attente').textContent = 'On déroule la carte…';
  // Laisse le navigateur afficher l'attente avant la peinture du terrain, qui l'occupe entièrement.
  setTimeout(() => {
    preparerCarte();
    $('accueil').hidden = true;
    $('jeu').hidden = false;
    ui.pret = ui.sale = true;
  }, 50);
}

export function commencer(options) {
  const state = nouvellePartie(options);
  demarrer({ state, horloge: Date.now(), bilan: bilanDe(state) }, true);
}

export function reprendre() {
  const partie = lireSauvegarde();
  if (partie?.state) demarrer(partie);
  else message(partie?.erreur ?? 'Aucune sauvegarde dans ce navigateur.', { genre: 'refus' });
}

export async function importer(fichier) {
  try {
    demarrer(validerPartie(await fichier.text()));
  } catch (e) {
    message(e.message, { genre: 'refus' });
  }
}

export function quitter() {
  sauver();
  Object.assign(ui, { state: null, pret: false, retour: null, panne: null, sale: true });
  $('voile').hidden = true;
  afficherAccueil();
}
