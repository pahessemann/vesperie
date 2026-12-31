// Panneaux, barre du haut, messages et boîtes : du HTML recalculé puis accordé à la page.
import { fret, missions, finMer, dureeMer, portDe, verifierMer, outremer } from '../moteur/marine.js';
import { MER } from '../moteur/regles.js';
import { capacite, troupesVides } from '../moteur/etat.js';
import { medaille, scene, illustrer } from './decors.js';
import { icone, blason } from './insignes.js';
import { aEcole, grade, bonus, refusChef, refusVol, nombreArmees, refusFormation } from '../moteur/commandement.js';
import { GENERAUX, SAUT, COMMANDEMENT } from '../moteur/regles.js';
import { urbaine, sites, destinations, equipeLocale, interruption, dureeLot } from '../moteur/infrastructures.js';
import { TRAVAUX, TYPES, UNITES, RESSOURCES, FORTIFICATIONS, COMBAT, CITE, VILLAGES, REVENUS, REGLES, TEMPS, DIFFICULTES, LOGISTIQUE, OUVRAGES } from '../moteur/regles.js';
import { PLACES, ROYAUMES, TERRITOIRES, effectif, nomRoyaume, revenus, combattants, travailleurs, productionGarnison, rempartsMax, blocageRestant, disponibles, lotMax } from '../moteur/etat.js';
import { zoneEn } from '../moteur/chemins.js';
import { allure, defenseurs, plusLente, repartitionButin } from '../moteur/marches.js';
import { verifierOrdre } from '../moteur/ordres.js';
import { ui, existe, CAMPS, GENRES_OUVRAGES, armeesDe, positionDe, territoiresTenus, citeDe, estMien, proprietaire, armeeChoisie, placeProche, auxPortes, combatDe, pasAvantArrivee, restant, refusEnvoi, lotCamions, vivresDe, motorisation, nomOuvrage, gardiensDe, gardesAuCombat, menacesDe, chantierEnCours, avisBatir, arretChantier, actualiserVise, nettoyer, situer, cleBataille } from './jeu.js';
import { lireSauvegarde } from './sauvegarde.js';
import { NOMS_RESSOURCES, REGLES_PLACES, echapper, typographie, majuscule, de, fmtNombre, fmtSigne, fmtSoldats, fmtStock, fmtDate, fmtDuree, fmtPas, fmtAge, fmtQuantites, fmtCout, nomGenre } from './texte.js';

const $ = id => document.getElementById(id);

/* Mise à jour de la page */

// Modifie la page sur place au lieu de la remplacer : un clic, un curseur tenu, une bulle ouverte ou le focus survivent au temps qui passe.
export function accorder(element, html) {
  const modele = document.createElement('template');
  modele.innerHTML = typographie(html);
  fusionner(element, modele.content);
}

function fusionner(ancien, neuf) {
  const voulus = [...neuf.childNodes];
  voulus.forEach((n, i) => {
    const a = ancien.childNodes[i];
    if (!a) ancien.append(n);
    else if (a.nodeName !== n.nodeName) a.replaceWith(n);
    else if (n.nodeType !== 1) { if (a.nodeValue !== n.nodeValue) a.nodeValue = n.nodeValue; }
    else {
      // « open » appartient au joueur : c'est lui qui déplie une bulle ou un menu.
      for (const { name } of [...a.attributes]) if (!n.hasAttribute(name) && name !== 'open') a.removeAttribute(name);
      for (const { name, value } of n.attributes) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
      if (n.nodeName === 'INPUT') {
        // Sans changement, ne rien écrire : le curseur de saisie resterait sinon à sauter en fin de champ.
        if (n.hasAttribute('value') && a.value !== n.getAttribute('value')) a.value = n.getAttribute('value');
        a.checked = n.hasAttribute('checked');
      }
      fusionner(a, n);
    }
  });
  while (ancien.childNodes.length > voulus.length) ancien.lastChild.remove();
}

// refus : la raison s'affiche en bulle, et en message si l'on clique quand même.
function bouton(action, texte, { classe = '', refus, presse, titre, ...donnees } = {}) {
  const data = Object.entries(donnees).map(([k, v]) => ` data-${k}="${echapper(v)}"`).join('');
  return `<button type="button" data-action="${action}" class="${classe}"${data}${titre ? ` aria-label="${echapper(titre)}"` : ''}${
    refus ? ` aria-disabled="true" title="${echapper(refus)}"` : ''}${
    presse === undefined ? '' : ` aria-pressed="${presse}"`}>${texte}</button>`;
}

const pastille = royaume => `<i class="pastille" style="background:${royaume ? ROYAUMES[royaume].couleur : '#b9b2a2'}"></i>`;
const lignes = paires => `<dl>${paires.filter(Boolean).map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`).join('')}</dl>`;
function entete(titre,sousTitre,fermer='fermer'){
  const retour=ui.onglet&&ui.selection&&!ui.envoi&&!ui.vise&&!ui.choixCible&&!ui.panneauGlobal&&!ui.depot;
  return '<div class="entete"><button class="poignee" data-action="taille" aria-label="Changer la hauteur du volet"><i></i></button>'+
    (retour?bouton('onglet',icone('retour'),{zone:'',titre:'Retour',classe:'discret'}):'')+
    '<div class="nom"><h2>'+titre+'</h2><p>'+sousTitre+'</p></div>'+
    bouton('plier',icone(ui.taille==='mini'?'ouvrir':'replier'),{titre:ui.taille==='mini'?'Développer':'Réduire',classe:'discret'})+
    bouton(fermer,icone(fermer==='annuler' && ui.assaut?'retour':'fermer'),{titre:fermer==='fermer'?'Fermer':ui.assaut?'Retour':'Annuler',classe:'discret'})+'</div>';
}
const alerte = raison => (raison ? `<p class="alerte">${echapper(raison)}</p>` : '');
const pourCent = part => `${Math.round(part * 100)} %`;
// Temps réel restant avant une échéance située à tant de pas ; il se décompte à l'écran.
const dans = pas => fmtDuree(restant(pas));

/* Barre du haut */

function treve() {
  const { veille } = ui.state;
  const reste = REGLES.treveAbsencePas - veille;
  const etat = !veille ? 'Trêve d\'absence' : reste > 0 ? `Trêve : encore ${fmtPas(reste)}` : 'Trêve écoulée';
  const ici = !veille ? 'Vous êtes là : la trêve s\'ouvrira à votre départ. ' : '';
  return `<details class="bulle"><summary><span class="long">${etat}</span><span class="court">Trêve</span></summary><p>${ici}Jeu fermé, le monde continue. Pendant les ${fmtPas(REGLES.treveAbsencePas)} qui suivent votre départ, aucune attaque nouvelle ne peut viser vos places ni vos ouvrages ; votre cité en reste à l'abri aussi longtemps que dure votre absence. Un combat déjà engagé à votre départ se poursuit jusqu'à son terme, cité comprise. Vos armées en campagne ne sont pas protégées. L'absence commence quand le jeu reste fermé ou en veille plus de ${fmtDuree(REGLES.absenceSeuilSecondes)}.</p></details>`;
}

function barre() {
  const s=ui.state, r=ROYAUMES[s.joueur], ressources=s.royaumes[s.joueur].ressources;
  const parMinute=revenus(s,s.joueur);
  const nombre = n => n<10000?fmtStock(n):new Intl.NumberFormat('fr',{notation:'compact',maximumFractionDigits:1}).format(n);
  return bouton('global', blason(r.id,r.couleur)+'<span><b>'+r.court+'</b><small>'+fmtDate(s.pas)+'</small></span>',{zone:'royaumes',classe:'couronne',titre:'Classement des royaumes'})
    + '<button class="stocks" data-action="global" data-zone="ressources" aria-label="Ressources et revenus">'+RESSOURCES.map(k =>
       '<span>'+icone(k)+'<b>'+nombre(ressources[k])+'</b><small class="'+(parMinute[k]<0?'moins':'plus')+'">'+fmtSigne(parMinute[k])+'/min</small></span>').join('')+'</button>'
    + bouton('global',icone('menu'),{zone:'partie',titre:'Menu de la partie',classe:'rond'});
}

function quai() {
  const n=nombreArmees(ui.state,ui.state.joueur);
  return [['carte','monde','Carte'],['cite','cite','Cité'],['armees','armee','Armées'],['marine','marine','Marine'],['journal','journal','Journal']].map(([zone,i,titre])=>{
    const active=ui.panneauGlobal || (ui.selection?.id===citeDe(ui.state.joueur).id?'cite':armeeChoisie()?'armees':'carte');
    const badge=zone==='armees' && n?'<sup>'+n+'</sup>':'';
    return bouton(zone==='cite'?'cite':zone==='carte'?'fermer':'global',icone(i)+'<span>'+titre+'</span>'+badge,{zone,presse:zone===active});
  }).join('');
}
function marches() {
  return armeesDe(ui.state.joueur).map((m,i)=>{
    const alerte=m.combat?'danger':!vivresDe(m).ok?'isolée':'';
    return bouton('armee', '<b>'+ (i+1) +'</b>'+icone(m.combat?'combat':m.route.length?'marche':'bouclier')+'<small>'+fmtNombre(effectif(m.troupes))+'</small>',
      { id:m.id,presse:ui.selection?.id===m.id,classe:'marche '+alerte,titre:'Armée '+(i+1)+' · '+statut(m)+' · '+ravitaillement(m).bref });
  }).join('');
}

