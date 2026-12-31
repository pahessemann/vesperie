// Galerie hors ligne, isolée du stockage de la campagne.
import fs from 'node:fs';
const jeu = fs.readFileSync('dist/vesperie.html','utf8')
  .replace('else afficherAccueil();','else { ui.essai = true; afficherAccueil(); }')
  .replace('return location.replace(location.pathname);','return quitter();');
if (!jeu.includes('new URLSearchParams(location.search)')) throw Error('Vérifier le démarrage des aperçus');
const page = `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Vespérie · Aperçus mobiles</title>
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100dvh;background:#14212a;color:#f6f4ec;font:14px/20px system-ui;display:flex;align-items:center;justify-content:center;gap:clamp(24px,6vw,80px);padding:16px}
aside{width:min(352px,44vw);max-height:calc(100dvh - 32px);overflow:auto}
h1{font:400 44px/1.1 Georgia,serif;margin:4px 0 16px}
small{font-size:14px;color:#bfcbcf}
nav{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px}
a{font-size:14px;padding:8px;min-height:48px;display:flex;align-items:center;gap:8px;border-radius:8px;text-decoration:none;color:#f6f4ec}
a b{min-width:16px;font-size:12px;color:#afbdc5;font-weight:400;font-variant-numeric:tabular-nums}
a:hover{background:#ffffff09}
a[aria-current]{background:#26353c;color:#f1c47b}
a[aria-current] b{color:inherit}
a:focus-visible{outline:2px solid #f1c47b;outline-offset:-2px}
p{color:#bfcbcf;font-size:13px;margin:16px 8px 0}
iframe{display:block;flex:none;width:min(390px,48vw);height:min(844px,100dvh - 40px);border:0;border-radius:20px;outline:4px solid #0b151d;background:#14212a}
@media(max-width:720px){body{display:block;padding:0}aside{width:100%}h1,small,p{display:none}nav{display:flex;gap:4px;overflow:auto;margin:0;padding:4px;scrollbar-width:none}a{flex-shrink:0;padding:8px 12px}a b{display:none}iframe{height:calc(100dvh - 56px);width:100%;border-radius:0;outline:0}}
</style></head>
<body><aside><small>Aperçus mobiles</small><h1>Vespérie</h1>
<nav aria-label="Scènes">
<a href="#accueil"><b>01</b>Royaumes</a><a href="#cite"><b>02</b>Formation</a>
<a href="#frontiere"><b>03</b>Frontière</a><a href="#attaque"><b>04</b>Assaut du col</a>
<a href="#marche"><b>05</b>Carte peinte</a><a href="#siege"><b>06</b>Siège de la capitale</a>
<a href="#cel"><b>07</b>Carte cel-shading</a><a href="#genie"><b>08</b>Ingénieurs</a>
<a href="#assaut"><b>09</b>Choisir une armée</a>
<a href="#ville"><b>10</b>Brumeval</a><a href="#production"><b>11</b>Production</a><a href="#village"><b>12</b>Village indépendant</a>
<a href="#marine"><b>13</b>Marine</a>
</nav><p>Chaque scène est jouable. Change de scène pour recommencer sans toucher à ta sauvegarde.</p>
</aside><iframe title="Jeu en format portrait" sandbox="allow-scripts allow-forms"></iframe>
<script>
const jeu = ${JSON.stringify(jeu).replaceAll('<','\\u003c')};
const liens = [...document.querySelectorAll('nav a')];
function montrer(){
  const choix = liens.find(a=>a.hash===location.hash) || liens[0];
  for(const a of liens) if(a===choix) a.setAttribute('aria-current','page'); else a.removeAttribute('aria-current');
  choix.scrollIntoView({block:'nearest',inline:'nearest'});
  const scene=choix.hash.slice(1);
  const param=scene==='accueil'?'':scene==='cel'?'dev&essai=marche&cel':'dev&essai='+scene+(scene==='marche'?'&peinte':'');
  document.querySelector('iframe').srcdoc=jeu.replace('new URLSearchParams(location.search)','new URLSearchParams("'+param+'")');
}
addEventListener('hashchange',montrer);
montrer();
</script></body></html>`;
fs.writeFileSync('dist/apercus.html',page);
