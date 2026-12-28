/**
 * What is made from the finished pages, so that it can never say anything else than they do:
 * the preview images in dist/og, dist/llms.txt (a list of the pages) and dist/llms-full.txt (their text).
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import opentype from 'opentype.js';
import sharp from 'sharp';

const root = join(import.meta.dirname, '..');
const dist = join(root, 'dist');
const site = 'https://nimisto.org';
const read = (file) => readFileSync(join(root, file), 'utf8');
const decode = (text) => text.replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(code)).replace(/&#x([\da-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&nbsp;', ' ').replaceAll('&amp;', '&');
const pick = (html, pattern) => decode(html.match(pattern)?.[1] ?? '').replace(/<[^>]+>/g, '').trim();

const pages = readdirSync(dist, { recursive: true }).filter((file) => file.endsWith('index.html')).map((file) => {
    const html = readFileSync(join(dist, file), 'utf8');
    return { path: '/' + file.replace(/index\.html$/, ''), html, h1: pick(html, /<h1[^>]*>([\s\S]*?)<\/h1>/), description: pick(html, /<meta name="description" content="([^"]*)"/) };
});
const own = pages.filter((page) => !page.path.startsWith('/docs/'));

// Preview images. Everything stands on one grid of 70 pixels: the symbol of the logo is one of its cells, headline and
// picture begin on its lines. The texts are drawn as outlines, so no font has to be installed.
const load = (family, weight) => {
    const file = readFileSync(join(dirname(createRequire(import.meta.url).resolve(`@fontsource/${family}/package.json`)), `files/${family}-latin-${weight}-normal.woff`));
    return opentype.parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
};
const bold = load('inter', 700), regular = load('inter', 400), mono = load('jetbrains-mono', 400);
function wrap(font, text, size, width) {
    const lines = [''];
    for (const word of text.split(' ')) {
        const next = `${lines.at(-1)} ${word}`.trim();
        if (font.getAdvanceWidth(next, size) > width && lines.at(-1)) lines.push(word); else lines[lines.length - 1] = next;
    }
    return lines;
}
const CELL = 70, GAP = 2, LEFT = 80, TILE = CELL - GAP;
/** The grid of the symbol, but darker, so that the symbol stands out. A line runs in the middle of every gap. */
const lines = [...Array.from({ length: 18 }, (_, i) => `M${LEFT - 1 + (i - 1) * CELL} 0V630`), ...Array.from({ length: 9 }, (_, i) => `M0 ${(i + 1) * CELL - 1}H1200`)].join('');
const back = '<linearGradient id="n" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#0846ab"/><stop offset="1" stop-color="#003084"/></linearGradient>'
    + `<rect width="1200" height="630" fill="url(#n)"/><path d="${lines}" stroke="#fff" stroke-opacity=".1" stroke-width="1.5"/>`;