function marine(){
  const s=ui.state,royaume=s.joueur,f=s.royaumes[royaume].flotte,mode=ui.onglet||'commerce';
  const ports=territoiresTenus(royaume).map(z=>z.place).filter(id=>(mode==='passage'||!id.startsWith('l'))&&portDe(s,id,royaume));
  const place=ports.includes(ui.port)?ui.port:ROYAUMES[royaume].cite;
  const enMer=missions(s,royaume);
  const achat=mode==='commerce'&&ui.achat;
  const trajet=mode==='passage',course=mode==='course',escorte=mode==='commerce'&&ui.escorte&&f.croiseur;
  const nav=Object.entries({commerce:'Commerce',passage:'Troupes',course:'Corsaire',chantier:'Chantier'}).map(([k,t])=>
    bouton('onglet',t,{zone:k,presse:k===mode})).join('');
  const actifs=enMer.map(c=>{
    const retour=s.pas>=finMer(c)-c.duree;
    const nom=c.mission==='course'?'Noroît':c.troupes?fmtNombre(effectif(c.troupes))+' soldats':'Aube-Large';
    const etat=retour?'Retour':s.pas>=c.debut+c.duree?'En chasse':'En route';
    return bouton('suivreMer',icone('marine')+'<span>'+nom+' · '+PLACES[c.destination].nom+'<small>'+etat+' · à quai dans '+fmtPas(finMer(c)-s.pas)+'</small></span>Suivre',{id:c.id,classe:'ligne'});
  }).join('');
  const ent=entete('Marine',PLACES[place].nom+' · '+(enMer.length?enMer.length+' en mer':'Flotte à quai'))+
    scene(mode==='chantier'?'croiseur':course?'corsaire':'cargo')+'<div class="escales">'+nav+'</div>'+actifs;
  if(mode==='chantier')return ent+'<p class="note">L’Aube-Large est disponible dès le départ. Un seul chantier naval à la fois.</p>'+
    Object.entries(MER.chantier).map(([navire,n])=>{
      const motif=verifierOrdre(s,{type:'navire',royaume,navire}).raison;
      const statut=f[navire]?'En service':f.chantier?.navire===navire?'Prêt dans '+fmtPas(f.chantier.fin-s.pas):'Construire · '+fmtPas(n.pas);
      return '<h3>'+n.nom+'</h3><p>'+(navire==='croiseur'?'Protège un aller-retour pour '+MER.escorte+' or':'Intercepte un cargo sans escorte au large d’un comptoir')+'</p>'+
        (f[navire]||f.chantier?.navire===navire?'':'<p class="note">'+fmtQuantites(n.cout)+'</p>')+
        bouton('navire',statut,{navire,classe:'principal',refus:motif});
    }).join('');
  const duree=dureeMer(s,place,mode);
  const texte=trajet?'Jusqu’à '+fmtNombre(MER.places)+' soldats · '+fmtPas(duree)+' de traversée':course?
    'Le Noroît patrouille '+fmtPas(MER.patrouille)+' et peut saisir une cargaison sans escorte.':
    '<span>'+icone('ble')+fmtNombre(MER.ble)+(achat?' blé à l’arrivée':' blé au départ')+'</span><span>'+icone('temps')+fmtPas(2*duree)+' aller-retour</span>';
  const choix=ports.length>1?voletDetail('Départ de '+PLACES[place].nom,ports.map(id=>bouton('port',PLACES[id].nom,{classe:'ligne',id,presse:place===id})).join('')):'';
  const sens=mode==='commerce'?'<div class="sens">'+bouton('achat','Vendre du blé',{sens:'vendre',presse:!achat})+bouton('achat','Acheter du blé',{sens:'acheter',presse:achat})+'</div>':'';
  const protection=mode==='commerce'&&f.croiseur?bouton('escorte',icone('bouclier')+'<span>Escorte du croiseur</span><b>'+MER.escorte+' or</b><i aria-hidden="true"></i>',{presse:escorte,classe:'protection'}):'';
  const cotes=trajet?[...new Set([...Object.keys(MER.marches),...ports])].filter(id=>outremer(place,id)):Object.keys(MER.marches);
  const liste=cotes.map(id=>{
    const {cle,quantite}=trajet?{cle:'cite'}:fret(id,achat,!achat);
    const p=s.places[id].proprio;
    const rivaux=Object.values(s.convois).filter(c=>c.royaume!==royaume&&c.destination===id&&s.pas<finMer(c)-c.duree);
    const danger=rivaux.some(c=>c.mission==='course'&&!c.prise);
    const proie=rivaux.some(c=>c.mission==='commerce'&&!c.escorte&&c.debut+c.duree>=s.pas+MER.chasse);
    const refus=trajet?refusEnvoi(place)||verifierMer(s,{place,royaume,destination:id,mission:mode},troupesVides()).raison:
      verifierOrdre(s,{type:'mer',mission:mode,royaume,place,destination:id,escorte,achat}).raison;
    const alerte=danger&&!escorte;
    const note=trajet?(p?ROYAUMES[p].court:'Indépendant'):course?(proie?'Cargo en vue':'Route libre'):alerte?'Corsaire en vue':'';
    const prix=mode==='commerce'?'<b>'+(achat?'−':'+')+fmtNombre(quantite)+' '+NOMS_RESSOURCES[cle]+'</b>':'';
    const libelle=trajet?(p===royaume?'Renforcer':'Attaquer'):course?'Guetter':achat?'Acheter':'Échanger';
    const lieu='<span>'+PLACES[id].nom+(note?'<small class="'+(alerte?'risque':'')+'">'+note+'</small>':'')+'</span>';
    return '<div class="escale">'+bouton('place',icone(cle)+lieu+'<i aria-hidden="true"></i>'+prix,{id,classe:'ligne',titre:'Voir '+PLACES[id].nom+(note?' · '+note:'')})+
      bouton('mission',libelle,{place,destination:id,mission:mode,refus,titre:libelle+' · '+PLACES[id].nom+(prix?' · '+quantite+' '+NOMS_RESSOURCES[cle]:'')})+'</div>';
  }).join('');
  return ent+choix+sens+protection+'<p class="tarif">'+texte+'</p>'+(course&&!f.corsaire?bouton('onglet','Construire le Noroît',{zone:'chantier',classe:'principal'}):liste)+
    '<p class="note">Touchez un comptoir pour le situer au Levant. La trêve ne protège pas les cargaisons. Un port construit réduit le trajet.</p>';
}

function global() {
  const s=ui.state,r=s.royaumes[s.joueur], total=Object.keys(TERRITOIRES).length;
  const bonus='Revenus des IA ×'+DIFFICULTES[s.difficulte].revenusIA.toLocaleString('fr-FR');
  const jour=fmtDate(s.pas);
  switch(ui.panneauGlobal){
    case 'marine': return marine();
    case 'armees': return entete('Armées',nombreArmees(s,s.joueur)+' / '+REGLES.marchesMax+' en campagne')+Object.values(s.vols||{}).filter(v=>v.royaume===s.joueur).map(v=>'<p class="encours">'+fmtNombre(v.nombre)+' parachutistes → '+nomCible(v.cible)+' · '+dans(v.fin-s.pas)+'</p>').join('')+missions(s,s.joueur).filter(c=>c.troupes).map(c=>bouton('suivreMer',fmtSoldats(effectif(c.troupes))+' en mer · '+PLACES[c.destination].nom,{id:c.id,classe:'ligne'})).join('')+listeArmees();
    case 'journal': return entete('Journal',jour)+'<ol class="liste journal">'+journal()+'</ol>';
    case 'royaumes': return entete('Royaumes',territoiresTenus(s.joueur).length+' / '+total+' territoires · '+bonus)+classement();
    case 'ressources': {
      const gain=revenus(s,s.joueur),max=capacite(s,s.joueur);
      return entete('Ressources',jour)+'<table class="bilan"><thead><tr><th>Réserve</th><th>Stock / dépôt</th><th>Net / min</th></tr></thead><tbody>'+RESSOURCES.map(k=>
        '<tr><td>'+icone(k)+majuscule(NOMS_RESSOURCES[k])+'</td><td>'+fmtStock(r.ressources[k])+' / '+fmtStock(max[k])+'</td><td class="'+(gain[k]<0?'moins':'plus')+'">'+fmtSigne(gain[k])+'</td></tr>').join('')+'</tbody></table><p class="note">Dépôt plein, la production couvre encore l’entretien. Les conquêtes et les paliers de cité augmentent la capacité.</p><h3>Territoires</h3>'+
        territoiresTenus(s.joueur).map(z=>bouton('place',icone(z.ressource)+'<span>'+PLACES[z.place].nom+'</span>+'+fmtNombre(productionGarnison(s,z.place).parMinute)+'/min'+icone('fleche'),{id:z.place,classe:'ligne'})).join('');
    }
    case 'partie': return entete('Campagne',jour+' · '+bonus)+
       '<div class="options">'+bouton('global',icone('monde')+' Royaumes',{zone:'royaumes'})+bouton('global',icone('depot')+' Ressources',{zone:'ressources'})+
       bouton('aide',icone('drapeau')+' Conseils')+bouton('accueil',icone('retour')+' Accueil')+'</div>'+
       bouton('terrain',icone('monde')+(ui.cel?' Carte peinte':' Carte cel-shading'),{classe:'ligne'})+treve()+(ui.essai?'<p class="note">Exercice sans sauvegarde. Rechargez la page pour recommencer.</p>':'<h3>Sauvegarde locale</h3><div class="options">'+bouton('exporter','Exporter')+bouton('importer','Importer')+'</div>');
  }
  return '';
}

/* Colonne de gauche */

function nomCible(c) {
  if (c.genre === 'place') return PLACES[c.id].nom;
  if(c.genre==='camp')return CAMPS[c.id].nom;
  if (c.genre === 'marche') return ui.state.marches[c.id] ? `armée ${de(nomRoyaume(ui.state.marches[c.id].royaume))}` : 'armée disparue';
  if (c.genre === 'ouvrage') return ui.state.ouvrages[c.id] ? nomOuvrage(ui.state.ouvrages[c.id]).replace(/^./, l => l.toLowerCase()) : 'ouvrage détruit';
  const zone = zoneEn(c.x, c.y);
  return zone ? TERRITOIRES[zone].nom : 'un point de la carte';
}

function statut(m) {
  if (m.combat) return 'Au combat';
  if (!m.route.length) return 'Au repos';
  return `En marche${m.cible ? ` : ${nomCible(m.cible)}` : ''}, arrivée dans ${dans(pasAvantArrivee(m))}`;
}

// Ravitaillement d'une armée, en clair ; bref : pour la liste des armées.
function ravitaillement(m) {
  const v = vivresDe(m);
  if (v.ok) return { classe: 'plus', bref: 'Ravitaillée', texte: v.source === 'avantposte' ? 'Ravitaillée par l\'avant-poste' : 'Ravitaillée par votre territoire' };
  if (m.vivres > 0) return { classe: 'incertaine', bref: `Vivres : encore ${dans(v.pas)}`, texte: `Hors ravitaillement : vivres pour encore ${dans(v.pas)}` };
  return { classe: 'moins', bref: 'À court de vivres', texte: 'À court de vivres : allure et attaque réduites, désertions' };
}

