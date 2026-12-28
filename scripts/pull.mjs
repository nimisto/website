/**
 * Take the documentation and the logo from a clone of the `app` repository.
 *
 * `docs/README.md` there decides what is published and in which order: its headings become the
 * groups of the sidebar and its links become the pages. Nothing written here is committed.
 *
 * APP_DIR: the clone, `../app` by default. APP_REF: the branch or tag that links to files outside
 * the documentation point at, the one in `app-ref` by default.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { dates } from './dates.mjs';

const root = resolve(import.meta.dirname, '..');
const app = resolve(root, process.env.APP_DIR ?? '../app');
const ref = process.env.APP_REF ?? readFileSync(join(root, 'app-ref'), 'utf8').trim();
/** Before the first release the repository is not public, so nothing links to it. */
const source = /^v\d/.test(ref) ? `https://github.com/nimisto/app/blob/${ref}/` : null;
const out = join(root, 'src/content/docs/docs');
const read = (path) => readFileSync(join(app, path), 'utf8');

/** `docs/references/code/01-dns-zones-records.md` -> `references/code/dns-zones-records` */
function slugOf(path) {
    if (path === 'deploy/secondary-ns/README.md') return 'secondary-nameservers';
    return path.replace(/^docs\//, '').replace(/\.md$/, '').replace(/(^|\/)\d+-/g, '$1').toLowerCase();
}

const sidebar = [];
const pages = new Map();
for (const line of read('docs/README.md').split('\n')) {
    const group = line.match(/^## (.+)/) ?? line.match(/^\*\*(.+?)\*\*/);
    if (group) sidebar.push({ label: group[1], items: [] });
    const link = line.match(/^(?:-|\d+\.) \[(.+?)\]\((.+?\.md)\)/);
    if (!link) continue;
    const path = posix.normalize(posix.join('docs', link[2]));
    if (!existsSync(join(app, path))) throw new Error(`docs/README.md links to ${path}, which does not exist`);
    pages.set(path, slugOf(path));
    sidebar.at(-1).items.push({ label: link[1], slug: `docs/${slugOf(path)}` });
}
if (pages.size === 0) throw new Error('No pages found in docs/README.md');

/** Links between pages lead to the site, links to anything else in the repository to GitHub, or become plain text while that is not public. */
function rewriteLinks(text, from) {
    return text.replace(/\[((?:[^\[\]]|\[[^\]]*\])*)\]\(([^)\s]+)\)/g, (all, label, target) => {
        if (/^([a-z]+:|#|\/)/i.test(target)) return all;
        const [file, anchor] = target.split('#');
        const path = posix.normalize(posix.join(posix.dirname(from), file));
        const url = path === 'docs/README.md' ? '/docs/' : pages.has(path) ? `/docs/${pages.get(path)}/` : source && source + path;
        return url ? `[${label}](${url}${anchor ? `#${anchor}` : ''})` : label;
    });
}

/** The first paragraph as a description for search engines, cut at a sentence or a word. */
function describe(title, body) {
    const paragraph = body.split(/\n{2,}/).map((part) => part.trim()).find((part) => /^[A-Z*`]/.test(part) && !/^\*\*[^*]+\*\*$/.test(part)) ?? '';
    const text = paragraph.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*`_]|<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    const full = text.length < 60 ? `${title} of Nimisto, the open-source DNS panel for PowerDNS. ${text}`.trim() : text;
    if (full.length <= 158) return full;
    const cut = full.slice(0, 155), sentence = cut.lastIndexOf('. ');
    return sentence > 70 ? cut.slice(0, sentence + 1) : `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,:;–-]+$/, '').trim()} …`;
}

const site = 'https://nimisto.org';
/** What search engines and social networks read about a page. Titles and descriptions come from `src/data/docs.json`, a new page gets its own words. */
const texts = JSON.parse(readFileSync(join(root, 'src/data/docs.json'), 'utf8'));
function headOf(slug, path, title, description) {
    const url = `${site}/docs/${slug ? `${slug}/` : ''}`, image = `${site}/og/docs${slug ? `-${slug.replaceAll('/', '-')}` : ''}.png`;
    const { published, modified } = dates(app, path);
    const label = sidebar.flatMap((group) => group.items).find((item) => item.slug === `docs/${slug}`)?.label;
    const graph = [
        { '@type': 'Organization', '@id': `${site}/#project`, name: 'Nimisto', url: `${site}/`, logo: `${site}/apple-touch-icon.png` },
        { '@type': 'WebSite', '@id': `${site}/#website`, name: 'Nimisto', url: `${site}/`, inLanguage: 'en', publisher: { '@id': `${site}/#project` } },
        { '@type': 'TechArticle', '@id': `${url}#article`, headline: title, description, url, mainEntityOfPage: url, inLanguage: 'en', image,
            ...(published ? { datePublished: published, dateModified: modified } : {}),
            author: { '@type': 'Organization', name: 'Nimisto', url: `${site}/about/` }, publisher: { '@id': `${site}/#project` }, isPartOf: { '@id': `${site}/#website` },
            about: { '@type': 'SoftwareApplication', '@id': `${site}/#software`, name: 'Nimisto', url: `${site}/` } },
        { '@type': 'BreadcrumbList', itemListElement: [['Nimisto', '/'], ['Documentation', '/docs/'], ...(slug ? [[label ?? title, `/docs/${slug}/`]] : [])].map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item: site + item })) },
    ];
    const meta = (key, name, content) => ({ tag: 'meta', attrs: { [key]: name, content } });
    return [
        { tag: 'title', content: `${title} – Nimisto`.replace(/^(Nimisto .*) – Nimisto$/, '$1') }, meta('property', 'og:title', title),
        meta('property', 'og:image', image), meta('property', 'og:image:width', '1200'), meta('property', 'og:image:height', '630'), meta('property', 'og:image:alt', title),
        { tag: 'script', attrs: { type: 'application/ld+json' }, content: JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replaceAll('<', '\\u003c') },
    ];
}

