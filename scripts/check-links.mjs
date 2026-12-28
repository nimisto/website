/**
 * Fail when a page of the built site links to a page, file or heading of the site that does not exist,
 * or to our repositories before the first release makes them public.
 * With --external (`npm run check:external`) also request every address outside the site.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dist = join(import.meta.dirname, '../dist');
const pages = readdirSync(dist, { recursive: true }).filter((file) => file.endsWith('.html'));
const html = new Map(pages.map((file) => ['/' + file.replace(/index\.html$/, ''), readFileSync(join(dist, file), 'utf8')]));
const released = /^v\d/.test(readFileSync(join(import.meta.dirname, '../app-ref'), 'utf8'));
const broken = new Set(), external = new Map();
for (const [page, text] of html) {
    for (const [, href] of text.matchAll(/(?:href|src)="([^"]+)"/g)) {
        if (/^([a-z]+:|\/\/)/i.test(href)) {
            if (!released && /github\.com\/nimisto\b/.test(href)) broken.add(`${page}: not public yet ${href}`);
            if (/^https?:/.test(href) && !href.startsWith('https://nimisto.org')) external.set(href.replaceAll('&amp;', '&').split('#')[0], page);
            continue;
        }
        const url = new URL(href.replaceAll('&amp;', '&'), 'https://site' + page);
        const target = html.get(url.pathname);
        const anchor = decodeURIComponent(url.hash.slice(1));
        if (target === undefined && !existsSync(join(dist, url.pathname))) broken.add(`${page}: ${href}`);
        else if (anchor && target !== undefined && !target.includes(`id="${anchor}"`)) broken.add(`${page}: no heading ${href}`);
    }
}
if (process.argv.includes('--external')) {
    await Promise.all([...external].map(async ([url, page]) => {
        const status = await fetch(url, { signal: AbortSignal.timeout(20_000) }).then((response) => response.status, (error) => error.cause?.code ?? error.name);
        if (status !== 200) broken.add(`${page}: ${status} ${url}`);
    }));
    console.log(`Requested ${external.size} external addresses`);
}
if (broken.size > 0) {
    console.error([...broken].join('\n'));
    process.exit(1);
}
console.log(`Links of ${html.size} pages are fine`);