function listeArmees() {
  const armees = armeesDe(ui.state.joueur);
  return `${armees.length ? `<ul>${armees.map(m => {
    const vivres = ravitaillement(m);
    return `<li>${bouton('armee', `<b>Armée ${armees.indexOf(m)+1} · ${fmtSoldats(effectif(m.troupes))}</b><small>${statut(m)}</small><small class="${vivres.classe}">${vivres.bref}</small>`,
      { id: m.id, classe: 'ligne', presse: ui.selection?.id === m.id })}</li>`;
  }).join('')}</ul>`
    : '<p class="note">Aucune en campagne. Ouvrez une de vos places pour en envoyer une.</p>'}${
    bouton('cite', icone('cite')+'<span>Voir votre cité</span>'+icone('fleche'), { classe: 'ligne' })}`;
}

function classement() {
  const { royaumes, places } = ui.state;
  const rangs = Object.values(royaumes).map(r => ({
    ...r,
    territoires: territoiresTenus(r.id).length,
    soldats: Object.values(places).filter(p => p.proprio === r.id).reduce((n, p) => n + effectif(p.garnison), 0)
      + armeesDe(r.id).reduce((n, m) => n + effectif(m.troupes), 0),
  })).sort((a, b) => b.territoires - a.territoires || b.soldats - a.soldats);
  return `<table><thead><tr><th>Royaume</th><th>Terr.</th><th>Soldats</th></tr></thead><tbody>${rangs.map(r =>
    `<tr class="${r.vivant ? '' : 'mort'}"><td>${blason(r.id, ROYAUMES[r.id].couleur)}${ROYAUMES[r.id].court}${r.id === ui.state.joueur ? ' (vous)' : ''}</td><td>${
      r.vivant ? r.territoires : 'éliminé'}</td><td>${fmtNombre(r.soldats)}</td></tr>`).join('')}</tbody></table>`;
}

const voirRapport = cle => (cle ? bouton('rapport', 'Rapport', { bataille: cle }) : '');
const texteSitue = (texte, lieu) => (lieu.x === undefined ? `<p>${echapper(texte)}</p>`
  : bouton('lieu', echapper(texte), { classe: 'texte', x: lieu.x, y: lieu.y }));
const age = pas => `<time>${fmtAge(ui.state.pas - pas)}</time>`;

function journal() {
  return [...ui.state.journal].reverse().map(e => {
    const lieu = situer(e);
    return `<li class="${e.royaumes?.includes(ui.state.joueur) ? 'mien' : ''}">${age(e.pas)}${texteSitue(e.texte, lieu)}${voirRapport(lieu.bataille)}</li>`;
  }).join('') || '<li>Rien à signaler pour l\'instant.</li>';
}

/* Panneau de droite */

const tableTroupes = (troupes, blesses) => `<table><thead><tr><th>Troupes</th><th>Valides</th>${blesses ? '<th>Blessés</th>' : ''}</tr></thead><tbody>${
  TYPES.map(t => `<tr><td>${UNITES[t].nom}</td><td>${fmtNombre(troupes[t])}</td>${blesses ? `<td>${fmtNombre(blesses[t])}</td>` : ''}</tr>`).join('')
}</tbody></table>`;

const curseurs = (choisies, max, types=TYPES) => types.map(t => `<label class="curseur"><span>${UNITES[t].nom}</span><output>${
  fmtNombre(choisies[t])} sur ${fmtNombre(max[t])}</output><input type="range" data-troupe="${t}" min="0" max="${max[t]}" step="1" value="${choisies[t]}"></label>`).join('');

const remparts = id => {
  const max = rempartsMax(ui.state, id), tenus = ui.state.places[id].remparts;
  return ['Remparts', `<meter min="0" max="${max}" value="${tenus}"></meter> ${fmtNombre(tenus)}/${fmtNombre(max)}`];
};

const ISSUES = { favorable: 'Issue favorable', incertaine: 'Issue incertaine', defavorable: 'Issue défavorable' };
// Les pertes prévues sont un total ou un détail par type : la spécification laisse le choix au moteur.
const somme = p => (typeof p === 'number' ? p : Object.values(p).reduce((a, b) => a + b, 0));

function proprio(c) {
  if (c.genre === 'camp') return 'Village indépendant';
  const royaume = proprietaire(c);
  return royaume ? majuscule(nomRoyaume(royaume)) : 'Place neutre';
}

function panneauVise() {
  const { cible, prevision, trajet, engages, refus } = ui.vise;
  if(cible.genre==='camp'&&cible.mode==='taxer'){
    const n=Math.min(engages,VILLAGES.taxer.stock*CAMPS[cible.id].niveau);
    return entete(nomCible(cible),'Village indépendant','annuler')+scene('village',CAMPS[cible.id].niveau)+
      choixVillage(cible)+'<p class="issue favorable">'+icone('bouclier')+' Sans combat avec la milice</p>'+
      lignes([['Soldats',fmtNombre(engages)],['Trajet aller',fmtPas(Math.ceil(trajet))],['Cargaison',fmtNombre(n)+' ressources']])+
      '<p class="devis">'+fmtQuantites(repartitionButin(n))+'</p>'+
      '<p class="note">Retour automatique. Un soldat valide transporte une ressource.</p>'+alerte(refus)+
      '<div class="actions">'+bouton('annuler','Modifier')+bouton('attaquer','Confirmer la taxe',{classe:'principal',refus})+'</div>';
  }
  const troupes = defenseurs(ui.state, cible);
  const gardes = cible.genre === 'place' ? auxPortes(cible.id) : 0;
  const total = effectif(troupes) + gardes;
  return `${entete(majuscule(nomCible(cible)),pastille(proprietaire(cible))+proprio(cible),'annuler')}
${cible.genre==='camp'?choixVillage(cible)+'<p class="note">Jusqu’à '+fmtNombre(Math.min(engages,VILLAGES.piller.stock*CAMPS[cible.id].niveau))+' ressources. Chaque survivant valide en ramène une au maximum.</p>':''}
<p class="issue ${prevision.issue}">${icone('combat')}${ISSUES[prevision.issue]}</p>
<div class="duel">
  <span>Vos soldats<b>${fmtNombre(engages)}</b></span>
  <span>Défenseurs<b>${fmtNombre(total)}</b></span>
  <div aria-hidden="true"><i style="width:${100 * engages / Math.max(1,engages+total)}%"></i></div>
  <span>${fmtNombre(somme(prevision.pertes))} pertes estimées</span>
  <span>${fmtNombre(somme(prevision.pertesAdverses))} pertes estimées</span>
</div>
${lignes([
    ui.envoi&&cible.genre==='place'&&outremer(ui.envoi.place,cible.id)&&['Transport','Cargo'],
    ui.envoi?.saut && ['Transport','Parachutage'],
    armeeChoisie()?.combat && ['Rupture','Un dernier échange de pertes'],
    gardes > 0 && ['Dont gardes aux portes', fmtNombre(gardes)],
    trajet !== null && ['Trajet', fmtPas(Math.ceil(trajet))],
    ['Durée du combat', fmtPas(prevision.pas)],
  ])}
${cible.genre === 'place' ? `<p class="note">En cas de prise, ${pourCent(REGLES_PLACES.garnisonPrise)} de vos soldats resteront en garnison pendant ${fmtPas(REGLES_PLACES.blocagePas)}. Les autres garderont les portes.</p>` : ''}
${!ui.envoi && armeeChoisie()?.vivres <= 0 ? '<p class="alerte">Votre armée manque de vivres. La prévision tient compte de son attaque réduite.</p>' : ''}
${alerte(refus)}
<div class="actions">${bouton('annuler', ui.assaut?'Modifier':'Annuler')}${bouton('attaquer', icone('combat')+(cible.genre==='camp'?' Confirmer le pillage':' Confirmer l’attaque'), { classe: 'principal', refus })}</div>
<details class="bulle"><summary>Troupes adverses</summary>${tableTroupes(troupes)}</details>`;
}

function resumeCombat(c) {
  const k = combatDe(c);
  if (!k) return '';
  const i = k.camps.findIndex(camp => camp.some(p => c.genre === 'ouvrage'
    ? p.genre === 'marche' && ui.state.marches[p.id]?.royaume === proprietaire(c)
    : p.genre === c.genre && p.id === c.id));
  if (i < 0) return '';
  const pertes = n => `${fmtNombre(k.pertes[n].morts)} morts, ${fmtNombre(k.pertes[n].blesses)} blessés`;
  return `<h3>Combat en cours</h3>${lignes([['Engagé depuis', fmtPas(ui.state.pas - k.debut)], ['Son camp', pertes(i)], ['Camp adverse', pertes(1 - i)]])}`;
}

const fmtFacteur = x => '×' + x.toLocaleString('fr-FR', { maximumFractionDigits: 2 });

// Effet des camions sur une armée de tant de soldats, blessés compris.
function effetCamions(camions, soldats) {
  if (!camions) return 'Sans camion : allure ordinaire.';
  if (!soldats) return 'Choisissez des troupes pour connaître l\'effet des camions.';
  const { part, allure } = motorisation(camions, soldats);
  return `Motorisée à ${pourCent(part)} : allure ${fmtFacteur(allure)} dans votre territoire.`;
}

const EFFETS = {
  avantposte: `Ravitaille les armées de son royaume à moins de ${OUVRAGES.avantposte.rayon} lieues, sans les soigner. Se bâtit hors de ses territoires.`,
  bunker: `Les armées de son royaume à moins de ${OUVRAGES.bunker.rayon} lieues ne subissent que ${pourCent(OUVRAGES.bunker.pertes)} des pertes. Se bâtit dans ses territoires ou près d'un de ses avant-postes.`,
  section: `Mur de ${OUVRAGES.section.longueur} lieues : l'ennemi qui le franchit avance à ${pourCent(OUVRAGES.section.ralentissement)} de son allure, ses défenseurs ne subissent que ${pourCent(OUVRAGES.section.pertes)} des pertes. Se bâtit dans ses territoires.`,
};

// Avancement d'un chantier : en cours avec son temps restant, ou interrompu avec la raison.
function lignesChantier(o) {
  const { fait, total } = o.chantier, reste = Math.max(0, total - fait);
  const jauge = ['Chantier', `<progress max="${total}" value="${fait}"></progress> ${pourCent(fait / total)}`];
  return chantierEnCours(o) ? [jauge, ['État', '<span class="plus">en cours</span>'], ['Achèvement', `dans ${dans(reste)}`]]
    : [jauge, ['État', `<span class="moins">interrompu : ${arretChantier(o)}</span>`], ['Reste à bâtir', fmtPas(Math.ceil(reste))]];
}

