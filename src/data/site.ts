import { readFileSync } from 'node:fs';

/** `app-ref` holds a branch before the first release and the tag of the release afterwards. */
export const ref = readFileSync('app-ref', 'utf8').trim();
export const version = /^v\d/.test(ref) ? ref : null;
/** The address of a public repository, or nothing before the first release: until then the repositories do not exist. */
export const github = (repository: string, path = ''): string | undefined => (version ? `https://github.com/nimisto/${repository}${path}` : undefined);
/** The client repositories whose packages can be installed from their registries. The others are source code only. */
export const released: string[] = [];
/** Who created and maintains Nimisto, as structured data. */
export const author = { '@type': 'Person', name: 'Alexey Morozov', url: 'https://github.com/morozov-alexey' };
export const summary = 'Nimisto is a free, open-source, self-hosted control panel for managing DNS zones on PowerDNS. It gives teams and hosting providers user accounts with limits, DNSSEC, a REST API, webhooks, Terraform and ACME integrations, and an ISPmanager-compatible API.';

export const nav: [string, string][] = [
    ['Features', '/features/'],
    ['Integrations', '/integrations/'],
    ['Compare', '/compare/'],
    ['Guides', '/guides/'],
    ['Docs', '/docs/'],
];
export const footer: [string, [string, string][]][] = [
    ['Product', [['Features', '/features/'], ['Integrations', '/integrations/'], ['Installation', '/docs/install/'], ['Questions and answers', '/faq/'], ['About the project', '/about/']]],
    ['Use cases', [['Hosting providers', '/use-cases/hosting-providers/'], ['Agencies', '/use-cases/agencies/'], ['Infrastructure teams', '/use-cases/infrastructure-teams/']]],
    ['Compare', [['Poweradmin', '/compare/poweradmin/'], ['PowerDNS-Admin', '/compare/powerdns-admin/'], ['PowerDNS-AuthAdmin', '/compare/powerdns-authadmin/'], ['Hosted DNS', '/compare/hosted-dns/']]],
    ['Learn', [['All guides', '/guides/'], ['Run your own nameservers', '/guides/run-your-own-nameservers/'], ['PowerDNS in Docker', '/guides/powerdns-docker/'], ['Primary and secondary', '/guides/powerdns-primary-secondary/'], ['Turn on DNSSEC', '/guides/dnssec/'], ['Reverse DNS', '/guides/reverse-dns/'], ['Move a zone', '/guides/move-a-dns-zone/'], ['DNS glossary', '/guides/dns-glossary/'], ['REST API', '/docs/api/api-reference/']]],
];
