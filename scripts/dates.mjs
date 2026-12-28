import { execFileSync } from 'node:child_process';

const known = new Map();

/** The days a file appeared and last changed, from git. Without a history (a shallow clone, a new file) there is no date rather than a wrong one. */
export function dates(cwd, file) {
    const key = `${cwd}\n${file}`;
    if (!known.has(key)) {
        const git = (...args) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
        let days = [];
        try {
            if (git('rev-parse', '--is-shallow-repository') === 'false') days = git('log', '--format=%cI', '--', file).split('\n').filter(Boolean);
        } catch { /* not a repository */ }
        known.set(key, { published: days.at(-1), modified: days[0] });
    }
    return known.get(key);
}