function lignesAlentour(o) {
  const soldats = liste => fmtSoldats(liste.reduce((n, m) => n + effectif(m.troupes), 0));
  const gardes = gardiensDe(o), auCombat = gardesAuCombat(o), ennemis = menacesDe(o);
  return [['Gardes', gardes.length ? soldats(gardes) : auCombat.length ? `${soldats(auCombat)}, au combat` : 'aucun'],
    ['Menaces', ennemis.length ? `<span class="moins">${soldats(ennemis)} ennemis en vue</span>` : 'aucune']];
}

// Les trois ouvrages qu'une armée peut ouvrir, chacun avec le bouton ou la raison du refus.
function batir(m) {
  const id=TERRITOIRES[zoneEn(m.x,m.y)]?.place;
  return '<h3>Sur cette position</h3>'+GENRES_OUVRAGES.map(genre=>{
    const t=OUVRAGES[genre], avis=avisBatir(m,genre);
    return voletDetail(t.nom,'<p>'+EFFETS[genre]+'</p><p class="note">'+fmtQuantites(t.cout)+' · '+t.ingenieurs+' ingénieurs · '+fmtPas(t.pas)+'</p>'+
      (avis.raison?alerte(avis.raison):'<div class="actions">'+bouton('batir','Bâtir · '+t.nom,{genre,classe:'principal'})+'</div>'));
  }).join('')+(id && ui.state.places[id].proprio===m.royaume ? '<h3>Territoire de '+PLACES[id].nom+'</h3>'+travaux(id):'<p class="note">Les constructions civiles exigent un territoire à vous.</p>');
}

function panneauArmee(m) {
  const s = ui.state;
  const garde = placeProche(m, COMBAT.porteeGarde);
  const depot = placeProche(m, COMBAT.portee);
  const vivres = ravitaillement(m);
  // Un chantier reste « gardé » par l'armée qui se bat devant lui : c'est là qu'il faut lire pourquoi il s'arrête.
  const chantiers = Object.values(s.ouvrages).filter(o => o.royaume === m.royaume && o.chantier
    && [...gardiensDe(o), ...gardesAuCombat(o)].some(g => g.id === m.id));
  const refusDepot = ui.depot && verifierOrdre(s, { type: 'garnir', royaume: s.joueur, marche: m.id, troupes: ui.depot }).raison;
  const titre=entete('Armée '+(armeesDe(m.royaume).indexOf(m)+1)+' · '+fmtSoldats(effectif(m.troupes)), statut(m))+
    (m.butin?'<p class="encours">'+icone('depot')+' '+fmtNombre(m.butin)+' en transit · '+fmtQuantites(repartitionButin(m.butin))+'</p>':'');
  if (ui.depot) return titre+`${ui.depot ? `<h3>Garnison pour ${depot.nom}</h3>${curseurs(ui.depot, m.troupes)}
<p class="note">Les blessés entrent avec le détachement et sont soignés dans la place.</p>${alerte(refusDepot)}
<div class="actions">${bouton('tout', 'Tout')}${bouton('deposer', `Laisser ${fmtSoldats(effectif(ui.depot))}`, { classe: 'principal', refus: refusDepot })}${
    bouton('annuler', 'Annuler')}</div>` : ''}
`;
  const gardes=chantiers.map(o=>'<h3>'+OUVRAGES[o.genre].nom+'</h3>'+lignes([...lignesChantier(o),...lignesAlentour(o)])+
    '<div class="actions">'+bouton('ouvrage','Voir le chantier',{id:o.id})+'</div>').join('');
  if (ui.onglet==='batir') return titre+gardes+batir(m);
  if (ui.onglet==='effectifs') return titre+(m.general?'<p class="equipe">'+infoChef(m.general,m.grade)+'</p>':'')+tableTroupes(m.troupes,m.blesses)+allureColonne(m.troupes)+
    lignes([['Allure',fmtNombre(allure(s,m)*TEMPS.pasParMinute)+' lieues/min'],m.camions>0&&['Camions',fmtNombre(m.camions)]])+
    (m.camions?'<p>'+effetCamions(m.camions,effectif(m.troupes)+effectif(m.blesses))+'</p>':'')+
    (effectif(m.blesses)?'<p>Faites entrer les blessés dans une de vos places pour les soigner.</p>':'')+'<p>'+vivres.texte+'</p>';
  return titre+'<div class="raccourcis">'+bouton('suivre',icone('cible')+'Suivre',{presse:ui.suivre===m.id})+
    (m.route.length?bouton('arreter',icone('replier')+'Arrêter'):bouton('rentrer',icone('retour')+'Rentrer'))+
    bouton('onglet',icone('armee')+'Troupes',{zone:'effectifs'})+bouton('onglet',icone('construction')+'Bâtir',{zone:'batir'})+'</div>'+
    '<div class="actions">'+(m.route.length?bouton('rentrer','Rentrer'):'')+
    (garde?bouton('entrerIci','Entrer dans '+garde.nom,{id:garde.id}):'')+
    (depot?bouton('depot','Laisser une garnison'):'')+'</div>'+
    (vivres.classe==='plus'?'':'<p class="vivres '+vivres.classe+'">'+vivres.texte+'</p>')+
    gardes+resumeCombat({genre:'marche',id:m.id})+'<p class="note">'+
    (m.combat?'Rompre le combat entraîne un dernier échange de pertes.':'Touchez une destination ou faites glisser l’armée.')+'</p>';
}

// Formation : une levée à la fois par type de troupe, dont la taille dépend du palier de la cité.
function formation(place) {
  const s = ui.state, { recrutements } = s.royaumes[s.joueur];
  const lot = lotMax(s, s.joueur);
  return scene(ui.ongletUnite)+'<div class="types">'+TYPES.map(t=>bouton('unite',medaille(t)+'<span>'+({infanterie:'Infanterie',cavalerie:'Mobiles',artillerie:'Lourds',ingenieurs:'Génie',paras:'Paras'})[t]+'</span>',{unite:t,titre:UNITES[t].nom,presse:ui.ongletUnite===t})).join('')+'</div><p class="note">Jusqu’à '+fmtSoldats(lot)+' par levée.</p>'+ `
${TYPES.filter(t=>t===ui.ongletUnite).map(unite => {
    const { nom } = UNITES[unite], pasPar100=dureeLot(s,s.joueur,unite,100);
    const titre = `<p class="unite" id="formation-${unite}">${nom} <small>(${fmtPas(pasPar100)} par centaine)</small></p>`;
    const levee = recrutements.find(r => r.type === unite && (r.place??citeDe(s.joueur).id)===place);
    const requis=refusFormation(s,s.joueur,place,unite);
    if(requis&&!levee)return titre+alerte(requis)+'<div class="actions">'+bouton('onglet',icone('construction')+' Bâtir',{zone:'travaux'})+'</div>';
    if (levee) return `${titre}<p class="encours">Levée en cours : ${fmtSoldats(levee.nombre)}, prêts dans ${dans(levee.fin - s.pas)}.</p>`;
    const nombre = ui.levees[unite];
    const raison = nombre ? verifierOrdre(s, { type: 'recruter', royaume: s.joueur, place, unite, nombre }).raison : 'Indiquez un nombre de soldats.';
    return `${titre}<div class="recrues">${[100, 500, 1000].map(k => bouton('quantite', fmtNombre(k), { unite, n: k, presse: nombre === k })).join('')}${
      bouton('maximum', 'Maximum', { unite })}</div>
<div class="levee"><input type="number" data-levee="${unite}" aria-label="${nom} : soldats à former" min="1" max="${lot}" step="1" value="${nombre || ''}">${
      bouton('former', 'Lancer la formation', { unite, classe: 'principal', refus: raison })}</div>
${nombre ? `<p class="devis">Coût : ${fmtCout(unite, nombre)}. Durée : ${fmtPas(dureeLot(s,s.joueur,unite,nombre))}.</p>${alerte(raison)}` : ''}`;
  }).join('')}`;
}

// Palier de la cité : il fixe la taille des levées.
function palierCite() {
  const s = ui.state, r = s.royaumes[s.joueur];
  const lot = lotMax(s, s.joueur);
  const suivant = CITE.paliers[r.palier];
  const projet = !r.elevation && suivant;
  const avis = verifierOrdre(s, { type: 'elever', royaume: s.joueur });
  return `<h3>Palier de la cité</h3>
${lignes([
    ['Palier', `${r.palier}/${CITE.paliers.length}, ${CITE.paliers[r.palier - 1].nom.toLowerCase()}`],
    ['Taille d\'une levée', fmtSoldats(lot)],
    ['Production de base', '+'+pourCent((r.palier-1)*REVENUS.parPalier)+(suivant?' → +'+pourCent(r.palier*REVENUS.parPalier):'')],
    r.elevation && ['Chantier', `${suivant.nom.toLowerCase()}, encore ${dans(r.elevation.fin - s.pas)}`],
    projet && ['Palier suivant', suivant.nom.toLowerCase()],
    projet && ['Levées', `${fmtSoldats(suivant.lot)} (+${fmtNombre(suivant.lot - lot)})`],
    projet && ['Coût', fmtQuantites(suivant.cout)],
    projet && ['Durée', fmtPas(suivant.pas)],
  ])}
${r.elevation ? '' : suivant ? `${alerte(avis.raison)}<div class="actions">${bouton('elever', 'Élever la cité', { refus: avis.raison })}</div>`
    : '<p class="note">La cité a atteint son dernier palier.</p>'}`;
}

// Parc de camions du royaume et fabrication, dans le panneau de la cité.
function camions() {
  const s = ui.state, r = s.royaumes[s.joueur], regle = LOGISTIQUE.camion;
  const nombre = ui.fabrication;
  const raison = nombre ? verifierOrdre(s, { type: 'fabriquer', royaume: s.joueur, nombre }).raison : 'Indiquez un nombre de camions.';
  return `${lignes([
    ['Au parc', fmtNombre(r.camions)],
    ['En campagne', fmtNombre(armeesDe(s.joueur).reduce((n, m) => n + (m.camions || 0), 0))],
    ['Par fabrication', `${fmtNombre(lotCamions())} au plus`],
  ])}
<p class="note">${regle.soldats} soldats par camion. Vitesse ${fmtFacteur(regle.allure)} pour une armée entièrement motorisée sur vos terres uniquement.</p>
${r.fabrication ? `<p class="encours">Fabrication en cours : ${fmtNombre(r.fabrication.nombre)} camions, prêts dans ${dans(r.fabrication.fin - s.pas)}.</p>`
    : `<div class="recrues">${[10, 50].map(k => bouton('lot', fmtNombre(k), { n: k, presse: nombre === k })).join('')}${bouton('maxCamions', 'Maximum')}</div>
<div class="levee"><input type="number" data-fabrication aria-label="Camions à fabriquer" min="1" max="${lotCamions()}" step="1" value="${nombre || ''}">${
      bouton('fabriquer', 'Fabriquer', { classe: 'principal', refus: raison })}</div>
${nombre ? `<p class="devis">Coût : ${fmtQuantites(Object.fromEntries(Object.entries(regle.cout).map(([k, prix]) => [k, prix * nombre])))}. Durée : ${
      fmtPas(dureeLot(s,s.joueur,'camion',nombre))}.</p>${alerte(raison)}` : ''}`}`;
}

