// Depuis v4, générer le README hors ligne ou fournir l’URL complète du site Pages.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const base = process.argv[2] ? new URL(process.argv[2]) : null;
if (base) {
  assert(base.protocol === 'https:' && !base.username && !base.password && !base.search && !base.hash,
    'Fournir la racine HTTPS de la galerie sans identifiants, paramètres ni fragment');
  if (!base.pathname.endsWith('/')) base.pathname += '/';
}
const racine = fileURLToPath(new URL('../../', import.meta.url));
const campagne = fs.readFileSync(racine+'v4/dist/vesperie.html','utf8');
const galerie = fs.readFileSync(racine+'v4/dist/apercus.html','utf8');
const scenes = [...galerie.matchAll(/<a href="#([a-z]+)"><b>(\d+)<\/b>([^<]+)<\/a>/g)]
  .map(([,id,num,nom])=>({id,num,nom}));
const choix = {
  accueil: ['Cinq royaumes, une couronne', 'Choisis ton blason et repère ta capitale. Les quatre autres royaumes sont commandés par l’IA.'],
  cite: ['Lever une armée', 'Forme tes premières troupes à Brumeval. Les paliers de la capitale augmentent la taille des levées.'],
  frontiere: ['Tenir la frontière', 'Inspecte la section fortifiée bâtie par tes ingénieurs. Quel passage laisserais-tu ouvert pour lancer une contre-attaque ?'],
  attaque: ['Prendre le col de Frênechamp', 'Vérifie la force de la colonne et ses provisions avant de confirmer l’assaut.'],
  marche: ['En route pour le col', 'Suis les blindés et les fantassins sur la carte peinte. Dans la colonne, le plus lent donne l’allure.'],
  siege: ['Brumeval est encerclée', 'La capitale subit le siège de 18 000 soldats. Examine la garnison et les fortifications avant de réagir.'],
  cel: ['Le même trajet en cel-shading', 'Retrouve la colonne de Frênechamp. Compare les reliefs et les chemins avec la carte peinte de la scène 05.'],
  genie: ['Aménager Argenteclos', 'Deux cents ingénieurs attendent tes ordres. Examine les chantiers disponibles et ce que chacun coûtera au royaume.'],
  assaut: ['Qui prendra Argenteclos ?', 'Envoie une armée déjà sur le terrain ou réunis une nouvelle colonne dans une ville de départ.'],
  ville: ['Aux portes de Brumeval', 'La capitale compte 4 200 soldats. Parmi eux, 840 travaillent et 3 360 peuvent encore se battre.'],
  production: ['Du blé ou des renforts ?', 'Déplace le curseur pour comparer le rendement par minute et les troupes disponibles. La moitié des soldats affectés reste mobilisable.'],
  village: ['Aubépine · Taxer ou piller ?', 'Prélève 350 ressources sans combat ou affronte 650 gardes pour en rapporter jusqu’à 1 500. Chaque soldat valide ne peut en porter qu’une.'],
  marine: ['Cap sur le Levant', 'Choisis un comptoir et compare les prix du blé. L’escorte du croiseur coûte 20 pièces d’or. La cargaison vaut-elle le risque ?']
};
assert.deepEqual(scenes.map(s=>s.id),Object.keys(choix),'Vérifier la liste des scènes et leurs illustrations');
const fichier = id => id === 'village' ? 'README.md' : 'galerie/'+id+'.md';
const site = 'docs/index.html';
const essais = 'docs/apercus.html';
const visuel = id => 'galerie/'+id+'.svg';
for(const id of ['vesperie', ...Object.keys(choix)]) assert.ok(fs.statSync(racine+visuel(id)).size>0);
const lien = (href,texte) => '<a href="'+href+'">'+texte+'</a>';

function page(active) {
  const {id,nom,num}=active, [titre,texte]=choix[id];
  const rel = chemin => id==='village' ? chemin : chemin.startsWith('galerie/') ? chemin.slice(8) : '../'+chemin;
  const url = base && new URL('apercus.html#'+id,base).href;
  const image = '<img align="right" width="41%" src="'+rel(visuel(id))+'" alt="Illustration de la scène '+num+' · '+nom+'">';
  const jouer = url ? lien(url,'▶ Jouer à cette scène') : lien(rel(visuel(id)),'Agrandir l’illustration');
  const cellule = s => '<td width="219">'+(id===s.id ? '<strong>▸ '+s.num+' '+s.nom+'</strong>' : lien(rel(fichier(s.id)),s.num+' '+s.nom))+'</td>';
  const menu=[];
  for(let i=0;i<scenes.length;i+=2){
    const droite = scenes[i+1] ? cellule(scenes[i+1]) : '<td>'+lien(rel(fichier(scenes[(scenes.indexOf(active)+1)%scenes.length].id)),'Suivant →')+'</td>';
    menu.push('<tr>'+cellule(scenes[i])+droite+'</tr>');
  }
  return [
    '<p align="center">'+lien(base?.href||rel('README.md'),'<img src="'+rel(visuel('vesperie'))+'" width="100%" alt="Vespérie · La guerre des cinq royaumes">')+'</p>',
    '<p align="center">Jeu de conquête en temps réel · Solo contre quatre IA · 59 territoires · Sans achats</p>',
    base ? '<p align="center"><strong>'+lien(base.href,'▶ Jouer à Vespérie')+'</strong> · Sauvegarde dans ce navigateur</p>' : '',
    '<p>'+lien(url||rel(visuel(id)),image)+'<strong>'+titre+'</strong></p>',
    '<p>'+texte+'</p>',
    '<p><strong>'+jouer+'</strong></p>',
    '<table>',
    '<tr><td colspan="2"><strong>Aperçus mobiles</strong> · Choisis une scène</td></tr>',
    ...menu,
    '</table>',
    '<br clear="all">',
    '',
    '<details'+(url?'':' open')+'>',
    '<summary><strong>Jouer hors ligne</strong></summary>',
    '',
    'Télécharge [la campagne]('+rel(site)+') ou [les treize scènes d’essai]('+rel(essais)+') avec le bouton **Download raw file** de GitHub, puis ouvre le fichier dans ton navigateur. Les essais laissent ta sauvegarde intacte.',
    '',
    '</details>',
    ''
  ].join('\n');
}
fs.mkdirSync(racine+'docs',{recursive:true});
fs.writeFileSync(racine+site,campagne);
fs.writeFileSync(racine+essais,galerie);
for(const s of scenes)fs.writeFileSync(racine+fichier(s.id),page(s));
console.log(scenes.length+' scènes · '+(base?.href??'hors ligne'));
