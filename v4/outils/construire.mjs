// Assemble src/ en un seul fichier dist/vesperie.html, jouable par double-clic.
// Chaque module devient une fonction immédiate qui rend ses exports ; les imports deviennent des déstructurations.
// shortcut: ne gère que « import { a, b } from './x.js' » et « export function|const|let|class » ; passer à un vrai bundler si le code sort de cette convention.
import fs from 'node:fs';
import path from 'node:path';

const modules = new Map(); // chemin absolu → 'encours' | 'fait'
const sortie = [];
const nomModule = f => 'm_' + path.relative('src', f).replace(/[^a-zA-Z0-9]/g, '_');

function charger(f) {
  if (modules.get(f) === 'fait') return;
  if (modules.get(f) === 'encours') throw new Error('import circulaire vers ' + f);
  modules.set(f, 'encours');
  const deps = [];
  let code = fs.readFileSync(f, 'utf8');
  code = code.replace(/^import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]\s*;?[ \t]*$/gm, (_, noms, rel) => {
    if (/\bas\b/.test(noms)) throw new Error('import renommé non géré dans ' + f);
    const dep = path.resolve(path.dirname(f), rel);
    deps.push(dep);
    return 'const {' + noms + '} = ' + nomModule(dep) + ';';
  });
  const exportes = [];
  code = code.replace(/^export\s+(async\s+function|function\*?|const|let|class)\s+([A-Za-z_$][\w$]*)/gm, (_, genre, nom) => {
    exportes.push(nom);
    return genre + ' ' + nom;
  });
  if (/^\s*(import|export)\b/m.test(code)) throw new Error('import ou export hors convention dans ' + f);
  deps.forEach(charger);
  sortie.push('const ' + nomModule(f) + ' = (() => {\n' + code + '\nreturn { ' + exportes.join(', ') + ' };\n})();');
  modules.set(f, 'fait');
}

charger(path.resolve('src/ui/main.js'));
const script = sortie.join('\n\n');
const style = fs.readdirSync('src/ui').filter(f => f.endsWith('.css')).sort().map(f => fs.readFileSync('src/ui/' + f, 'utf8')).join('\n');
const gabarit = fs.readFileSync('src/ui/index.html', 'utf8');
for (const marque of ['/*STYLE*/', '/*SCRIPT*/']) {
  if (gabarit.split(marque).length !== 2) throw new Error('marque ' + marque + ' attendue une fois dans src/ui/index.html');
}
if (script.includes('</script')) throw new Error('le code contient </script');
const html = gabarit.replace('/*STYLE*/', () => style).replace('/*SCRIPT*/', () => script);
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/vesperie.html', html);
fs.writeFileSync('dist/vesperie.mjs', script); // même code, pour « node --check »
console.log('dist/vesperie.html : ' + html.length + ' caractères, ' + modules.size + ' modules');