function choixAssaut(){
  const s=ui.state, cible=ui.assaut.cible,p=positionDe(cible);
  const distance=a=>Math.hypot(a.x-p.x,a.y-p.y);
  const armees=armeesDe(s.joueur);
  const mobile=armees.map((m,i)=>{
    const avis=verifierOrdre(s,{type:'marcher',royaume:s.joueur,marche:m.id,cible:ui.assaut.cible});
    const note=m.combat?'Quitter le combat coûte un dernier échange de pertes.':statut(m);
    return bouton('source',icone('armee')+'<span>Armée '+(i+1)+(m.id===ui.prioritaire?' · sélectionnée':'')+'<small>'+(avis.raison||note)+'</small></span>'+fmtNombre(effectif(m.troupes))+icone('fleche'),{genre:'marche',id:m.id,classe:'ligne',refus:avis.raison});
  });
  const prio=armees.findIndex(m=>m.id===ui.prioritaire);
  if(prio>0)mobile.unshift(mobile.splice(prio,1)[0]);
  const places=territoiresTenus(s.joueur).map(z=>PLACES[z.place]).sort((a,b)=>distance(a)-distance(b));
  const depart=q=>{
    const n=effectif(disponibles(s,q.id)), refus=refusEnvoi(q.id);
    const detail=refus||(s.places[q.id].batiments?.aerodrome?'Aérodrome · ':'')+fmtSoldats(n)+' disponibles';
    return bouton('source',icone('cite')+'<span>'+q.nom+'<small>'+detail+'</small></span>'+icone('fleche'),{genre:'place',id:q.id,classe:'ligne',refus});
  };
  const autres=places.filter(p=>!urbaine(p.id));
  return entete((cible.mode==='taxer'?'Taxer ':cible.mode==='piller'?'Piller ':'Attaquer ')+p.nom,'Choisir une armée','annuler')+
    (mobile.length?'<h3>Armées en campagne</h3>'+mobile.join(''):'')+
    '<h3>Créer depuis une ville</h3>'+places.filter(p=>urbaine(p.id)).map(depart).join('')+
    (autres.length?voletDetail('Forts et cols',autres.map(depart).join('')):'');
}

function infoChef(id,niveau){
  if(!id)return '';
  const g=GENERAUX[id];
  return g.nom+' · G'+niveau+' · '+g.role+' '+pourCent(bonus({general:id,grade:niveau},id));
}
function chefs(){
  const s=ui.state, id=ui.envoi.general;
  if(!aEcole(s,s.joueur))return '';
  const nom=g=>infoChef(g,grade(s,s.joueur,g));
  return voletDetail(id?nom(id):'Choisir un général',
    Object.keys(GENERAUX).map(g=>{
      const refus=refusChef(s,s.joueur,g);
      return bouton('general',nom(g)+(refus?' · en mission':''),{id:g,refus,presse:id===g,classe:'ligne'});
    }).join('')+bouton('general','Sans général',{id:'',classe:'ligne',presse:!id})+
    '<p class="note">Un grade toutes les '+COMMANDEMENT.victoires+' victoires, jusqu’au grade '+COMMANDEMENT.max+'.</p>');
}
function allureColonne(t){
  const lente=plusLente(t);
  return lente?'<p class="note">Allure de la colonne · '+UNITES[lente].nom+' · '+fmtNombre(UNITES[lente].vitesse*TEMPS.pasParMinute)+' lieues/min en plaine</p>':'';
}
function panneauEnvoi(){
  const {place,troupes,camions,cible,saut}=ui.envoi;
  const s=ui.state, n=effectif(troupes), parc=s.royaumes[s.joueur].camions, dispo=disponibles(s,place);
  const mer=cible?.genre==='place'&&outremer(place,cible.id);
  const but=cible&&existe(cible)&&(!estMien(cible)||mer);
  const projet=s.places[place].projet;
  const suspendu=projet && troupes.ingenieurs>0 && equipeLocale(s,place)-troupes.ingenieurs<TRAVAUX[projet.type].ingenieurs;
  const details=curseurs(troupes,dispo,saut?['paras']:TYPES.filter(t=>dispo[t]))+(parc&&!saut&&!mer?'<label class="curseur"><span>Camions</span><output>'+fmtNombre(camions)+' / '+fmtNombre(parc)+'</output><input type="range" data-camions min="0" max="'+parc+'" step="1" value="'+camions+'"></label><p class="note">'+effetCamions(camions,n)+'</p>':'');
  const aerien=!mer&&(saut||but&&cible.genre==='place'&&s.places[place].batiments?.aerodrome&&dispo.paras>0);
  const motif=mer?verifierMer(s,{royaume:s.joueur,place,destination:cible.id,mission:'passage'},troupes).raison:saut?refusVol(s,{place,cible,royaume:s.joueur,camions},troupes,n):'';
  return entete(ui.taille==='mini'?'Touchez la destination':but?'Vers '+nomCible(cible):'Déployer',PLACES[place].nom+' · '+fmtSoldats(n),'annuler')+
    (aerien?'<div class="actions">'+bouton('parachuter',saut?'Revenir à la marche':'Parachuter · '+fmtNombre(dispo.paras),{presse:!!saut})+'</div>':'')+
    '<div class="actions">'+[25,50,100].map(k=>bouton('part',k===100?(mer?'Remplir':'Tout'):k+' %',{n:k,presse:mer?n===Math.ceil(Math.min(MER.places,effectif(dispo))*k/100):(saut?['paras']:TYPES).every(t=>troupes[t]===Math.ceil(dispo[t]*k/100))})).join('')+'</div>'+
    (mer?'<p class="note">Chargement du cargo · '+fmtPas(MER.transport)+' · '+fmtNombre(MER.places)+' places · sans camions</p>':saut?'<p class="note">Saut direct · '+fmtPas(SAUT.pas)+' · parachutistes seuls</p>':allureColonne(troupes))+
    '<p class="note">'+fmtNombre(effectif(dispo)-n)+' disponibles en réserve</p>'+
    (suspendu?alerte('Ce départ laissera trop peu d’ingénieurs pour poursuivre le chantier.'):'')+
    voletDetail('Ajuster les troupes'+(parc&&!saut&&!mer?' et les camions':''),details)+chefs()+alerte(motif)+
    '<div class="actions">'+bouton('destination',icone('marche')+(mer&&estMien(cible)?' Embarquer':but?cible.mode==='taxer'?'Prévoir la collecte':'Prévoir l’assaut':'Choisir la destination'),{classe:'principal',refus:n?motif:'Sélectionnez des troupes.'})+'</div>';
}

const rapport = p => {
  const {ressource,base,gain}=productionGarnison(ui.state,p.id);
  return ['Par minute',fmtNombre(base)+' '+NOMS_RESSOURCES[ressource]+(gain?' + '+fmtNombre(gain)+' par la garnison':'')];
};

// Place d'un autre : ce que l'on en voit.
function detailsPlace(p) {
  const s = ui.state, e = s.places[p.id];
  const ouvriers = effectif(travailleurs(s, p.id)), gardes = auxPortes(p.id), blocage = blocageRestant(s, p.id);
  return `${tableTroupes(e.garnison)}
${lignes([
    ouvriers > 0 && ['Combattants', fmtNombre(effectif(combattants(s, p.id)))],
    ouvriers > 0 && ['Postes fixes', fmtNombre(ouvriers)],
    gardes > 0 && ['Armées à ses portes', fmtSoldats(gardes)],
    blocage > 0 && ['Garnison bloquée', `encore ${dans(blocage)}`],
    remparts(p.id),
    ['Fortifications', e.fortification ? FORTIFICATIONS[e.fortification - 1].nom : 'aucune'],
    ['Territoire', TERRITOIRES[p.territoire].nom],
    rapport(p),
  ])}
${resumeCombat({ genre: 'place', id: p.id })}`;
}

function garnison(p) {
  const s = ui.state, e = s.places[p.id];
  const blesses = effectif(e.blesses), blocage = blocageRestant(s, p.id);
  const soins = combatDe({ genre: 'place', id: p.id }) ? 'soins suspendus pendant le combat'
    : `${fmtNombre(REGLES_PLACES.soinsParHeure * p.niveau)} guéris par heure`;
  return `${tableTroupes(e.garnison)}
${lignes([
    ['Combattants', fmtNombre(effectif(combattants(s, p.id)))],
    ['Postes fixes', fmtNombre(effectif(travailleurs(s, p.id)))],
    ['Blessés en soin', blesses ? `${fmtNombre(blesses)}, ${soins}` : 'aucun'],
    blocage > 0 && ['Rétablissent l\'ordre', `${fmtSoldats(effectif(e.blocage.troupes))}, encore ${dans(blocage)}`],
    ['Disponibles à l\'envoi', fmtNombre(effectif(disponibles(s, p.id)))],
    ['Territoire', TERRITOIRES[p.territoire].nom],
    rapport(p),
  ])}`;
}

function repartitionVille(p,part){
  const s=ui.state, bilan=productionGarnison(s,p.id,part);
  const total=effectif(s.places[p.id].garnison),a=total-bilan.fixes;
  return '<div class="equipes"><span>'+medaille('infanterie')+'<span>Défense<b>'+fmtNombre(a)+'</b></span></span>'+
    '<span>'+medaille('ingenieurs')+'<span>Bloqués au travail<b>'+fmtNombre(bilan.fixes)+'</b></span></span></div>'+
    '<div class="balance"><i style="width:'+100*a/Math.max(1,total)+'%"></i></div>';
}

