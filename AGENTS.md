# drews.click

This repository is the source of truth for Drew's project website. Host it on GitHub Pages; do not publish changes to ChatGPT Sites.

- The Re-Write It Project is mounted at `/rewrite/` and every internal page must stay inside that prefix.
- Preserve the nonprofit's approved Alice typography, navy/coral palette, original copy, photos, and custom kit illustrations unless Drew requests a change.
- Edit `source/build.py` for page templates, `source/content/` for source data, and `public/rewrite/styles.css` or `public/rewrite/app.js` for presentation and interactions.
- `npm run build` regenerates the static `_site/` output. `npm run check` validates links, assets, forms, and canonical URLs. The build requires Node 24, Python 3.12, and Pillow.
- `.github/workflows/pages.yml` publishes main and attempts to refresh the static spreadsheet snapshot twice an hour. GitHub's scheduler can be delayed; it is not the live update mechanism.
- Re-Write It pages read the published spreadsheet on load and every 30 seconds while visible. Edit `source/client/live-content.mjs` for this refresh and `source/lib/content-values.mjs` for shared validation. Preserve active form entries and donation amounts when content changes.
- A production build must fail if the spreadsheet remains unavailable after retries, keeping the previously deployed site instead of publishing defaults. `SKIP_LIVE_CONTENT=1` is only for explicit offline checks.
- Run `npm ci`, `npm run build`, `npm test`, and `npm run check` for content-sync changes.
- Forms submit through the existing verified FormSubmit account. Donations open Donorbox directly. Never send real test form submissions or payments.
- Before updating main, read the current branch head and preserve other projects and concurrent changes.
- Keep DNS on Spaceship pointing to GitHub Pages. Never restore the former ChatGPT custom-domain mapping.
- Future project pages belong in `public/p/<project>/` with `noindex` and a link from `public/p/projects/index.html`. Never link a project from the public review pages, sitemap or robots.txt.

## Nonprofit production export

- `npm run build:production` builds the nonprofit at the root of `therewriteitproject.org` in `_production/`. This is a separate deployment; keep the personal domain and demo unchanged.
- `scripts/build-production.mjs` exports after editor identities and published edits have been applied. Preserve those identities and production URL projection when modifying the build or editor.
- Follow `deployment/README.md` for production hosting. Do not point the nonprofit domain at the portfolio's existing Pages site.

## Shared website editing

- The footer skyline shortcut opens the editor in a dialog on the main site. Production `/admin/` bookmarks open `/?edit=1`. The embedded editor uses the existing admin Worker's `/rewrite/admin/` assets; keep authentication, drafts, publishing, and uploads on that service's origin. The build bundles its editor JavaScript so new public-site dependencies do not require expanding the Worker asset proxy. Its production mode reads root page sources and previews from the nonprofit domain. Keep the parent/child dirty-state and publish notifications so closing protects unsaved edits and publishing refreshes the visible page.
- Important metrics, kit price, contact details, and social/donation links use the admin document's `values` map; definitions and validation are in `public/rewrite/shared-content.js`. Never replace these with separate page text overrides.
- Explicit admin values override spreadsheet fields. Clearing an override with Use spreadsheet restores live spreadsheet updates. Keep this precedence in the browser and static builds.
- `source/lib/admin-identity.mjs` assigns legacy IDs and semantic keys. Preserve stable keys when changing templates so saved text, link, image, header, and footer edits survive future builds. Do not apply an edit to a different element if its key disappears.
- Canonical pages automatically enter the editor directory, get an unedited admin-source JSON snapshot, and inherit shared settings plus header/footer edits. Preserve this behavior when adding pages.

## Review site (homepage)

- The homepage, `/film/`, `/theater/` and `/about/` are Drew's film and theater reviews. `source/reviews/pages.mjs` writes them during `npm run build`. Run `npm run reviews` for a quick preview build of only these pages.
- Never write or change Drew's opinions, ratings or quotes. Reviews come from his Letterboxd feed and from `reviews/*.md`. Keep his wording, including lowercase.
- `source/reviews/ratings.json` holds his full Letterboxd rating history. New ratings and reviews arrive from the feed at build time. `/reviews.json` on the live site is how older feed entries are kept, so do not remove it.
- `source/reviews/films.json` adds checked facts (director, release date, length, screen shape) by Letterboxd slug. Leave a field out if it isn't confirmed.
- A Letterboxd outage must not fail the build, because other projects publish from it.
- `source/reviews/art.py` draws the curtain art and share images with Pillow. `curtain.js` draws the moving homepage version with the same maths.
- Do not add movie posters, aggregator logos, or claims of certification.

## Hidden projects

- `/p/projects/` is the old pixel-folder project list (`public/p/projects/`). Projects live under `/p/<name>/`. Old addresses such as `/c/` and `/list/` redirect and keep their query string.
- `/p/` itself, `/p/version.json` and `/p/brief.json` belong to the Projector Wake Android app. Do not move them.
- `/rewrite/` and `/cinema/` stay at their own addresses because other services depend on them. `/p/rewrite/` and `/p/cinema/` redirect there.
- Hidden means unlisted, not private. Watertown Players and Emploid are empty password-screen placeholders with no password and no content behind them. Do not treat `locked.js` as authentication or publish confidential content through these static pages.
