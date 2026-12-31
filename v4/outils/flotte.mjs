import fs from 'node:fs';
const contenu=fs.readFileSync('outils/flotte.html','utf8');
const sources=['soldats','navires'].map(n=>fs.readFileSync('src/ui/'+n+'.js','utf8').replace(/^(?:export |import .*;$)/gm,'')).join('\n');
fs.writeFileSync('dist/flotte.html',contenu.replace('/*NAVIRES*/',()=>sources));