function production(p){
  const s=ui.state,e=s.places[p.id],voulue=Math.round(100*(e.rappel?.part??e.travail));
  const part=ui.travail?.place===p.id?ui.travail.part:voulue;
  const {ressource,base,gain,parMinute,fixes,affectes,plafond}=productionGarnison(s,p.id,part/100);
  const rappel=part<Math.round(e.travail*100);
  const refus=part===voulue?'Déplacez le curseur pour modifier la répartition.':verifierOrdre(s,{type:'affecter',royaume:s.joueur,place:p.id,part:part/100}).raison;
  return scene(p.genre==='cite'?'cite':'ville',p.niveau)+
    '<div class="recolte">'+icone(ressource)+'<span><b>Production de '+NOMS_RESSOURCES[ressource]+'</b><small>'+fmtNombre(base)+' de base · +'+fmtNombre(gain)+' des soldats</small></span><strong>+'+fmtNombre(parMinute)+'/min</strong></div>'+
    '<p class="note">Royaume après entretien · '+fmtSigne(revenus(s,s.joueur)[ressource]+gain-productionGarnison(s,p.id).gain)+'/min</p>'+
    '<label class="curseur emploi"><span>Soldats affectés</span><output>'+fmtNombre(affectes)+' · '+part+' %</output><input type="range" min="0" max="100" step="5" data-part value="'+part+'"></label>'+
    repartitionVille(p,part/100)+
    '<p class="note">'+(affectes?fmtNombre(affectes-fixes)+' des soldats affectés restent mobilisables.':'La ville produit même sans soldats.')+
    (affectes>plafond?' Seuls '+fmtNombre(plafond)+' augmentent le rendement.':'')+'</p>'+
    (e.rappel?'<p class="encours">Rappel à '+pourCent(e.rappel.part)+' dans '+dans(e.rappel.fin-s.pas)+'.</p>':'')+
    (part!==voulue?alerte(refus):'')+
    '<div class="actions">'+bouton('affecter',part===voulue?'Répartition actuelle':rappel?'Rappeler · '+fmtPas(REGLES_PLACES.rappelPas):'Appliquer la répartition',{classe:'principal',refus})+'</div>';
}

function fortifications(p) {
  const s = ui.state, e = s.places[p.id];
  const suivant = FORTIFICATIONS[e.fortification];
  const avis = verifierOrdre(s, { type: 'fortifier', royaume: s.joueur, place: p.id });
  return `<h3>Fortifications</h3>
${lignes([
    ['Niveau', `${e.fortification}/${FORTIFICATIONS.length}${e.fortification ? `, ${FORTIFICATIONS[e.fortification - 1].nom.toLowerCase()}` : ''}`],
    remparts(p.id),
    e.chantier && ['Chantier', `${suivant.nom.toLowerCase()}, encore ${dans(e.chantier.fin - s.pas)}`],
    !e.chantier && suivant && ['Prochain niveau', `${suivant.nom.toLowerCase()}, +${fmtNombre(suivant.remparts)} remparts`],
    !e.chantier && suivant && ['Coût', fmtQuantites(suivant.cout)],
    !e.chantier && suivant && ['Durée', fmtPas(suivant.pas)],
  ])}
${e.chantier ? '' : suivant ? `${alerte(avis.raison)}<div class="actions">${bouton('fortifier', `Bâtir : ${suivant.nom.toLowerCase()}`, { refus: avis.raison })}</div>`
    : '<p class="note">Les fortifications sont achevées.</p>'}`;
}

function voletDetail(titre, contenu) {
  return '<details class="tiroir"><summary>'+titre+'</summary>'+contenu+'</details>';
}
function chantierCivil(id){
  const s=ui.state, projet=s.places[id].projet;
  if (!projet) return '';
  const {type,destination,reste}=projet, t=TRAVAUX[type];
  const motif=interruption(s,id,type,destination);
  return '<p class="encours">'+t.nom+(destination?' → '+PLACES[destination].nom:'')+' · '+(motif?'En attente':dans(reste))+
    '<progress max="'+t.pas+'" value="'+(t.pas-reste)+'"></progress></p>'+alerte(motif);
}
function travaux(id){
  const s=ui.state, p=s.places[id], locaux=sites(id), n=equipeLocale(s,id);
  const production=locaux.mine?.genre;
  const effets={
    caserne:'Forme les fantassins et les ingénieurs sur place.',
    aerodrome:'Forme et parachute des troupes à '+SAUT.portee+' lieues en '+fmtPas(SAUT.pas)+'.',
    ecole:'Débloque trois généraux et réduit de 20 % la durée des formations du royaume.',
    usine:'Forme les deux types de blindés en ville. Fabrication des camions 25 % plus courte.',
    ferme:'+'+TRAVAUX.ferme.revenu.ble+' blé/min',port:'+'+TRAVAUX.port.revenu.or+' or/min',
    mine:production?'+'+TRAVAUX.mine.revenu[production]+' '+NOMS_RESSOURCES[production]+'/min':'Nécessite un gisement.',
    rail:'Marche ×2 sur la voie tant que vous tenez les deux villes.'
  };
  function fiche(type,destination){
    const t=TRAVAUX[type];
    const titre=t.nom+(destination?' → '+PLACES[destination].nom:'');
    const fini=destination?s.voies?.some(v=>v.includes(id)&&v.includes(destination)):p.batiments?.[type];
    const ordre={type:'amenager',royaume:s.joueur,place:id,batiment:type,destination};
    const avis=verifierOrdre(s,ordre);
    const effet=type==='mine'&&!production?'':effets[type];
    const etat=fini?'En service':avis.ok?fmtPas(t.pas):!locaux[type]&&!destination?'Indisponible':n<t.ingenieurs?t.ingenieurs+' ing.':'Bloqué';
    return voletDetail('<span>'+titre+'</span><small class="'+(fini||avis.ok?'plus':'')+'">'+etat+'</small>',
      '<p>'+effet+'</p>'+(fini?'':(locaux[type]||destination?'<p class="note">'+fmtQuantites(t.cout)+' · '+t.ingenieurs+' ingénieurs · '+fmtPas(t.pas)+'</p>':'')+
      (avis.ok?'<div class="actions">'+bouton('amenager','Construire · '+titre,{id,batiment:type,destination:destination||'',classe:'principal'})+'</div>':alerte(avis.raison))));
  }
  const voies=destinations(s,id);
  return '<p class="equipe">'+icone('construction')+fmtNombre(n)+' ingénieurs disponibles'+(n<150?bouton('genie','Former'):'')+'</p>'+
    chantierCivil(id)+
    [...(PLACES[id].genre==='ville'?['caserne']:[]),'usine',...(urbaine(id)?['ecole','aerodrome']:[]),'ferme','mine','port'].map(type=>fiche(type)).join('')+
    (voies.length ? voies.map(b=>fiche('rail',b)).join(''):voletDetail('Chemin de fer','<p>Contrôlez deux villes voisines reliées par une route terrestre directe.</p>'))+
    '<p class="note">Les ingénieurs en garnison ou à l’arrêt travaillent ici. S’ils partent, le chantier attend leur retour. Les réductions de durée ne se cumulent pas.</p>';
}
function panneauPlace(p) {
  const s=ui.state, id=p.id, r=s.royaumes[s.joueur], cible={genre:'place',id};
  const sousTitre=nomGenre(p)+' · Niv. '+p.niveau;
  if (!estMien(cible)) return entete(p.nom,pastille(proprietaire(cible))+proprio(cible)+' · '+sousTitre)+
    (p.genre==='ville'||p.genre==='cite'?scene(p.genre,p.niveau):'')+
    '<div class="recolte">'+icone('bouclier')+'<span><b>'+fmtSoldats(effectif(combattants(s,id)))+'</b><small>En défense</small></span>'+icone(TERRITOIRES[p.territoire].ressource)+'<strong>+'+fmtNombre(productionGarnison(s,id).parMinute)+'/min</strong></div>'+
    '<div class="actions">'+bouton('assaut',icone('combat')+' Attaquer',{classe:'principal'})+'</div>'+voletDetail('Défenses et territoire',detailsPlace(p));
  const cite=id===citeDe(s.joueur).id;
  const n=effectif(disponibles(s,id)), refus=refusEnvoi(id);
  const titre=entete(p.nom,(cite?'Capitale · Palier '+r.palier:sousTitre)+' · '+fmtNombre(n)+' disponibles');
  if(ui.onglet==='production')return entete('Production',p.nom+' · Niv. '+p.niveau+(cite?' · Palier '+r.palier:''))+production(p);
  if (ui.onglet==='travaux') return entete('Construction',p.nom)+travaux(id);
  if (urbaine(id) && ui.onglet==='troupes') return entete('Formation',p.nom)+formation(id);
  if (cite && ui.onglet==='parc') return titre+camions();
  if (ui.onglet==='gestion') return titre+
    voletDetail('Garnison et soins',garnison(p)+(cite?'<p>'+fmtNombre(effectif(r.hopital))+' / '+fmtNombre(CITE.hopitalMax)+' lits · '+fmtNombre(CITE.soinsParHeure)+' soins par heure</p>':''))+
    bouton('onglet',icone('depot')+' Production'+icone('fleche'),{zone:'production',classe:'ligne'})+voletDetail('Fortifications',fortifications(p))+
    (cite?voletDetail('Améliorer la capitale',palierCite())+'<div class="actions">'+bouton('onglet',icone('camions')+' Camions',{zone:'parc'})+'</div>':'');
  const files=r.recrutements.filter(l=>(l.place??citeDe(s.joueur).id)===id).map(l=> UNITES[l.type].nom+' · '+dans(l.fin-s.pas));
  if(cite&&r.fabrication) files.push('Camions · '+dans(r.fabrication.fin-s.pas));
  if(s.places[id].rappel) files.push('Rappel · '+dans(s.places[id].rappel.fin-s.pas));
  const bilan=productionGarnison(s,id);
  return titre+(urbaine(id)?scene(p.genre,p.niveau):'')+
    bouton('onglet',icone(bilan.ressource)+'<span>Production de '+NOMS_RESSOURCES[bilan.ressource]+'<small>Avant entretien</small></span><strong>+'+fmtNombre(bilan.parMinute)+'/min</strong>'+icone('fleche'),{zone:'production',classe:'ligne rendement'})+
    repartitionVille(p)+
    '<div class="raccourcis">'+
    bouton('envoi',icone('marche')+'Déployer',{refus})+
    (urbaine(id)?bouton('onglet',icone('former')+'Former',{zone:'troupes'}):'')+
    bouton('onglet',icone('construction')+'Bâtir',{zone:'travaux'})+
    bouton('onglet',icone('depot')+'Gérer',{zone:'gestion'})+'</div>'+

    (ui.armee?'<div class="actions">'+bouton('entrer','Accueillir les '+fmtSoldats(effectif(s.marches[ui.armee].troupes)))+'</div>':'')+
    alerte(refus)+resumeCombat(cible)+chantierCivil(id)+(files.length?'<p class="encours">'+files.join('<br>')+'</p>':'');
}
function assaillants() {
  const armees=armeesDe(ui.state.joueur), cite=citeDe(ui.state.joueur);
  const depart=ui.selection.genre!=='ouvrage' && estMien({genre:'place',id: cite.id});
  return (depart?'<div class="actions">'+bouton('depuisCite','Préparer depuis '+cite.nom,{classe:'principal',refus:refusEnvoi(cite.id)})+'</div>':'')+
    (armees.length ? '<h3>Armées en campagne</h3>'+armees.map(m=>bouton('viser','<b>'+fmtSoldats(effectif(m.troupes))+'</b><small>'+statut(m)+'</small>',{id:m.id,classe:'ligne'})).join(''):
    depart?'':'<p class="note">Déployez une armée depuis votre ville.</p>');
}

