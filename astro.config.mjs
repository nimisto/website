import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sitemap from '@astrojs/sitemap';
import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';
import { dates } from './scripts/dates.mjs';

const root = import.meta.dirname;
const generated = (name) => JSON.parse(readFileSync(join(root, 'src/generated', name), 'utf8'));
const sources = generated('sources.json');
const released = /^v\d/.test(readFileSync(join(root, 'app-ref'), 'utf8'));

/** The day the text of a page last changed. */
function changed(url) {
    const path = new URL(url).pathname;
    const app = resolve(root, process.env.APP_DIR ?? '../app');
    const page = `src/pages${path.replace(/\/$/, '')}`;
    const [cwd, file] = sources[path] ? [app, sources[path]] : [root, [`${page}.astro`, `${page}/index.astro`].find((name) => existsSync(join(root, name)))];
    if (!file) return undefined;
    return dates(cwd, file).modified;
}

export default defineConfig({
    site: 'https://nimisto.org',
    trailingSlash: 'always',
    integrations: [
        sitemap({ serialize: (item) => ({ ...item, lastmod: changed(item.url) }) }),
        starlight({
            title: 'Nimisto',
            description: 'Documentation of Nimisto, the open-source, self-hosted DNS control panel for PowerDNS',
            logo: { light: './src/generated/logo.svg', dark: './src/generated/logo-white.svg', replacesTitle: true },
            social: released ? [{ icon: 'github', label: 'GitHub', href: 'https://github.com/nimisto/app' }] : [],
            components: { SocialIcons: './src/components/DocsNav.astro' },
            sidebar: generated('sidebar.json'),
            customCss: ['./src/styles/fonts.css', './src/styles/theme.css'],
            head: [
                { tag: 'link', attrs: { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' } },
                { tag: 'meta', attrs: { name: 'robots', content: 'index, follow, max-image-preview:large, max-snippet:-1' } },
            ],
        }),
    ],
});