// Square corners here: the symbol fills its cell up to the lines
const mark = await sharp(Buffer.from(read('src/generated/logo-white.svg').replace(' clip-path="url(#r)"', '')), { density: 400 }).resize({ height: TILE }).toBuffer();
const outline = (font, text, x, y, size, fill) => font.getPath(text, x, y, size).toSVG(1).replace('<path', `<path fill="${fill}"`);
const PANEL = { left: LEFT + 9 * CELL, top: 2 * CELL, width: 1200 - LEFT - 9 * CELL, height: 630 - 2 * CELL };
/** What stands on the right, by address: a picture of the panel or, as [page, number], a code example of that page. */
const right = {
    '/': 'zones-detail', '/features/': 'zone-detail',
    '/compare/': 'zones-detail', '/compare/poweradmin/': 'group-detail', '/compare/powerdns-admin/': 'zone-detail', '/compare/powerdns-authadmin/': 'group-detail', '/compare/hosted-dns/': 'zones-detail',
    '/use-cases/hosting-providers/': 'group-detail', '/use-cases/agencies/': 'zones-detail', '/use-cases/infrastructure-teams/': ['/integrations/command-line/', /apiVersion|zones:/],
    '/integrations/': 'record', '/integrations/ispmanager/': 'zones-detail', '/integrations/terraform/': ['/integrations/terraform/', /resource "nimisto_zone"/],
    '/integrations/octodns/': ['/integrations/octodns/', /type: MX|type: A\b/], '/integrations/command-line/': ['/integrations/command-line/', /nimisto dnssec enable/], '/integrations/acme-dns-01/': ['/integrations/acme-dns-01/', /certbot certonly/],
};
for (const path of Object.keys(right)) if (!pages.some((page) => page.path === path)) throw new Error(`Preview images: there is no page ${path}`);
function example([path, pattern]) {
    const blocks = [...pages.find((page) => page.path === path).html.matchAll(/<pre[^>]*>([\s\S]*?)<\/pre>/g)].map((match) => decode(match[1].replace(/<[^>]+>/g, '')));
    const code = blocks.find((block) => pattern.test(block));
    if (!code) throw new Error(`Preview images: no example matches ${pattern} on ${path}`);
    const text = code.trim().split('\n').slice(0, 13), height = Math.min(PANEL.height, Math.ceil((92 + text.length * 33) / CELL) * CELL - GAP);
    const rows = text.map((line, i) => line.trim() && outline(mono, line, 36, 92 + i * 33, 21, /^\s*#/.test(line) ? '#7f93b8' : '#e6eeff')).join('');
    return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${PANEL.width}" height="${PANEL.height}"><path d="M0 0H${PANEL.width}V${height}H${height < PANEL.height ? `16A16 16 0 0 1 0 ${height - 16}` : 0}z" fill="#0b1730"/>${['#ff5f57', '#febc2e', '#28c840'].map((fill, i) => `<circle cx="${42 + i * 24}" cy="34" r="7" fill="${fill}"/>`).join('')}${rows}</svg>`);
}
async function image(name, label, title, path) {
    const shot = right[path], width = shot ? PANEL.left - LEFT - 40 : 15 * CELL, room = 4 * CELL + 10;
    // The headline is as large as its place allows
    let size = shot ? 78 : 104, lines;
    do { size -= 2; lines = wrap(bold, title, size, width); } while (lines.length > 4 || lines.length * size * 1.08 > room || Math.max(...lines.map((line) => bold.getAdvanceWidth(line, size))) > width);
    const base = 7 * CELL + CELL * 0.74;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">${back}`
        + lines.map((line, i) => outline(bold, line, LEFT - size * 0.05, 3 * CELL - 18 + size * 0.73 + i * size * 1.08, size, '#fff')).join('')
        + outline(regular, label, LEFT, base, 32, '#dbe8ff') + '</svg>';
    const layers = [{ input: mark, left: LEFT, top: CELL }];
    if (shot) {
        // Larger than its place, so that it runs out of the picture to the right and below
        const picture = Array.isArray(shot) ? example(shot) : await sharp(join(root, `src/assets/screens/${shot}.webp`)).resize({ width: 880 }).extract({ left: 0, top: 0, width: PANEL.width, height: PANEL.height }).toBuffer();
        const mask = Buffer.from(`<svg width="${PANEL.width}" height="${PANEL.height}"><path d="M16 0H${PANEL.width}V${PANEL.height}H0V16A16 16 0 0 1 16 0z" fill="#fff"/></svg>`);
        const shade = Buffer.from(`<svg width="550" height="550"><defs><filter id="b"><feGaussianBlur stdDeviation="18"/></filter></defs><rect x="50" y="56" width="620" height="${Array.isArray(shot) ? 0 : 620}" rx="20" fill="#001f52" opacity=".55" filter="url(#b)"/></svg>`);
        layers.push({ input: shade, left: PANEL.left - 60, top: PANEL.top - 60 }, { input: await sharp(picture).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer(), left: PANEL.left, top: PANEL.top });
    }
    await sharp(Buffer.from(svg)).composite(layers).png({ compressionLevel: 9 }).toFile(join(dist, 'og', `${name}.png`));
}
const sidebar = JSON.parse(read('src/generated/sidebar.json'));
const kind = (path) => path.startsWith('/docs/') ? 'Documentation'
    : { compare: 'Comparison', 'use-cases': 'Use case', guides: 'Guide', integrations: 'Integration' }[path.split('/')[1]] ?? 'Open-source DNS panel for PowerDNS';
mkdirSync(join(dist, 'og'), { recursive: true });
// A few at a time: every picture takes some memory
const queue = pages.map((page) => {
    const docs = page.path.startsWith('/docs/'), title = docs ? pick(page.html, /<meta property="og:title" content="([^"]*)"/) : page.h1;
    return [page.path === '/' ? 'home' : page.path.slice(1, -1).replaceAll('/', '-'), kind(page.path), title.replaceAll(' –', '\u00a0–'), page.path];
});
const count = queue.length;
await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) await image(...queue.shift()); }));