function choixVillage(cible){
  return '<div class="options">'+['taxer','piller'].map(mode=>bouton('operation',mode==='taxer'?'Taxer':'Piller',{mode,presse:cible.mode===mode})).join('')+'</div>';
}
function panneauCamp(c) {
  const etat=ui.state.camps[c.id],cible={genre:'camp',id:c.id};
  const action=(mode,nom,picto,detail)=>{
    const regle=VILLAGES[mode];
    return bouton('assaut',medaille(picto)+'<span>'+nom+'<small>'+detail+' · '+fmtPas(regle.delai)+'</small></span><b>'+fmtNombre(regle.stock*c.niveau)+'</b>'+icone('fleche'),
      {mode,classe:'ligne expedition',refus:mode==='taxer'&&combatDe(cible)?'La milice combat déjà.':null});
  };
  return entete(c.nom,'Village indépendant · Niveau '+c.niveau)+scene('village',c.niveau)+
    (etat.retour!==null?'<p class="encours">Nouvelles réserves dans '+dans(etat.retour-ui.state.pas)+'.</p>':
    action('taxer','Taxer','gerer','Sans combat')+action('piller','Piller','ordre',fmtNombre(effectif(etat.troupes))+' gardes')+
    '<p class="note">Une ressource par soldat valide au retour. Le délai correspond au renouvellement des réserves.</p>'+resumeCombat(cible)+voletDetail('Milice du village',tableTroupes(etat.troupes)));
}
function panneauEnnemi(m) {
  const etat = m.combat ? 'Au combat' : m.route.length ? 'En marche' : 'Au repos';
  return `${entete(fmtSoldats(effectif(m.troupes)), `${pastille(m.royaume)}${majuscule(nomRoyaume(m.royaume))}, ${etat.toLowerCase()}`)}${
    (m.general?'<p>'+infoChef(m.general,m.grade)+'</p>':'')+tableTroupes(m.troupes, m.blesses)}${resumeCombat({ genre: 'marche', id: m.id })}${assaillants()}`;
}

function panneauOuvrage(o) {
  const s = ui.state, regle = OUVRAGES[o.genre], cible = { genre: 'ouvrage', id: o.id };
  const mien = o.royaume === s.joueur;
  const zone = zoneEn(o.x, o.y);
  const armee = ui.armee && s.marches[ui.armee];
  const refus = armee && !mien ? verifierOrdre(s, { type: 'marcher', royaume: s.joueur, marche: armee.id, cible }).raison : '';
  const avec = armee ? `l'armée choisie (${fmtSoldats(effectif(armee.troupes))})` : '';
  return `${entete(regle.nom, `${pastille(o.royaume)}${majuscule(nomRoyaume(o.royaume))}${zone ? `, ${TERRITOIRES[zone].nom}` : ''}`)}
${lignes([
    ['Solidité', `<meter min="0" max="${regle.solidite}" value="${o.solidite}"></meter> ${fmtNombre(o.solidite)}/${fmtNombre(regle.solidite)}`],
    ...(o.chantier ? lignesChantier(o) : [['État', 'achevé']]),
    ...lignesAlentour(o),
  ])}
<p class="note">${EFFETS[o.genre]}</p>
${resumeCombat(cible)}
${!mien ? (armee ? `${alerte(refus)}<div class="actions">${bouton('versOuvrage', `Attaquer avec ${avec}`, { classe: 'principal', refus })}</div>` : assaillants())
    : armee ? `<div class="actions">${bouton('versOuvrage', `Y envoyer ${avec}`, { classe: 'principal' })}</div>`
      : o.chantier ? '<p class="note">Pour faire avancer le chantier, choisissez une armée qui compte assez d\'ingénieurs, puis touchez l\'ouvrage.</p>' : ''}`;
}

function cibleMultiple(){
  return entete('Sur cette position','Choisissez une cible','annuler')+ui.choixCible.map((c,i)=>{
    const m=c.genre==='marche'?ui.state.marches[c.id]:null;
    const nom=m?'Armée '+(armeesDe(m.royaume).indexOf(m)+1)+' · '+fmtSoldats(effectif(m.troupes)):majuscule(nomCible(c));
    const type=m?'armee':c.genre==='ouvrage'?'construction':c.genre==='place'?'cite':'combat';
    return bouton('cibler',icone(type)+'<span>'+nom+'<small>'+proprio(c)+'</small></span>'+icone('fleche'),{n:i,classe:'ligne'});
  }).join('');
}
function panneau() {
  if (ui.panneauGlobal) return global();
  if (ui.choixCible) return cibleMultiple();
  if (ui.vise) return panneauVise();
  if (ui.envoi) return panneauEnvoi();
  if (ui.assaut) return choixAssaut();
  const c = ui.selection;
  if (!c) return '';
  if (c.genre === 'place') return panneauPlace(PLACES[c.id]);
  if (c.genre === 'camp') return panneauCamp(CAMPS[c.id]);
  if (c.genre === 'ouvrage') return panneauOuvrage(ui.state.ouvrages[c.id]);
  return armeeChoisie() ? panneauArmee(armeeChoisie()) : panneauEnnemi(ui.state.marches[c.id]);
}

/* Conseils, mode développement, messages, panne, voile */

const CONSEILS = [
  'Touchez Cité pour former des troupes.',
  'Depuis une ville, choisissez Déployer.',
  'Touchez une ville, puis Attaquer pour choisir votre armée.',
  'Après la conquête, 10 % des troupes restent en garnison.',
  'Faites rentrer vos blessés pour les soigner.',
  'Hors de vos terres, un avant-poste fournit des vivres.',
  'Formez des ingénieurs, puis touchez Bâtir.',
  'Le monde continue en votre absence. Un siège en cours se poursuit.',
];

export function passerConseil() {
  ui.conseil = ui.conseil + 1 < CONSEILS.length ? ui.conseil + 1 : null;
}

// Les trois premiers conseils avancent d'eux-mêmes quand le geste est fait.
function avancerConseil() {
  if (ui.conseil === 0 && ui.selection?.id === citeDe(ui.state.joueur).id) ui.conseil = 1;
  if (ui.conseil !== null && ui.conseil < 2 && armeesDe(ui.state.joueur).length) ui.conseil = 2;
  if (ui.conseil === 2 && ui.vise) ui.conseil = 3;
}

const SAUTS = [['+1 h', TEMPS.pasParHeure], ['+1 j', TEMPS.pasParJour], ['+5 j', 5 * TEMPS.pasParJour]];
const dev = () => `<details class="outils"><summary>${ui.essai ? 'Essai libre' : 'Essais'}</summary><p class="dev"><b>${ui.essai ? 'Sans sauvegarde' : 'Mode développement'}</b>${[1, 8, 60, 720, 7200].map(n => bouton('vitesse', '×' + fmtNombre(n), { n, presse: ui.vitesse === n })).join('')}${
  SAUTS.map(([nom, pas]) => bouton('saut', nom, { pas })).join('')}<label><input type="checkbox" data-dev="absence"${
  ui.absenceDev ? ' checked' : ''}> compter comme une absence</label></p></details>`;

function centre() {
  const s = ui.state, cite = { genre: 'place', id: citeDe(s.joueur).id };
  const siege = !s.fin && estMien(cite) && combatDe(cite);
  return (ui.dev ? dev() : '')+(ui.essai && ui.dev ? bouton('terrain',ui.cel?'Carte peinte':'Cel-shading',{classe:'bascule'}) : '')
    + (siege ? '<p class="siege">Votre cité est assiégée : ce siège continuera si vous quittez le jeu.</p>' : '')
    + (s.fin ? `<p>Partie terminée. ${bouton('bilan', 'Voir le bilan')}</p>`
      : ui.conseil === null || ui.selection || ui.panneauGlobal || siege ? '' : `<p class="conseil">${icone('drapeau')}<span>${CONSEILS[ui.conseil]}</span> ${
        bouton('suivant', ui.conseil + 1 < CONSEILS.length ? 'Suivant' : 'Compris')}${bouton('conseil', icone('fermer'),{titre:'Fermer les conseils',classe:'discret'})}</p>`);
}

const messages = () => ui.messages.map(m => `<li class="${echapper(m.genre ?? '')}">${
  ui.state && m.pas !== undefined ? age(m.pas) : ''}${texteSitue(m.texte, m)}${voirRapport(m.bataille)}</li>`).join('');

const panne = () => (ui.panne === null ? '' : `<p><b>Une erreur a interrompu le jeu :</b> ${echapper(ui.panne)}</p>
<div class="actions">${lireSauvegarde()?.state ? bouton('reprendre', 'Reprendre la dernière sauvegarde') : ''}${
  ui.abimee ? bouton('accueil', 'Retour à l\'accueil') : bouton('ignorer', 'Fermer ce message')}</div>`);

function voile() {
  const R = ui.retour, prevus = R.joues + R.reste;
  return `<div><h2>${R.absent ? 'Le monde a continué sans vous…' : 'Le temps file…'}</h2>
<progress max="${Math.max(1, prevus)}" value="${R.joues}"></progress><p>${fmtPas(R.joues)} sur ${fmtPas(prevus)}</p></div>`;
}

