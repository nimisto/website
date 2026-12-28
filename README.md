# nimisto.org

Website of [Nimisto](https://github.com/nimisto/app): the product pages and the documentation, built with Astro and
Starlight and served by GitHub Pages.

## Product pages

| Path | Contents |
|---|---|
| `src/pages/` | one file per page: features, integrations, comparisons, use cases, guides, questions |
| `src/layouts/Site.astro` | head, structured data, header and footer of all of them |
| `src/data/` | menu, summary of the product, questions and answers; `docs.json` has the search titles and descriptions of the documentation |
| `src/assets/screens/` | pictures of the panel, with invented data only |

Every statement has to be true of the code in `app`. Comparisons name the version and the month in which the other
project's documentation was read; check them again before a release.

The build makes the rest from the finished pages: `scripts/finish.mjs` writes the preview images, `llms.txt` and
`llms-full.txt`, and `scripts/check-seo.mjs` fails on a missing or repeated title or description, a wrong canonical
address or broken structured data. The dates in the
sitemap, in the structured data and on the guides come from git (`scripts/dates.mjs`).

Every page, the documentation included, has a preview image of its own, its place in the structured data and at least one
link from another page; the build fails without them. Try the commands of a guide on a real server before publishing it.

After a deployment the workflow reports the pages to IndexNow, which Bing and others read. The file `public/<key>.txt` proves
that the site belongs to us; its key is public by design and stands in the workflow too.

## Documentation

The documentation is not here. `npm run pull` takes it and the logo from a clone of the `app` repository;
`docs/README.md` there decides which pages exist and in which order the sidebar shows them.

```bash
npm ci
APP_DIR=../app npm run dev     # http://localhost:4321
APP_DIR=../app npm run build   # dist/, ends with checks of links, titles and structured data
```

Until `app-ref` names a release, nothing links to `github.com/nimisto`: the repositories are not public yet, and the build
fails on such a link. With a release tag the links appear by themselves. `npm run check:external` also requests every
address outside the site; run it before a release and after the repositories are open.

`APP_DIR` is `../app` by default. A push to `main` publishes the site with the documentation of the branch or
tag of `app` named in `app-ref`. After a release of the panel, put its tag there.

## License

[Apache License 2.0](LICENSE)
