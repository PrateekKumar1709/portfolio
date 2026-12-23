// Builds site/ : bundles src/main.js (three.js included) into one classic script and
// inlines the fonts, so the page works from a web server or opened straight from disk.
import { build } from 'esbuild';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

const out = process.env.OUT || 'site';
// plain read/write copy: works on synced folders where the copyfile syscall is refused
const copy = (a, b) => fs.writeFileSync(b, fs.readFileSync(a));
fs.mkdirSync(out, { recursive: true });

await build({
  entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife',
  target: 'es2020', define: { LAB: String(!!process.env.LAB) }, outfile: path.join(out, 'app.js'), legalComments: 'none',
});

/* writing, papers and talks come from content/writing.json: add an entry there and rebuild */
const esc = (s = '') => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const go = '<svg class="x" aria-hidden="true"><use href="#ext"/></svg>', kindOf = (e) => esc(e.type.toLowerCase());
const entries = JSON.parse(fs.readFileSync('content/writing.json', 'utf8'));
const icon = (e) => `<svg class="i" aria-hidden="true"><use href="#i-${kindOf(e)}"/></svg>`;
const meta = (e) => [e.type, e.venue, e.date].filter(Boolean).map((t, i) => `<span>${i ? '' : icon(e)}${esc(t)}</span>`).join('');
const cards = entries.filter((e) => e.art).map((e) => `<a class="card post" data-kind="${kindOf(e)}" href="${esc(e.url)}"><canvas data-art="${esc(e.art)}" aria-hidden="true"></canvas><div class="post-text"><p class="meta">${meta(e)}</p><h3>${esc(e.title).replace(/\w+-\w+-\w+/g, '<span class="nb">$&</span>')}</h3><p>${esc(e.summary)}</p><p class="by">${esc(e.role)} ${go}</p></div></a>`);
const list = entries.filter((e) => !e.art).map((e) => { const t = e.url ? 'a' : 'div'; return `<li data-kind="${kindOf(e)}"><${t}${e.url ? ` href="${esc(e.url)}"` : ''} class="entry"><span class="kind">${icon(e)}${esc(e.type)}</span><span class="what"><b>${esc(e.title)}${e.url ? ` ${go}` : ''}</b>${e.summary ? `<span>${esc(e.summary)}</span>` : ''}</span><span class="where">${esc(e.venue)}<i class="sep">, </i><br>${esc(e.role)}, ${esc(e.date.toLowerCase().startsWith('in') || e.date === 'Earlier' ? e.date.toLowerCase() : e.date)}</span></${t}></li>`; });
const plural = { Article: 'Articles', Paper: 'Papers', Talk: 'Talks', Tutorial: 'Tutorials' }, kinds = [...new Set(entries.map((e) => e.type))];
const tabs = ['All', ...kinds].map((k, i) => `<button type="button" data-filter="${i ? k.toLowerCase() : 'all'}" aria-pressed="${!i}">${esc(plural[k] || k)}</button>`).join('');
const html = fs.readFileSync('src/index.html', 'utf8').replace('<!-- writing:tabs -->', tabs).replace('<!-- writing:cards -->', cards.join('\n')).replace('<!-- writing:list -->', list.join('\n'));


let css = fs.readFileSync('src/style.css', 'utf8');
css = css.replace(/url\("fonts\/([^"]+)"\)/g, (m, f) => {
  const own = path.join('src/fonts', f); if (fs.existsSync(own)) return `url(data:font/woff2;base64,${fs.readFileSync(own).toString('base64')})`;
  const dir = f.startsWith('geist-mono') ? '@fontsource-variable/geist-mono/files' : '@fontsource-variable/geist/files';
  return `url(data:font/woff2;base64,${fs.readFileSync(path.join('node_modules', dir, f)).toString('base64')})`;
});
fs.writeFileSync(path.join(out, 'style.css'), css);

// tag the script and styles with their content, so a returning visitor never mixes a new page with old files
const stamp = (f) => `${f}?v=${createHash('sha256').update(fs.readFileSync(path.join(out, f))).digest('hex').slice(0, 10)}`;
fs.writeFileSync(path.join(out, 'index.html'), html.replace('"style.css"', `"${stamp('style.css')}"`).replace('"app.js"', `"${stamp('app.js')}"`));

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const a = path.join(src, e.name), b = path.join(dst, e.name);
    if (e.isDirectory()) copyDir(a, b); else copy(a, b);
  }
}
copyDir('public', out);

console.log('Built', out);
