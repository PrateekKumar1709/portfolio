// Builds site/ : bundles src/main.js (three.js included) into one classic script and
// inlines the fonts, so the page works from a web server or opened straight from disk.
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const out = 'site';
// plain read/write copy: works on synced folders where the copyfile syscall is refused
const copy = (a, b) => fs.writeFileSync(b, fs.readFileSync(a));
fs.mkdirSync(out, { recursive: true });

await build({
  entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife',
  target: 'es2020', outfile: path.join(out, 'app.js'), legalComments: 'none',
});

copy('src/index.html', path.join(out, 'index.html'));

let css = fs.readFileSync('src/style.css', 'utf8');
css = css.replace(/url\("fonts\/([^"]+)"\)/g, (m, f) => {
  const dir = f.startsWith('geist-mono') ? '@fontsource-variable/geist-mono/files' : '@fontsource-variable/geist/files';
  return `url(data:font/woff2;base64,${fs.readFileSync(path.join('node_modules', dir, f)).toString('base64')})`;
});
fs.writeFileSync(path.join(out, 'style.css'), css);

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const a = path.join(src, e.name), b = path.join(dst, e.name);
    if (e.isDirectory()) copyDir(a, b); else copy(a, b);
  }
}
copyDir('public', out);

console.log('Built', out);
