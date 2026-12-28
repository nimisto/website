/** Fail when a page lacks what search engines and assistants read: title, description, heading, canonical address, preview image, valid structured data. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const dist = join(import.meta.dirname, '../dist');
const errors = [], seen = { title: new Map(), description: new Map() };
const sitemap = readFileSync(join(dist, 'sitemap-0.xml'), 'utf8');
let count = 0;
const images = new Map(), linked = new Map();
for (const file of readdirSync(dist, { recursive: true }).filter((name) => name.endsWith('index.html'))) {
    const html = readFileSync(join(dist, file), 'utf8'), path = '/' + file.replace(/index\.html$/, '');
    const fail = (text) => errors.push(`${path}: ${text}`);
    const all = (pattern) => [...html.matchAll(pattern)].map((match) => match[1]);
    const length = (text) => text.replace(/&#?\w+;/g, '.').length;
    const title = all(/<title>([^<]*)<\/title>/g), description = all(/<meta name="description" content="([^"]*)"/g);
    count++;
    if (title.length !== 1) fail(`${title.length} titles`);
    if (description.length !== 1) fail(`${description.length} descriptions`);
    if (length(title[0] ?? '') < 25 || length(title[0] ?? '') > 65) fail(`title of ${length(title[0] ?? '')} characters`);
    if (length(description[0] ?? '') < 110 || length(description[0] ?? '') > 160) fail(`description of ${length(description[0] ?? '')} characters`);
    for (const [kind, [value]] of [['title', title], ['description', description]]) {
        if (seen[kind].has(value)) fail(`same ${kind} as ${seen[kind].get(value)}`);
        seen[kind].set(value, path);
    }
    if (all(/<h1[\s>]()/g).length !== 1) fail('needs exactly one h1');
    if (all(/<link rel="canonical" href="([^"]*)"/g)[0] !== `https://nimisto.org${path}`) fail('wrong canonical address');
    if (!sitemap.includes(`<loc>https://nimisto.org${path}</loc>`)) fail('not in the sitemap');
    const image = all(/<meta property="og:image" content="https:\/\/nimisto\.org([^"]*)"/g)[0];
    if (!image || !existsSync(join(dist, image))) fail(`preview image ${image ?? 'missing'}`);
    else if (images.has(image)) fail(`same preview image as ${images.get(image)}`);
    else { images.set(image, path); const { width, height } = await sharp(join(dist, image)).metadata(); if (width !== 1200 || height !== 630) fail(`preview image of ${width} x ${height}`); }
    for (const property of ['og:type', 'og:title', 'og:description', 'og:url', 'og:site_name', 'og:image', 'og:image:alt', 'og:image:width', 'og:image:height']) {
        const found = all(new RegExp(`<meta property="${property}" content="([^"]*)"`, 'g')).length;
        if (found !== 1) fail(`${found} times ${property}`);
    }
    if (!html.includes('name="twitter:card" content="summary_large_image"')) fail('no large preview card');
    if (/<meta name="robots" content="[^"]*noindex/.test(html)) fail('hidden from search engines');
    for (const target of new Set(all(/<a [^>]*href="(\/[^"#]*)/g))) if (target !== path) linked.set(target, (linked.get(target) ?? 0) + 1);
    const nodes = [];
    if (all(/<img(?![^>]*\salt[\s=>])([^>]*)>/g).length) fail('image without alt');
    for (const data of all(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
        try { const graph = JSON.parse(data)['@graph']; nodes.push(...graph); if (!graph.every((item) => item['@type'])) fail('structured data without a type'); } catch (error) { fail(`structured data: ${error.message}`); }
    }
    // References inside the structured data must lead to something on the same page
    const ids = new Set(), wanted = new Set();
    const walk = (value) => { if (Array.isArray(value)) value.forEach(walk); else if (value && typeof value === 'object') { if (value['@id']) (Object.keys(value).length === 1 ? wanted : ids).add(value['@id']); Object.values(value).forEach(walk); } };
    walk(nodes);
    for (const id of wanted) if (!ids.has(id)) fail(`structured data refers to ${id}, which is not there`);
    for (const type of ['Organization', 'WebSite', ...(path === '/' ? ['SoftwareApplication'] : ['BreadcrumbList'])]) if (!nodes.some((node) => node['@type'] === type)) fail(`no ${type} in the structured data`);
    if (nodes.filter((node) => /Article$/.test(node['@type'])).some((node) => !node.headline || !node.image || !node.author?.url)) fail('incomplete article in the structured data');
}
for (const path of seen.title.values()) if (path !== '/' && !linked.get(path)) errors.push(`${path}: no other page links here`);
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`Titles, descriptions and structured data of ${count} pages are fine`);