/** A diagram has one picture for light and one for dark. GitHub asks the system which to show, the site its own switch. */
function drawings(text, from) {
    return text.replace(/<picture>\s*<source[^>]*srcset="([^"]+)"[^>]*>\s*<img src="([^"]+)" alt="([^"]+)">\s*<\/picture>/g, (_, dark, light, alt) => {
        const image = (file, hidden) => {
            const path = posix.normalize(posix.join(posix.dirname(from), file)), [, width, height] = read(path).match(/<svg[^>]*? viewBox="0 0 (\d+) (\d+)"/);
            mkdirSync(join(root, 'public/diagrams'), { recursive: true });
            copyFileSync(join(app, path), join(root, 'public/diagrams', posix.basename(path)));
            return `<img class="${hidden}" src="/diagrams/${posix.basename(path)}" alt="${alt}" width="${width}" height="${height}" loading="lazy">`;
        };
        return `<figure class="diagram">${image(light, 'dark:sl-hidden')}${image(dark, 'light:sl-hidden')}</figure>`;
    });
}

rmSync(out, { recursive: true, force: true });
function write(slug, path, text) {
    const title = text.match(/^# (.+)$/m);
    if (!title) throw new Error(`${path} has no title`);
    const file = join(out, `${slug}.md`);
    mkdirSync(dirname(file), { recursive: true });
    // An example address in a table is not a link
    const body = drawings(rewriteLinks(text.replace(title[0], ''), path).replace(/^\|.*$/gm, (row) => row.replace(/"(https?:\/\/\d[^"\s]*)"/g, '`$1`')), path);
    const key = slug === 'index' ? '' : slug, [name, about] = texts[key] ?? [title[1], describe(title[1], body)];
    writeFileSync(file, `---\ntitle: ${JSON.stringify(title[1])}\ndescription: ${JSON.stringify(about)}\nhead: ${JSON.stringify(headOf(key, path, name, about))}\neditUrl: ${JSON.stringify(source ? source + path : false)}\n---\n${body}`);
}
for (const slug of Object.keys(texts)) if (slug && ![...pages.values()].includes(slug)) throw new Error(`src/data/docs.json describes ${slug}, which does not exist`);
for (const [path, slug] of pages) write(slug, path, read(path));
write('index', 'docs/README.md', read('docs/README.md'));

mkdirSync(join(root, 'src/generated'), { recursive: true });
mkdirSync(join(root, 'public/fonts'), { recursive: true });
// Which file a page comes from, for the dates in the sitemap
writeFileSync(join(root, 'src/generated/sources.json'), JSON.stringify(Object.fromEntries([...pages].map(([path, slug]) => [`/docs/${slug}/`, path])), null, 2));
writeFileSync(join(root, 'src/generated/sidebar.json'), JSON.stringify(sidebar, null, 2));
for (const [from, to] of [
    ['public/assets/images/logo.svg', 'src/generated/logo.svg'],
    ['public/assets/images/logo-white.svg', 'src/generated/logo-white.svg'],
    ['public/assets/images/logo.svg', 'public/logo.svg'],
    ['public/assets/images/logo-white.svg', 'public/logo-white.svg'],
    ['public/assets/fonts/inter/inter-latin.woff2', 'public/fonts/inter-latin.woff2'],
    ['public/assets/fonts/inter/LICENSE.txt', 'public/fonts/LICENSE.txt'],
    ['public/favicon.svg', 'public/favicon.svg'],
    ['public/favicon.ico', 'public/favicon.ico'],
    ['public/apple-touch-icon.png', 'public/apple-touch-icon.png'],
]) copyFileSync(join(app, from), join(root, to));

console.log(`Took ${pages.size} pages from ${app}`);