export function rafraichir() {
  ui.sale = false;
  accorder($('messages'), messages());
  accorder($('panne'), panne());
  $('panne').hidden = ui.panne === null;
  if (!ui.state || !ui.pret) return;
  const rattrapage = Boolean(ui.retour && !ui.retour.fini);
  nettoyer();
  actualiserVise();
  avancerConseil();
  accorder($('barre'), barre());
  accorder($('quai'), quai());
  accorder($('armees'), marches());
  accorder($('zoom'), bouton('zoom',icone('plus'),{n:1.32,titre:'Zoom avant'})+bouton('zoom',icone('moins'),{n:1/1.32,titre:'Zoom arrière'}));
  accorder($('centre'), centre());
  const html = panneau();
  const volet = $('panneau');
  const cle = [ui.panneauGlobal,ui.assaut?'assaut':'',ui.choixCible?'choix':'',ui.vise?ui.vise.cible.id:'',ui.envoi?'envoi':'',ui.depot?'depot':'',ui.selection?.id,ui.onglet].join('-');
  const change=volet.dataset.cle!==cle;
  volet.dataset.cle=cle;
  volet.dataset.taille=ui.taille || 'normal';
  accorder(volet,html);
  const ton=ROYAUMES[ui.state.joueur].couleur;
  illustrer(volet,ton);

  if(change) { volet.scrollTop=0; for(const d of volet.querySelectorAll('details[open]')) d.open=false; }
  $('panneau').hidden = !html;
  accorder($('voile'), rattrapage ? voile() : '');
  $('voile').hidden = !rattrapage;
  $('jeu').inert = rattrapage; // aucun ordre, même au clavier, pendant que le temps se rattrape
  if (ui.retour?.resume && !ui.retour.montre) {
    ui.retour.montre = true;
    ouvrirRetour();
  } else if (ui.state.fin && !ui.finMontree && !$('boite').open) {
    ui.finMontree = true;
    ouvrirFin();
  }
}

/* Boîtes */

function ouvrirBoite(html) {
  $('boite').innerHTML = typographie(html);
  if (!$('boite').open) $('boite').showModal();
  const titre = $('boite').querySelector('h2');
  if (titre) { titre.tabIndex = -1; titre.focus({ preventScroll: true }); }
  $('boite').scrollTop = 0;
}

export function ouvrirRapport(cle) {
  const { batailles, joueur, pas } = ui.state;
  const resume = ui.retour?.resume ? bouton('resume', 'Revenir au résumé') : '';
  const b = batailles.find(b => cleBataille(b) === cle);
  if (!b) return ouvrirBoite(`<h2>Rapport de bataille</h2><p>Ce rapport est trop ancien : seules les ${REGLES.batailles} dernières batailles sont gardées.</p><div class="actions">${resume}${bouton('fermerBoite', 'Fermer')}</div>`);
  const vainqueur = ['barbares','village'].includes(b.vainqueur) ? 'la milice' : b.vainqueur && nomRoyaume(b.vainqueur);
  const issue = b.vainqueur === joueur ? 'Victoire' : b.camps.some(c => c.royaume === joueur) && b.vainqueur ? 'Défaite' : 'Issue';
  return ouvrirBoite(`<h2>Rapport de bataille</h2>
<p class="note">${majuscule(echapper(b.lieu))}, ${fmtAge(pas - b.fin)}, après ${fmtPas(b.fin - b.debut)} de combat</p>
<p class="issue ${issue === 'Victoire' ? 'favorable' : issue === 'Défaite' ? 'defavorable' : ''}">${issue} : ${vainqueur ? `${vainqueur} l'emporte${vainqueur.startsWith('les ') ? 'nt' : ''}` : 'aucun vainqueur'}</p>
<table><thead><tr><th>Camp</th><th>Engagés</th><th>Morts</th><th>Blessés</th></tr></thead><tbody>${b.camps.map(c =>
    `<tr><td>${pastille(c.royaume in ROYAUMES ? c.royaume : null)}${echapper(c.nom)}</td><td>${fmtNombre(c.engages)}</td><td>${fmtNombre(c.morts)}</td><td>${fmtNombre(c.blesses)}</td></tr>`).join('')}</tbody></table>
<div class="actions">${resume}${bouton('lieu', 'Voir sur la carte', { x: b.x, y: b.y })}${bouton('fermerBoite', 'Fermer', { classe: 'principal' })}</div>`);
}

// Résumé du retour : ce que le monde a fait pendant l'absence du joueur.
export function ouvrirRetour() {
  const R = ui.retour, r = R.resume;
  const victoires = R.batailles.filter(b => b.victoire).length;
  const pertes = cle => fmtNombre(R.batailles.reduce((n, b) => n + b[cle], 0));
  const enumerer = (noms, rien) => noms.map(echapper).join(', ') || rien;
  const formes = TYPES.filter(t => r.formes[t]).map(t => `${fmtNombre(r.formes[t])} (${UNITES[t].nom.toLowerCase()})`).join(', ');
  // Un rattrapage interrompu puis repris ne résume que sa dernière part : le dire plutôt que laisser croire à une absence courte.
  const partiel = r.veille > r.pas ? ` Ce résumé en couvre les dernières ${fmtPas(r.pas)}.` : '';
  const treve = r.veille <= REGLES.treveAbsencePas
    ? 'La trêve a couvert toute votre absence : aucune attaque nouvelle ne pouvait viser vos places ni vos ouvrages ; seuls les combats déjà engagés à votre départ se sont poursuivis.'
    : `La trêve a écarté toute attaque nouvelle de vos places et de vos ouvrages pendant les ${fmtPas(REGLES.treveAbsencePas)} qui ont suivi votre départ ; ensuite, seule votre cité en est restée à l'abri.`;
  ouvrirBoite(`<h2>Le monde a continué sans vous</h2>
${r.citeTombee ? '<p class="alerte"><b>Votre cité est tombée pendant votre absence.</b> Le siège engagé avant votre départ est allé à son terme : la campagne est perdue.</p>' : ''}
<p>${r.citeTombee ? 'Temps écoulé avant la chute de la cité' : 'Durée de votre absence'} <b>${fmtPas(r.veille)}</b>.${partiel} ${treve}</p>
${R.journal.filter(e=>e.type==='marine').map(e=>'<p>'+echapper(e.texte)+'</p>').join('')}
<h3>Ressources (écart depuis votre départ)</h3>
<ul class="ressources">${RESSOURCES.map(k => `<li>${majuscule(NOMS_RESSOURCES[k])} <b class="${r.ressources[k] < 0 ? 'moins' : 'plus'}">${fmtSigne(r.ressources[k])}</b></li>`).join('')}</ul>
<h3>Chantiers et formations</h3>
${lignes([
    ['Chantiers achevés', enumerer(r.chantiers, 'aucun')],
    ['Soldats formés', formes || 'aucun'],
    ['Camions fabriqués', r.camions ? fmtNombre(r.camions) : 'aucun'],
  ])}
<h3>Ouvrages et ravitaillement</h3>
${lignes([
    ['Ouvrages achevés', enumerer(r.acheves, 'aucun')],
    ['Chantiers interrompus', r.interrompus.length ? `<span class="moins">${enumerer(r.interrompus)}</span>` : 'aucun'],
    ['Ouvrages détruits', r.detruits.length ? `<span class="moins">${enumerer(r.detruits)}</span>` : 'aucun'],
    ['Armées à court de vivres', r.disette ? `<span class="moins">${r.disette}</span>` : 'aucune'],
  ])}
<h3>Places et combats</h3>
${lignes([
    ['Places prises', enumerer(r.prises, 'aucune')],
    ['Places perdues', r.perdues.length ? `<span class="moins">${enumerer(r.perdues)}</span>` : 'aucune'],
    ['Batailles', R.batailles.length ? `${R.batailles.length}, dont ${victoires} gagnée${victoires > 1 ? 's' : ''}` : 'aucune'],
    R.batailles.length > 0 && ['Vos pertes', `${pertes('morts')} morts, ${pertes('blesses')} blessés`],
  ])}
${R.batailles.length ? `<ol class="liste">${R.batailles.slice(-6).reverse().map(b => `<li>${
    texteSitue(`${b.victoire ? 'Victoire' : 'Revers'} ${b.lieu}`, b)}${voirRapport(b.cle)}</li>`).join('')}</ol>${
    R.batailles.length > 6 ? `<p class="note">Seules les six dernières sont listées.</p>` : ''}` : ''}
<h3>Blessés</h3>
${lignes([['Guéris dans vos murs', (r.auMoins ? 'au moins ' : '') + fmtNombre(r.gueris)], ['Encore en soin', fmtNombre(r.enSoin)]])}
${R.journal.length ? `<details><summary>Journal de l'absence (${fmtNombre(R.evenements)})</summary><ol class="liste">${[...R.journal].reverse().map(e =>
    `<li>${age(e.pas)} ${echapper(e.texte)}</li>`).join('')}</ol>${
    R.evenements > R.journal.length ? `<p class="note">Les événements plus anciens ne sont pas gardés.</p>` : ''}</details>` : ''}
<div class="actions">${bouton('fermerBoite', ui.state.fin ? 'Voir le bilan' : 'Reprendre', { classe: 'principal' })}</div>`);
}

export function ouvrirFin() {
  const { fin, joueur, pas } = ui.state;
  const victoire = fin.vainqueur === joueur;
  const { batailles, morts, blesses, adverses, partiel } = ui.bilan;
  const auMoins = partiel ? 'au moins ' : ''; // partie importée sans son bilan : seules les dernières batailles sont connues
  ouvrirBoite(`<h2 class="fin">${victoire ? 'Victoire' : 'Défaite'}</h2>
<p>${victoire ? 'Les cinq capitales d’Occident sont à vous.' : fin.raison === 'chute'
    ? `Votre cité est tombée${fin.vainqueur in ROYAUMES ? ` aux mains ${de(nomRoyaume(fin.vainqueur))}` : ''}.`
    : `Les cinq capitales d’Occident appartiennent à ${nomRoyaume(fin.vainqueur)}.`}</p>
${lignes([
    ['Durée de la campagne', fmtPas(pas)],
    ['Territoires tenus', `${territoiresTenus(joueur).length} sur ${Object.keys(TERRITOIRES).length}`],
    ['Batailles livrées', auMoins + fmtNombre(batailles)],
    ['Vos pertes', `${auMoins}${fmtNombre(morts)} morts, ${fmtNombre(blesses)} blessés`],
    ['Pertes infligées', auMoins + fmtNombre(adverses)],
  ])}
<div class="actions">${bouton('fermerBoite', 'Revoir la carte')}${bouton('accueil', 'Nouvelle partie', { classe: 'principal' })}</div>`);
}