const released = /^v\d/.test(read('app-ref'));
// Text for language models, see https://llmstxt.org
const summary = JSON.parse(own.find((page) => page.path === '/').html.match(/application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'][0].description;
const link = (label, path) => { const page = pages.find((item) => item.path === path); return `- [${label}](${site}${path})${page?.description ? `: ${page.description}` : ''}`; };
const order = ['/', '/features/', '/integrations/', '/integrations/', '/compare/', '/use-cases/', '/guides/', '/faq/', '/about/'];
const rank = (path) => { const found = order.findLastIndex((start) => path.startsWith(start)); return found < 0 ? 99 : found; };
own.sort((a, b) => rank(a.path) - rank(b.path) || a.path.localeCompare(b.path));
const group = (title, items) => `## ${title}\n\n${items.join('\n')}\n`;
writeFileSync(join(dist, 'llms.txt'), [
    `# Nimisto\n\n> ${summary}\n`,
    'Nimisto is non-commercial: no paid edition, no hosted service, no paid support. Licence: Apache 2.0.' + (released ? ' Source: https://github.com/nimisto/app\n' : ' Not released yet.\n'),
    group('Product', own.map((page) => link(page.h1, page.path))),
    ...sidebar.filter((item) => item.items.length).map((item) => group(`Documentation: ${item.label}`, item.items.map((entry) => link(entry.label, `/${entry.slug}/`)))),
    group('Optional', [`- [All product pages as text](${site}/llms-full.txt)`, ...(released ? ['- [Source code](https://github.com/nimisto/app)'] : [])]),
].join('\n'));

function markdown(html) {
    const main = html.match(/<main[^>]*>([\s\S]*)<\/main>/)[1].replace(/<nav[\s\S]*?<\/nav>|<svg[\s\S]*?<\/svg>|<figure[\s\S]*?<\/figure>|<section class="start"[\s\S]*?<\/section>/g, '');
    const code = [];
    const text = main.replace(/<pre[^>]*>([\s\S]*?)<\/pre>/g, (_, body) => `\n\n§${code.push('```\n' + decode(body.replace(/<[^>]+>/g, '')) + '\n```') - 1}§\n\n`)
        .replace(/\s+/g, ' ')
        .replace(/<tr[^>]*>([\s\S]*?)<\/tr>/g, (_, row) => `\n| ${[...row.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((cell) => cell[1].trim()).join(' | ')} |`)
        .replace(/<\/thead>/g, (_, at, all) => `\n|${'---|'.repeat((all.slice(all.lastIndexOf('<thead', at), at).split('\n').at(-1).match(/\|/g) ?? []).length - 1)}`)
        .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g, (_, href, label) => `[${label.trim()}](${href.startsWith('/') ? site : ''}${href})`)
        .replace(/<h([1-3])[^>]*>([\s\S]*?)<\/h\1>/g, (_, level, title) => `\n\n${'#'.repeat(Number(level) + 1)} ${title.replace(/<[^>]+>/g, '').trim()}\n\n`)
        .replace(/<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/g, '\n- $1: $2').replace(/<li[^>]*>/g, '\n- ').replace(/<\/?(?:p|div|ul|ol|section|header|details|summary)[^>]*>/g, '\n\n').replace(/<\/?code>/g, '`').replace(/<[^>]+>/g, '');
    return decode(text).split('\n').map((line) => line.trim()).join('\n').replace(/\n{3,}/g, '\n\n').replace(/§(\d+)§/g, (_, i) => code[i]).trim();
}
writeFileSync(join(dist, 'llms-full.txt'), `# Nimisto\n\n> ${summary}\n\n${own.map((page) => `<!-- ${site}${page.path} -->\n\n${markdown(page.html)}`).join('\n\n')}\n`);
console.log(`Wrote ${count} preview images, llms.txt and llms-full.txt`);
