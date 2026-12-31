import fs from 'node:fs';
const contenu=fs.readFileSync('outils/revue.html','utf8');
const sources=['blindes','soldats'].map(n=>fs.readFileSync('src/ui/'+n+'.js','utf8').replace(/^export /gm,'')).join('\n');
fs.writeFileSync('dist/revue.html',contenu.replace('/*UNITS*/',()=>sources));
