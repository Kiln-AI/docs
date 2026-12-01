# Kiln docs

The Kiln documentation site, built with [Astro
Starlight](https://starlight.astro.build/) and deployed as a static site on
Cloudflare Workers.

The content lives in `src/content/docs/` and is edited directly. It was
migrated out of GitBook — see `specs/projects/gitbook-to-starlight-migration/`
for the plan and the record of what changed — but there is no longer a
generation step between the markdown and the site. What you edit is what ships.

## Working on it

Requires **Node 22.12 or newer** (Astro 7's floor — older Node fails with
confusing module errors). The exact version CI and Cloudflare Workers Builds use is in
`.nvmrc` at the repo root, so `nvm use` from anywhere in the checkout picks it
up.

```sh
cd site
npm install
npm run dev
```

Then open <http://localhost:4321>.

```sh
npm run build     # static output in site/dist
npm run preview   # serve site/dist locally
npm run serve     # build + preview in one step
```

## Layout

| Path | What it is |
| --- | --- |
| `src/content/docs/**` | Every page. Directory structure is the URL structure. |
| `src/content/docs/index.mdx` | The landing page — an MDX page on the normal `doc` template (so it has the sidebar): a hero, then six `IconLinkCard`s in a grid. |
| `src/content/docs/docs/fine-tuning/index.mdx`, `src/content/docs/docs/optimizers.mdx` | The two content pages that are MDX rather than markdown, because they render card grids with a component. See [Card grids](#card-grids) — and read [The GitBook converter](#the-gitbook-converter) before reconciling either of them. |
| `src/assets/**` | Images. Referenced from pages with relative markdown links, which is what puts them through Astro's image pipeline. |
| `public/assets/**` | Videos, and the handful of images referenced from raw HTML. Served verbatim. |
| `sidebar.json` | The sidebar, read by `astro.config.mjs`. |
| `redirects.csv` | Every URL the old GitBook site served, and where it goes now. See [Redirects](#redirects). |
| `public/_redirects` | Generated from `redirects.csv`. Read by Cloudflare Workers' static-asset server. |
| `ref/**` | Evidence the gates are built from: GitBook's sitemap, the alias exclusion list, and the anchors GitBook had already broken. See [Link validation](#link-validation). |
| `src/pages/[...slug].md.ts` | Serves every page's markdown at `<url>.md`. See [Machine-readable output](#machine-readable-output). |
| `src/pages/robots.txt.ts` | `robots.txt`, generated so the origin comes from `site`. |
| `src/lib/**` | The asset-URL rewriter shared by the `.md` endpoints and the "Copy page" blob, and the frontmatter builder. |
| `scripts/build_integrations.mjs` | Three post-build assertions: the `.md` `Content-Type`, that no unoptimized originals leaked into `dist/_astro`, and that the stale-anchor list is still true. |
| `scripts/stale_anchors.mjs` | Reads `ref/stale_anchors.txt`, and re-derives on every build whether each line still describes a broken anchor. |
| `scripts/qa_pages.mjs` | The page-QA sweep: residual GitBook markup in the sources, plus an optional real-browser render of every built page. `npm run qa`, and see [Page QA](#page-qa). |
| `src/components/Footer.astro` | Starlight's footer plus the visible `llms.txt` link. |
| `src/components/CoverCard.astro` | A `LinkCard` with a cover image above the title. What GitBook's card-table widget became. See [Card grids](#card-grids). |
| `src/components/IconLinkCard.astro` | A whole-card link with an icon tile, for the landing page grid. Starlight's `LinkCard` has no icon and its `Card` is not a link. Styled by `.icon-card-grid` in `src/styles/custom.css`. |
| `src/starlightRouteData.ts` | Route middleware that rewrites each page's raw markdown before the theme reads it. |
| `public/og.png` | The one social preview image (Kiln's brand card), shared by every page. |
| `public/favicon.ico`, `favicon-*.png`, `apple-touch-icon.png`, `android-chrome-*.png`, `site.webmanifest` | The Kiln favicon set — see [Social preview and favicon](#social-preview-and-favicon). |
| `astro.config.mjs` | Site config, theme, nav, `head` tags, analytics. |
| `src/styles/custom.css` | Accent colours and a few content-level rules. |

## Images

Write images as **markdown images with a relative path into `src/assets/`**:

```markdown
![Alt text](../../assets/model-library.png)
```

Astro then optimizes them: automatic WebP, intrinsic `width`/`height`, and lazy
loading. Nothing else gets that treatment — a raw `<img src="/assets/…">`
served out of `public/` is passed through untouched, and Astro's own image
handling only ever sees markdown image syntax.

Two things to get right:

- **Count the `../` from the page, not the site root.** A page at
  `src/content/docs/docs/agents.md` reaches `src/assets/` with
  `../../../assets/`. Too few or too many segments fails the build with
  `Could not find requested image` — loud, and the usual cause of it.
- **Keep filenames free of spaces.** Astro itself copes fine with a space, as
  long as the reference is percent-encoded (`my%20shot.png`) or wrapped in
  `<angle brackets>`. The hazard is the third form: a **raw, unwrapped space is
  not an image at all** as far as CommonMark is concerned, so the line renders
  as literal `![alt](../../assets/my shot.png)` text — no error, no warning,
  and the link checker will not catch it, because it is not a link. Spaces also
  survive into the built URL as `%20`. Use `lowercase-with-hyphens.png` and
  neither can happen; the assets migrated out of GitBook were renamed on that
  basis.

### Screenshots with a caption

Screenshots are wrapped in a `<figure>`:

```markdown
<figure style="max-width:375px">

![](../../../assets/schema-editor.png)

<figcaption><p>Kiln's Visual Schema Editor</p></figcaption>
</figure>
```

**The blank lines are load-bearing.** A CommonMark HTML block ends at a blank
line, so they are what lets the image parse as markdown — and therefore be
optimized — while still nesting inside the `<figure>` in the rendered HTML.
Without them the image stays a literal string inside an HTML block.

Width goes on the `<figure>` as `max-width`, never on the image as a `width`
attribute: an `<img>` with attributes has to be raw HTML, which drops it out of
the optimizer. `src/styles/custom.css` zeroes the margin on the paragraph
CommonMark generates around the image, so the figure controls its own spacing.

#### Inside a numbered or bulleted list

The blank lines are necessary there too, and **not sufficient**. Indent the
whole block — opening tag, image, caption and closing tag — to the list item's
content column, four spaces in from the item's text:

```markdown
3.  Select the set of tools that the model should learn to call.

    <figure style="max-width:375px">

    ![](../../../../assets/selecting-tools.png)

    <figcaption><p>Selecting tools available to the fine-tuned model</p></figcaption>
    </figure>

4.  The next step, still a list item.
```

Get it wrong — the opening tag indented but the image and the closing tag left
at the margin — and the damage runs past the figure: the list **closes early**,
every following item renders as literal text (`4.  The next step…`, markdown
links included), and a four-space-indented `<figure>` in what is no longer a
list is read as an **indented code block**, so the raw tag is displayed in a
code frame.

None of that raises anything. The build is green, the page count matches, and
`starlight-links-validator` is silent precisely *because* the link stopped
being a link — the same silent-degradation failure as the raw-space image
above. `npm run qa -- --browser` is what catches it — see [Page QA](#page-qa).

### Card grids

`src/components/CoverCard.astro` renders a link card with a cover image above
the title; `docs/fine-tuning/index.mdx` and `docs/optimizers.mdx` lay a set of
them out in Starlight's `<CardGrid>`. It is what GitBook's
`<table data-view="cards">` widget became — Starlight rendered that as a plain
four-column table, with raw filenames as the link text.

The cover is passed as an `ImageMetadata`, imported by the page:

```mdx
import { CardGrid } from '@astrojs/starlight/components';
import CoverCard from '../../../../components/CoverCard.astro';
import fineTuningGuideCover from '../../../../assets/tuning2.png';

<CardGrid>
  <CoverCard
    title="Fine Tuning Guide"
    description="Our end-to-end walkthrough of fine-tuning a model in Kiln."
    href="/docs/fine-tuning/fine-tuning-guide/"
    cover={fineTuningGuideCover}
  />
</CardGrid>
```

Count the `../` from the page just as you would for a markdown image — the
example above is from `src/content/docs/docs/fine-tuning/index.mdx`.

Passing the import rather than a filename is the point: the covers then take
the same optimized path through `astro:assets` that a markdown image takes,
which is why they live in `src/assets/` like everything else. **Using a
component means the page has to be `.mdx`** — which has consequences for the
converter, so read [The GitBook converter](#the-gitbook-converter) before
reconciling either page.

### Videos

Videos go in `public/assets/` and are referenced absolutely
(`<video src="/assets/name.mp4">`). Astro's optimizer does not process video,
so there is nothing to gain from `src/assets/`. Cloudflare caps the size of a
single static asset — the figure is 25 MiB on Pages, and the Workers figure was
not checked when this site was retargeted, so treat 25 MiB as the planning
number until someone confirms it. The largest video here is 4.8 MB; a longer
screen recording will need Cloudflare Stream, R2 or Vimeo instead.

## Theme

The site uses [starlight-theme-black](https://github.com/adrian-ub/starlight-theme-black),
a shadcn-inspired Starlight theme. On top of stock Starlight it adds a top nav
bar and a per-page "Copy page" menu with open-in-ChatGPT/Claude actions.

Starlight themes are plugins, so it is configured in one place — the `plugins`
array in `astro.config.mjs` — and swapping it is an npm install plus editing
that array.

### Sidebar

The sidebar is `sidebar.json`, read by `astro.config.mjs` at build time. Add a
page by adding an entry; the file is ordinary committed content.

By default the theme renders a flat sidebar: every group becomes a static
header with all its children always visible, and `collapsed` in the sidebar
config is ignored. The docs have six nested groups that need to expand and
collapse, so the theme is configured with `sidebar: { useDropdowns: true }`,
which renders groups as collapsible dropdowns with a caret in the theme's own
styling.

A group starts open if it contains the current page or is not marked
`collapsed`, so the section you are reading is always expanded.

One entry's position is a guess: **OpenEnv**, last in the Evals group.
`/docs/evals-and-specs/openenv` was authored in GitBook's editor and never
synced to git, so it reached this repo as supplied text with no sidebar context
— GitBook's own ordering for it is not recorded anywhere we can read. Last in
its section is the safe default; move it if someone knows better.

`src/styles/custom.css` carries one workaround for that sidebar. The theme
gives links a fixed `30px` height against a `22.4px` line-height, so labels
wrapping to two lines overflow their box and collide with the next entry —
three of our labels are long enough to wrap. Letting the box grow fixes it,
but the theme's `8px` block padding then makes every row `38px`, so the
padding is traded down to keep the intended `30px` rhythm: single-line rows
stay at `30px` and wrapped ones grow to `53px`.

The build also logs `No data found for font family Geist Mono`, from the
theme's font configuration. It is harmless — the monospace stack falls back —
and unrelated to the sidebar.

## Machine-readable output

GitBook published an `llms.txt` and a markdown copy of every page. Both are
reproduced here.

| URL | What it is |
| --- | --- |
| `/llms.txt` | Index, in the [llmstxt.org](https://llmstxt.org/) shape: what this project is, plus links to the two full-text files. |
| `/llms-full.txt` | Every page, concatenated. |
| `/llms-small.txt` | The same with notes, tips and `<details>` blocks stripped. |
| `/docs/quickstart.md` | One page's markdown, at its own URL plus `.md`. One route, `src/pages/[...slug].md.ts`, covers all 47. |
| `/robots.txt` | Points crawlers at `sitemap-index.xml`. |

**`Content-Type` comes from `dist/_headers`, not from the endpoint.** Astro's
static build throws away the headers an endpoint returns — it keeps them only
for adapters that declare `staticHeaders`, and this is a plain static build —
so the `Content-Type` in `src/pages/[...slug].md.ts` never reaches Cloudflare.
`scripts/build_integrations.mjs` writes a `_headers` file at the end of every
build instead, naming each `.md` path explicitly. Confirm it survives the
first real deployment: `curl -sI https://<preview>/docs/quickstart.md` should
report `text/markdown`.

Enumerating costs one `_headers` rule per page, so the build fails at **90**
with instructions to switch to the single documented rule `/*.md`
(Cloudflare's `_headers` uses `_redirects`' matching, allows one splat, and
documents `/*.jpg` as an example). That 90 is a margin under Cloudflare
Pages' documented cap of 100 rules, which is where the constant came from.
**The Workers `_headers` cap was not confirmed** when this site was retargeted
— `_redirects`' Workers caps were (see [Redirects](#redirects)), `_headers`'
was not — so the guard is left where it is, which is conservative either way:
47 rules against a 90 limit. Enumeration is the default only
because it is generated from the files actually emitted, which proves the
rules match the output instead of asserting a pattern. A hand-added
`public/_headers` also fails the build rather than silently replacing all 47
rules; the error says how to merge them.

The first three come from the
[`starlight-llms-txt`](https://github.com/delucis/starlight-llms-txt) plugin,
configured in `astro.config.mjs`. All of it is linked from the site footer,
because an unlinked `llms.txt` is one nobody finds — which is how we nearly
missed that GitBook had one.

### Why `.md` endpoints rather than redirects

GitBook served a `.md` variant of every page. Redirecting those URLs to the
HTML page would satisfy "the URL still resolves" while handing an agent
exactly the thing it asked not to get, so they are served for real. They are
not in `sitemap.xml` — GitBook did not advertise them either — but they are in
`redirects.csv` as identity rows, which is what makes `verify_redirects.mjs`
check that all 47 were actually built.

The landing page has no `.md` form. Its body is JSX components rather than
prose, and the mechanical spelling would be `/.md`.

### Absolute asset URLs

Pages reference images the way the build needs them —
`![](../../../assets/foo.png)` for `src/assets`, `/assets/foo.mp4` for
`public/assets` — and neither form means anything to something that fetched
the markdown over HTTP. `src/lib/markdown-assets.mjs` rewrites both to
absolute URLs, and `src/lib/page-markdown.ts` looks up what the image pipeline
actually emitted for each one, so a `.md` endpoint points at the same
optimized WebP the HTML page uses.

The same rewrite feeds the theme's "Copy page" blob, through the route
middleware in `src/starlightRouteData.ts`. That is why the middleware exists:
the blob is built inside the theme's `PageTitle` component, and rewriting the
route data avoids copying 130 lines of theme markup into this repo.

The blob and the endpoint therefore carry the same **body text** — identical
`absolutizePageBody` output, plus a trailing newline on the endpoint that the
blob does not have, so the two files differ by that one byte. Their
frontmatter differs by more: `src/lib/frontmatter.mjs` quotes every scalar
(`title: "Evaluate RAG Accuracy: Q&A Evals"`), matching what
`gitbook_to_starlight.py` writes into the content files, while the theme
interpolates the title raw. Two of the 47 titles and descriptions contain YAML
metacharacters, so the theme's blob is not parseable frontmatter for those
pages. That is the theme's to fix; the endpoints are correct.

Internal *page* links are left as root-relative paths. They resolve against
the origin the file was fetched from, which the `../../` asset paths did not.

## Social preview and favicon

`public/og.png` is Kiln's brand card ("kiln ai / The AI workbench for teams"),
one static 1200x630 image shared by every page, wired up as `og:image` and
`twitter:image` in the `head` array in `astro.config.mjs`. Starlight already
emits `twitter:card: summary_large_image`, so that is not restated. To change
it, replace the file; if the new one is not 1200x630, update
`OG_IMAGE_WIDTH`/`OG_IMAGE_HEIGHT` in `astro.config.mjs` to match. There is no
generator: an earlier placeholder was rendered by a script, which was deleted
when the real card arrived so that nobody could regenerate over it.

**The favicons are Kiln's real brand set** (`favicon.ico`, 16 and 32px PNGs,
the Apple touch icon, two Android sizes and `site.webmanifest`, all in
`public/`). `favicon.ico` is Starlight's `favicon` option; the rest are extra
`<link>` tags in the `head` array. The manifest's icon paths are root-absolute
(`/android-chrome-192x192.png`) because the files sit at the site root, not in
an `icons/` folder as the generator that produced them assumed.

## Analytics

Cloudflare Web Analytics, using Cloudflare's **automatic injection**: the zone
is on Cloudflare, so Cloudflare adds the beacon to each HTML page at the edge,
with no token in this repo. Enable it in the dashboard (Web Analytics → add a
site → pick `docs.kiln.app` with automatic setup). Injected analytics report to
`docs.kiln.app/cdn-cgi/rum`, and `workers.dev` preview URLs are not in the zone,
so preview traffic is not counted.

**Verify it after cutover.** Cloudflare documents automatic setup only for
"proxied" zone hostnames and says nothing either way about a Worker's static
assets. It is skipped if a response carries `Cache-Control: no-transform` (this
site sets none). Check with:

```sh
curl -s https://docs.kiln.app/ | grep -c cloudflareinsights   # want: 1 or more
```

**Fallback, only if that prints 0:** the repo can embed the beacon itself.
`CLOUDFLARE_ANALYTICS_TOKEN` is unset, so today nothing is emitted. Never use
both routes at once — Cloudflare allows one beacon per page. To use the
fallback:

1. Cloudflare dashboard, Web Analytics, add a site for `docs.kiln.app` with the
   manual JavaScript snippet.
2. Copy the site token out of the snippet it shows you. It is not a secret — it
   appears in every page's HTML.
3. In the Worker's **Settings → Build → Variables and Secrets**, set
   `CLOUDFLARE_ANALYTICS_TOKEN` as a build-time variable. Workers Builds
   settings are dashboard/API only — nothing about them can be committed to
   this repo. If the dashboard offers separate production and non-production
   build variables, set both; whether it does was not confirmed when this site
   was retargeted.

Alternatively paste the token into the `CLOUDFLARE_ANALYTICS_TOKEN` fallback
at the top of `astro.config.mjs`. Confirm afterwards that `beacon.min.js`
appears in the built HTML — `grep -l cloudflareinsights dist/index.html`.

## Redirects

**The docs host is `docs.kiln.app`.** It used to be `docs.kiln.tech`, and that
name still resolves: `docs.kiln.tech` -> `docs.kiln.app` is a Cloudflare rule
that lives **outside this repo**, and it already redirects today. So

- every host named in this runbook, in `astro.config.mjs` and in the probe
  commands below is `docs.kiln.app`. Probing the old name gets you a 301 for
  every path, which tells you nothing about the path;
- **no row in `redirects.csv` crosses domains.** Our rules are path-level, on
  the new domain, and the old domain is somebody else's rule. A cross-domain
  row here would duplicate it and could only disagree with it;
- the paths did not change in the move, so every `old_path`/`new_path` in the
  inventory is unaffected;
- `ref/legacy_sitemap.xml` still names `docs.kiln.tech`, because it is a
  snapshot of what that host served and is evidence rather than config. It is
  not rewritten; `canonical_path` in `scripts/build_redirects.py` accepts both
  hosts so the snapshot keeps parsing.

Every URL GitBook served has to keep working. `redirects.csv` is the record of
what those URLs are; `public/_redirects` is generated from it and read by
Cloudflare Workers, which supports `_redirects` natively for static assets.

```csv
old_path,new_path,status,source
/docs/quickstart,/docs/quickstart/,301,sitemap
/docs/fine-tuning-guide,/docs/fine-tuning/fine-tuning-guide/,301,alias
/docs,/docs/quickstart/,301,structural
```

`source` says where the row came from, and therefore how much to trust it:

| `source` | Where it came from | URL known to exist? |
| --- | --- | --- |
| `sitemap` | `ref/legacy_sitemap.xml`, GitBook's own sitemap | Yes |
| `alias-generated` | The flat-alias pattern, applied to nested pages. None today: the probe settled every one | **No — inferred** |
| `structural` | Paths we chose to catch, e.g. `/docs`, `/sitemap.xml` | No — deliberate |
| `md-endpoint` | A page's `.md` URL, served rather than redirected | Yes — spelling confirmed against GitBook |
| `alias` | A flat alias the probe confirmed GitBook redirects to this row's `new_path` | Yes |
| `crawl` | A crawl of the live site | Yes |
| `gsc` | Search Console's indexed-pages export | Yes, historically |
| `manual` | Added by hand | Your call |

The first four are generated from files in `ref/`. The rest are human-supplied
and live only in the CSV.

`md-endpoint` rows are identity rows — `old_path` equals `new_path` — so they
never become redirect rules. They are in the inventory so the verifier proves
the `.md` endpoints were built. Note what that does and does not establish:
GitBook served a markdown copy of every page at the same spelling — confirmed
by fetching `/docs/quickstart.md` from live GitBook on 2026-12-01
(`200 text/markdown`). These rows still assert our build output, not GitBook's
URL inventory — which is why the verifier's "201 paths" are 153 non-`.md`
inventory paths plus 48 `.md` paths, of which 47 are build-output assertions and
one (the deleted Automatic Prompt Optimizer page's) is a real GitBook URL that
now redirects — not 201 old URLs.

`/sitemap.xml` is a `structural` row because `@astrojs/sitemap` can only emit
`sitemap-index.xml`; that is the URL to give Search Console, and the redirect
covers the one it already has on file.

**GitBook serves some nested pages at a flat path too** —
`/docs/fine-tuning/fine-tuning-guide` is also served at
`/docs/fine-tuning-guide`, and both are indexed by Google. Which pages have an
alias can only be learned by asking the live site, and it was asked on
2026-12-01 (see [group 1](#group-1--while-gitbook-is-still-live)): only 3 of the
16 inferred aliases existed. Those are `alias` rows now, and the 13 that 404'd
are in `ref/alias_exclusions.txt` so a refresh does not regenerate them. The CSV
has no `alias-generated` rows today. Any a later refresh produces, for a newly
nested page, are inferences, and are marked as such rather than quietly mixed
in with the real ones.

```sh
npm run redirects          # redirects.csv -> public/_redirects
npm run redirects:check    # fail if public/_redirects is stale (CI gate)
```

`public/_redirects` is committed, so deploying needs nothing but `astro build`
and the Cloudflare build needs no Python.

**The Workers limits**, which are the ones that apply now: **2,000 static
rules plus 100 dynamic ones**, 2,100 in total, and 1,000 characters per line.
We emit 105 static rules and no dynamic ones. `MAX_RULES` in
`scripts/build_redirects.py` is 2,000, which matches the static cap.

Two documented Workers behaviours worth knowing before editing rules:

- **A redirect beats a static asset at the same path.** Cloudflare: "redirects
  are always followed, regardless of whether or not an asset matches the
  incoming request". So a rule whose `old_path` is also a real page shadows
  that page — which is why `_alias_rows` refuses to generate one, and why a
  hand-added row needs the same care. See
  [Adding to the inventory](#adding-to-the-inventory).
- **Redirects execute before headers**, and the top-most matching rule wins.
  Static rules should precede dynamic ones; the generator emits static rules
  only, so this is for hand-added rows.

Redirects are not applied to responses a Worker generates, which does not
arise here — there is no Worker code, only static assets.

#### `_redirects` runs before `html_handling`, so the slashless rules are load-bearing

**Observed on a real Workers preview deployment**, not read in the docs:
Cloudflare documents that redirects execute before *headers*, and is silent on
their order against `html_handling: auto-trailing-slash`. Two runs settle it.

First, locally under `wrangler dev` (Wrangler 4.170.0, Cloudflare's own local
Workers runtime) against a built `dist` and the repo-root `wrangler.jsonc`:

| Request | Result | What ran |
| --- | --- | --- |
| `/docs/agents` *(has a `_redirects` rule)* | **301** → `/docs/agents/` | our rule |
| `/docs/quickstart` with its rule deleted from a scratch `_redirects` | **307** → `/docs/quickstart/` | `html_handling` alone |

Then on a Workers Builds **preview of this branch**
(`claude-spec-implement-3iykb2-kiln-docs.scosman.workers.dev`, built from
`20774a3`, checked 2026-12-01), against all 48 URLs of the live GitBook
sitemap: **47 of 48 passed** — `/` → 200, every slashless page path → **301**
(never 307) to its slashed form, which answers 200, and the chain
`/docs/prompts/automatic-prompt-optimizer` → 301 → `/docs/harness-tuner/` →
200. Identical to the local run.

**The 48th was a real gap, not a rule problem**: `/docs/evals-and-specs/openenv`
404ed, because that page existed in GitBook and in no branch of this repo. It
has since been added — see
[Adding to the inventory](#adding-to-the-inventory) for the shape of the fix,
and note that a sitemap diff against the live site is the check that found it.

**So the 44 slashless `sitemap` rules are load-bearing, not belt-and-braces.**
It would be easy to assume `html_handling` makes them redundant — the page
resolves either way — and the assumption is wrong in the way that matters.
Normalisation answers **307**, a *temporary* redirect; our rules answer the
**301** in the CSV's `status` column. A permanent redirect is what transfers
search ranking from the GitBook URLs, and a 307 does not. Deleting a slashless
rule would leave the URL working and silently stop it passing ranking on.

Two corollaries:

- **The expected status at a slashless path is 301.** A 307 means our rule
  did not apply and `html_handling` answered instead — observed on a real
  preview. `verify_redirects.mjs` would also reject
  a temporary redirect, as it should — `--allow-temporary` exists only for a
  deliberate [302 launch window](#if-it-goes-wrong-rolling-back).
- **This is a preview, not the production custom domain.** A preview and
  production serve the same assets through the same runtime, so there is no
  particular reason to expect a difference — but step 5 of
  [Cutover](#cutover) re-runs the verification against `docs.kiln.app` anyway,
  and that is the run that confirms it where it matters.

**What is *not* covered by that preview run:** the `.md` `Content-Type`. It was
not part of it, so `_headers` on the wire is still only a `wrangler dev`
measurement (200 `text/markdown; charset=utf-8`). That is why
[Verifying a deployment](#verifying-a-deployment) still checks it.

### Verifying

**Always go through `npm run verify:redirects`, never
`node scripts/verify_redirects.mjs` directly.** The npm script carries
`--min-paths`, and the raw command defaults that floor to 1 — see
[The floor](#the-floor) below for why that matters. Pass your oracle after
`--`:

```sh
npm run build
npm run verify:redirects -- --dist dist
```

That is the offline check: it applies the rules in `dist/_redirects` itself and
confirms every source path and every destination path lands on a file that was
actually built. No server required.

Against a running site:

```sh
npm run preview   # in another shell
npm run verify:redirects -- --base-url http://localhost:4321 --dist dist
```

`astro preview` does not implement `_redirects` — that file means nothing
outside Cloudflare — so `--dist` is needed to apply the rules locally
before each request. **Drop `--dist` when checking a real deployment:**

```sh
npm run verify:redirects -- --base-url https://<preview>-kiln-docs.<subdomain>.workers.dev
```

Without it the server has to do the redirecting itself, which is the thing
actually being tested. A path passes if it returns 200, or redirects
permanently (301 or 308) to something that returns 200. Workers' own
`html_handling: auto-trailing-slash` normalisation answers 307, which is
temporary, so a path that only resolves through it fails.

Every source path is held to the destination `redirects.csv` names for it, so a
rule that is missing, or that points at the wrong page, fails even when the
page it lands on exists.

#### The floor

A verifier that checks nothing must not report success. So an empty inventory
is an error rather than a pass, `--concurrency` and `--min-paths` must be
positive integers, and the run refuses to report on a pass where any path went
unchecked.

`--min-paths` is the last of those, and it is the one that catches a truncated
`redirects.csv` — the failure you least want to sail through on the pre-cutover
run against production. **It lives in one place: the `verify:redirects` script
in `package.json`.** Callers pass only their oracle, because the floor has to
move in step with the inventory and a floor only some callers pass has stopped
being a floor.

It is **201** today: 153 non-`.md` URLs from the inventory, plus 48 `.md`
paths — 47 identity rows that assert our own build output, and the deleted
Automatic Prompt Optimizer page's `.md`, which redirects.

**It moves in both directions, and it moves in `package.json`.** Raise it when
the inventory grows. Lower it when the inventory legitimately shrinks — which
it does on one specific, expected path: the alias probe disproving a generated
row, whose settle-up is to *delete* both of its rows (see [Adding to the
inventory](#adding-to-the-inventory)). Do that and the very next verifier run
fails the floor, which is the gate working, not a defect. The error names the
number to put in `package.json`; commit it in the same change as the inventory
edit, so the floor and the inventory never disagree.

Appending `--min-paths N` still works and wins, since the last flag is the one
read. That is an escape hatch for a one-off, not a way to make a failing run
pass — lowering the floor **on the command line** to get a green run leaves it
wrong for everyone else, and is how a truncated inventory ships.

### Adding to the inventory

Rows added by hand are never touched by the generator, so a new redirect is
just a new line in `redirects.csv` with `source` set to `manual`, followed by
`npm run redirects`. `#` comments are allowed and travel with the row they sit
above, so annotating a hand-added row survives a refresh.

When the live-site crawl, alias probe and Search Console export land, merge
them like this rather than rebuilding:

1. Add each newly discovered URL as a row with `source` set to `gsc`, `crawl`
   or `alias`.
2. For a flat alias the probe **confirmed** — meaning it answered with a
   redirect *and* its recorded `Location` matches the row's `new_path` —
   change that row's `source` from `alias-generated` to `alias`. Refresh then
   leaves it alone instead of regenerating it. Each alias has two rows, one per
   slash form, and they are settled separately — promote the sibling only if
   the probe requested it too.

   **A status code alone does not confirm a row.** Promotion freezes our
   *inferred* destination as fact, so a row whose `Location` disagrees with its
   `new_path` is a row that was **wrong**, not one that was confirmed: correct
   `new_path` first, then promote. Nothing checks this for you — see the probe
   command in
   [group 1](#group-1--while-gitbook-is-still-live) for why the field is
   recorded.
3. For a flat alias the probe **disproved**, delete both of its rows and add
   the slashless path to `ref/alias_exclusions.txt`. One entry covers both
   forms; a row deleted without an entry comes back on the next refresh.
4. Run `python3 scripts/build_redirects.py --refresh-csv`. It regenerates
   every row whose `source` is one of `sitemap`, `alias-generated`,
   `structural` or `md-endpoint` — `GENERATED_SOURCES` in the script — keeps
   the human-supplied rows (`alias`, `crawl`, `gsc`, `manual`) verbatim, prints
   what changed, and rewrites `public/_redirects`.

   94 of the 153 rows are generated ones, so a refresh rewrites those and
   preserves the other 59: 6 `alias` rows and 53 `manual` rows — the pages
   that postdate the sitemap snapshot, the rows that replace the deleted
   Automatic Prompt Optimizer page, and the GitBook-history moves the probe
   confirmed. That split is load-bearing: those rows cannot be derived from `ref/`,
   so a generated source on any of them would mean a refresh deleted them. It
   also matters during a deliberate 302 window — see
   [If it goes wrong](#if-it-goes-wrong-rolling-back).
5. **Move the floor if the path count changed.** Step 3 removes rows, so a
   probe that disproves aliases drops the count below `--min-paths` and the
   verifier stops with `only N paths to check`. Put that `N` in the
   `verify:redirects` script in `package.json` — see [The floor](#the-floor).
6. Review the diff and re-run the verification above.

### Trailing slashes

`astro.config.mjs` sets `trailingSlash: 'always'` and `build.format:
'directory'` explicitly. Starlight already generated trailing-slash URLs — its
canonical tags, its internal links and `dist/sitemap-0.xml` all use them — so
this records the choice rather than changing it, and gives the redirect targets
something stable to point at. GitBook served the same paths without a trailing
slash, which is what the 44 `sitemap` rules redirect.

## The GitBook converter

`scripts/gitbook_to_starlight.py` is the one-shot tool that produced this
content out of the GitBook tree. **It is not part of the build.** `npm run dev`
and `npm run build` are plain Astro commands, and there is no `npm run convert`
— the only supported way to run this script is `--out`, by hand, from a
worktree, as below.

**Reconciliation is current as of `origin/main` `2e4a884`.** It has happened
twice. The content freeze was `1dde281`, and the GitBook pages that landed
after it — the evals/judges edits from PR #15 — came across in the ordinary
phase 3 conversion, because `origin/main` was merged into this branch at
`3e16f5a` before that conversion ran. Then `main` moved again, by 15 commits
(PRs #17-#19: the v1.2.0 docs, the Harness Tuner replacing the Automatic
Prompt Optimizer, and the `kiln.tech` → `kiln.app` marketing-link move), and
those were brought across by the procedure below: a worktree at `origin/main`,
this script copied in, `--out` to a scratch directory, and a second `--out` run
against the merge-base `722d4cd` so that the base-to-main delta could be
3-way merged onto the hand-edited pages instead of overwriting them. Diffing
the converter's output straight against `src/content/docs` does **not** isolate
what `main` changed, because 26 of the pages carry phase 5/7 hand edits as
well; converting both ends and diffing those is what separates the two.

As of `2e4a884` there is no late page waiting to be copied in. If `main` has
not moved since, do not go looking for one.

The script is kept for one reason: **GitBook is still live.** The cutover has
not happened, so someone can still edit GitBook, and such an edit would arrive
on `main` as a new `GITBOOK-nnn` commit that this tool is the only way to
convert. Once the cutover completes and GitBook is decommissioned, this script
and `scripts/test_gitbook_to_starlight.py` should be deleted — nothing else in
the repo depends on them.

Until then, leave it where it is. The procedure below depends on the *current*
copy being reachable at `HEAD`; the copy inside the commit that procedure tells
you to check out is an older, wrong-output version, so a deleted script here
turns a signposted procedure into a silent failure.

**Its inputs are not in this checkout.** `.gitbook/`, `docs/`, `developers/`
and `SUMMARY.md` were deleted once their content moved here, so a run has to
restore them first. Use a worktree, not `git checkout … -- <paths>`, so the
restored tree cannot be committed back by accident:

From `site/`, where the rest of this README leaves you. Use a scratch
directory, never `~` and never a path inside the repo:

```sh
scratch=$(mktemp -d)

# `origin/main` carries the current GitBook tree. Fetch first: an older commit
# carries an older tree, and converting that silently reverts upstream edits.
git fetch origin
git worktree add "$scratch/main" origin/main
# origin/main has no site/ directory at all - it is this branch's addition -
# so the directory the script expects to live in has to be made.
mkdir -p "$scratch/main/site/scripts"
# today's converter, not the one the worktree checked out
cp scripts/gitbook_to_starlight.py "$scratch/main/site/scripts/"
(cd "$scratch/main/site" && python3 scripts/gitbook_to_starlight.py --out "$scratch/out")

# And the same again at the merge-base, so main's changes can be told apart
# from our hand edits. See below.
git worktree add "$scratch/base" "$(git merge-base HEAD origin/main)"
mkdir -p "$scratch/base/site/scripts"
cp scripts/gitbook_to_starlight.py "$scratch/base/site/scripts/"
(cd "$scratch/base/site" && python3 scripts/gitbook_to_starlight.py --out "$scratch/outbase")
```

**Do not skip the `cp`.** The worktree is checked out at a commit that predates
this script, so the copy inside it is the older converter — it writes
`<img src="/assets/NAME">` for images that now live in `src/assets/`, which is
a 404 nothing validates, and it skips the image optimizer. The script cannot be
run in place from this checkout either: it finds the repo from its own path, so
it would look right back here and fail again.

**Convert both ends, not just `main`.** `diff -r "$scratch/out" src/content/docs`
is *not* the list of what upstream changed: 26 of these pages carry phase 5/7
hand edits, so they differ from any conversion whether upstream touched them or
not. `diff -r "$scratch/outbase" "$scratch/out"` is the upstream change, in
converted form and nothing else. Apply it to the committed pages with a 3-way
merge rather than by copying —

```sh
git merge-file "src/content/docs/$page" "$scratch/outbase/$page" "$scratch/out/$page"
```

— which takes upstream's edit and keeps ours, and leaves conflict markers on
the lines where the two touch. Expect a conflict wherever upstream edited a
line next to a phase 7 link repair; resolve those by hand, keeping the repaired
target unless upstream has repaired it too.

`sidebar.json` is not written by `--out`, and should be regenerated rather than
hand-edited: call the converter's own `build_sidebar()` on the worktree's
`SUMMARY.md`. Run it against the merge-base's `SUMMARY.md` first — it must
reproduce the committed `sidebar.json` byte for byte (bar its missing trailing
newline), which is how you know you are generating and not approximating.

Three things no conversion produces, so check them by hand after: the landing
page `src/content/docs/index.mdx`, which links pages by hand; `redirects.csv`,
where a deleted page leaves generated rows pointing at a 404; and
`.gitbook.yaml`, where a GitBook-side redirect has to be ported into
`redirects.csv` or the URL 404s at cutover.

The script prints a short form of this procedure if you forget it.

Remove the worktrees when you are done, so `.git/worktrees` does not collect
them: `git worktree remove "$scratch/main" "$scratch/base"`.

`--out` writes the converted pages to a scratch directory and nothing else — no
assets, no `sidebar.json`, no deletions — so pages can be copied in one at a
time. Because it copies no assets, it finishes by printing every asset its
pages reference and the `src/assets`/`public/assets` name to copy it to; bring
those across by hand from the worktree.

**Two pages are the exception and must not be copied over** — `fine-tuning/index.mdx`
and `optimizers.mdx`. See
[Two pages are `.mdx`: merge, never copy over](#two-pages-are-mdx-merge-never-copy-over)
below, *before* you copy anything in.

Its default run rebuilds `src/content/docs/` from scratch, which would delete
hand-maintained content, so it refuses to start once that directory is
committed to git. `--out` is the only mode to use.

| Flag | Effect |
| --- | --- |
| `--out DIR` | Write converted pages to `DIR` and nothing else. `--out=DIR` works too. `DIR` must be outside the repo and must not already hold markdown; see below. |
| `--list` | Print the source pages that would be converted; write nothing. |
| `--anchors` | List every link pointing at an anchor no heading provides. Without it they are summarised in one line. |

An argument the script does not recognise is an error, not a default run — and
so is an empty `--out`, which is what an unset shell variable looks like.

`--out`'s target is validated at parse time, because the flag exists to make
conversion safe and a bad target makes it the opposite. It is refused when it

- **is inside the repo** (`--out .`, `--out $PWD`, `--out src/content/docs`).
  The converter reads the repo for source markdown, so it would overwrite its
  own input;
- **contains the repo** — `/`, or any parent of the checkout;
- **already holds markdown this converter did not write**, which would be
  clobbered. The walk follows symlinks, so a symlinked subdirectory counts. A
  directory it wrote before carries a `.gitbook-to-starlight-out` stamp, so
  re-running into the same scratch directory is fine;
- **exists and is not a directory**, including a symlink that does not point at
  one.

Beyond that, each page is re-checked at the moment it is written: if the path
resolves outside the target — through a symlinked subdirectory, say — the run
stops rather than writing. Target validation happens once, but the writes happen
later, and that gap is where `--out` has gone wrong before. Pages are written to
a sibling temp file and moved into place with `os.replace`, so a destination
that is a hardlink to a source file keeps its own inode rather than being
truncated, and a page appears whole or not at all.

What is *not* checked is whether the target holds unrelated non-markdown
content, so `--out ~` will happily scatter 48 pages across a home directory
that does not contain the checkout. Use a fresh directory outside the checkout —
`mktemp -d` is the obvious choice.

### Two pages are `.mdx`: merge, never copy over

**`src/content/docs/docs/fine-tuning/index.mdx` and
`src/content/docs/docs/optimizers.mdx` are the exception to "copy the page in".**

Both carried GitBook's `<table data-view="cards">` widget, which Starlight
renders as an ordinary four-column table with a `Cover image` header and raw
filenames (`tuning2.png`) as the link text. They now use a component instead —
see [Card grids](#card-grids) — and a component means the page must be MDX.

The converter knows nothing about that. It writes `.md`, one file per page, so
for these two its output is a *different file* from the one in the tree:

- Copying `index.md` in beside `index.mdx` gives Astro **two pages for one
  URL**, and the build fails on the collision.
- Deleting the `.mdx` to resolve that collision **restores the card table** —
  the exact defect the migration removed, and it comes back looking like
  ordinary converter output, so nothing flags it. The link validator is happy;
  the table is a valid table.

So: **diff the converter's `.md` against the `.mdx` and merge the prose changes
into the MDX by hand.** The frontmatter and the body text transfer normally;
the card table in the converted output is the part that has already been
replaced and must be dropped. Keep the file `.mdx`, and keep its
`import`/`<CardGrid>` block.

`npm run qa` is the backstop if this goes wrong anyway: its
`gitbook-card-table` check fails on `data-view="cards"` in any content file.

### Tests

```sh
npm test
```

`npm test` runs both suites, neither of which needs anything beyond the
standard library:

- `scripts/test_gitbook_to_starlight.py` and `scripts/test_build_redirects.py`
  (stdlib `unittest`) — `npm run test:py`
- `scripts/verify_redirects.test.mjs`, `scripts/markdown_assets.test.mjs`,
  `scripts/frontmatter.test.mjs`, `scripts/stale_anchors.test.mjs` and
  `scripts/qa_pages.test.mjs` (`node:test`) — `npm run test:js`

They cover the parts that are easy to get subtly wrong and hard to eyeball: for
the converter, the github-slugger port, anchor remapping, link and asset
rewriting, figure conversion, asset naming and YAML frontmatter scalars; for
the redirects, chain flattening, duplicate detection, the alias pattern, and
the sitemap's whitespace-wrapped `<loc>` values; for the machine-readable
output, every asset-reference shape the corpus uses, the idempotence the route
middleware relies on, and every frontmatter scalar parsed back with a real
YAML parser rather than eyeballed; for the stale-anchor allowlist, that an
entry excuses exactly one link on one page and stops excusing it the moment it
stops being true; and for the QA sweep, that each detector fires on the real
defect shape and stays quiet on the thing that resembles it — a checker that
reports nothing because it checks nothing looks exactly like a clean site.

## Link validation

Every build runs
[starlight-links-validator](https://github.com/HiDeoo/starlight-links-validator)
over the corpus and fails on a broken internal link or a `#anchor` that no
heading answers. This is the gate the conversion needed most: it rewrote
relative links across 47 pages, and a link that lands nowhere looks exactly
like one that works until someone clicks it.

Two settings are not the defaults:

- **`sameSitePolicy: 'error'`.** An internal link written as
  `https://docs.kiln.app/docs/quickstart/` would send a reader of a *preview*
  deployment back to production, so absolute self-links are rejected in favour
  of the root-relative form. Stock behaviour is to ignore them.
- **`exclude`**, built from `ref/stale_anchors.txt`.

### The two anchors that are still broken

24 links pointed at headings that no longer exist. They were broken in the
GitBook source before this migration started — headings renamed upstream,
links never updated — so they are broken on the live site today too.

Phase 7 repaired **22** of them, two ways: where the section was renamed but
stayed on the page, its old id was put back on the heading that replaced it
(`<a id="…"></a>`), which is the only repair that also rescues the indexed
anchor URL, since no redirect can reach a fragment; where the section moved to
another page, the link was repointed.

**Two are left**, and both need someone who knows what the page meant, because
repairing either means writing a section that does not exist:

- `/docs/collaboration/#option-3-combining-git-and-shared-drives` — the page
  has no Option 3 any more and nothing on it describes combining the two. The
  link text is "mix".
- `/docs/synthetic-data-generation/generating-synthetic-data/#set-up-a-data-guide`
  — the Data Guide is mentioned twice in prose and has no section of its own.

They are listed in `ref/stale_anchors.txt`, one line per link, and excused from
validation. The alternative was `errorOnInvalidHashes: false`, which would have
switched off anchor checking for the whole site — and the anchors are the half
most likely to break, since the converter had to re-derive every heading slug.

The trade is that any allowlist can outlive the problem it describes and start
hiding new ones. So each line is **re-derived from reality on every build** by
`staleAnchorsStillStale()` in `scripts/build_integrations.mjs`, and the build
fails, naming the line, if it has stopped being true:

| What changed | Why it fails |
| --- | --- |
| The page is gone, or no longer carries that link | The link was fixed or removed; the line is dead |
| The target page no longer builds | The line is hiding a broken *page* link, not a stale anchor |
| The target page now has an element with that `id` | The heading came back |

Each entry excuses one link on one page, so the same dead anchor appearing on a
page that is not listed still fails — when three pages linked
`/docs/prompts/#prompt-generators`, all three needed their own line.

**Repairing one is: fix the link or add the heading, then delete its line.** The
build tells you to.

## Page QA

```sh
npm run qa                                   # static: the content sources
npm run qa -- --browser                      # + a real Chromium render of every built page
npm run qa -- --browser --base-url https://<preview>-kiln-docs.<subdomain>.workers.dev
```

`scripts/qa_pages.mjs` is the migration's substitute for a baseline. Phase 1 was
meant to capture the live GitBook site — its rendered text and a screenshot of
every page — so that per-page QA could be a diff; that capture never ran,
because egress to the live docs site is blocked from the build environment
(`docs.kiln.app` today; `docs.kiln.tech` when phase 1 tried). This
asks a weaker but mechanical question instead: not "does this page still say
what GitBook said", but **"is anything on this page detectably wrong"**.

What it checks:

| Check | What it catches | Needs a browser |
| --- | --- | --- |
| Residual GitBook markup | `data-view="cards"`, `data-hidden`, `data-card-*`, `data-full-width`, `data-search`, `app.gitbook.com` links, `.gitbook/assets` paths — attributes that meant something to GitBook and nothing here. Fenced code blocks are skipped, so a page *documenting* the markup is not a defect. | no |
| Literal markup in rendered text | Markdown or HTML being *displayed* instead of interpreted: a visible `<figure …>`, an unrendered `![alt](path)` or `[text](url)`, a leftover `{% … %}`. This is the class nothing else catches — see [figures inside a list](#inside-a-numbered-or-bulleted-list). | yes |
| Page-level horizontal overflow | Anything that makes the page scroll sideways, naming the element responsible. An element clipped by a scrolling ancestor is not a finding, so a code block or a wide table that scrolls *inside its own box* is left alone. | yes |
| Images that did not load | Broken `src`, wrong path, missing file. Lazy images are forced eager and awaited first, so "below the fold" is not mistaken for "broken". | yes |
| Empty table columns | A column whose header and every cell are empty — what GitBook's hidden columns become. | yes |
| Console and page errors | Script errors and failed same-origin requests. | yes |
| Missing `title` / `description` | Asserted per page. | yes |

Every page is rendered at 1280px and at 375px, because the defects this found
were mostly mobile ones.

Findings print as failures; things it cannot verify print as **notes** and do
not fail — external images (`img.shields.io`, `github.com/user-attachments`)
are unreachable from this environment, and a check that cries wolf about them
gets ignored. Exit codes: `1` means it found something, `2` means it could not
finish — and in that case whatever it *did* find is still printed first,
whether the browser half failed because Playwright is missing, because its
browser binary is missing, or because a page would not load. A run that
discarded its own findings would be the same silent failure this tool exists to
catch.

**Playwright is not a dependency of this project** and `--browser` is opt-in.
It is a large package with a browser download attached, this is a docs site,
and CI already gates what must never regress. `--browser` resolves Playwright
from wherever it is installed and says so plainly when it is not there, rather
than failing with a stack trace. Installing it takes **both** commands, from
`site/`:

```sh
npm install --no-save playwright   # the package `--browser` resolves
npx playwright install chromium    # the browser binary that package drives
```

`npx playwright install chromium` on its own is the tempting half and it does
not work: it downloads a browser into Playwright's cache but installs no
package, and the script resolves `playwright` the way `require` does — through
`site/node_modules` and its parents, which neither an `npx` nor a global
install populates. `--no-save` keeps it out of `package.json`, which is the
point of not depending on it.

`--base-url` points the browser half at a deployment instead of a local `dist`
— **worth re-running against the Cloudflare preview and against production**,
the same way [`verify_redirects.mjs`](#verifying-a-deployment) is. The page list
still comes from `dist`, so build first.

**It needs `--browser`, and is refused without it.** The static half reads
`src/content/docs` off disk and never fetches anything, so accepting the flag
on its own would print `no findings` for a deployment nothing had contacted —
a false green in the one place it costs most, the check run against production
during [Cutover](#cutover).

**It is deliberately not a CI gate.** CI has no browser, so the half worth
gating is the half that could not run there; the gates that must never regress
(build, link validation, the stale-anchor audit, the redirect verifier) are
already in CI, and the static half's job is to stop GitBook markup coming back
rather than to block a merge. Run it before a release, and after any change to
layout, images or CSS.

**What it cannot answer**, stated because it is the whole reason the phase plan
exists: content GitBook rendered that the markdown never contained, and whether
a page that is free of detectable defects is nonetheless a visual regression
against a design nobody here has seen. Only the baseline answers those, and it
is still outstanding — see [Still to do](#still-to-do).

`npm test` covers the detectors themselves; the sweep is not part of it.

## Continuous integration

`.github/workflows/ci.yml` runs on every pull request and on pushes to `main`:

```sh
npm ci
npm test                  # both suites
npm run redirects:check   # public/_redirects still matches redirects.csv
npm run build             # + link validation and the three post-build assertions
npm run verify:redirects -- --dist dist
```

Node comes from `.nvmrc` **at the repo root**, which is also the file
Cloudflare Workers Builds reads — one pin, so CI cannot pass on a Node the
deploy will not use. Workers Builds reads it from its configured *Root
directory*, which is unset for this project and therefore the repo root; see
[Project settings](#project-settings) for what moving it would cost.

`npm run qa` is deliberately absent: the half of it worth gating needs a
browser, and CI has none — see [Page QA](#page-qa).

Most of the gating happens inside `npm run build`, because that is what
Cloudflare runs too: link validation, the stale-anchor audit, the `dist/_headers`
writer, and the assertion that no unoptimized image originals leaked into
`dist/_astro`. CI adds the unit suites and the two redirect gates around it.

`.github/workflows/verify-preview.yml` covers what only a real deployment can
answer — see [Verifying a deployment](#verifying-a-deployment).

## Still to do

**Some of this expires.** Everything that needs an answer from the live
GitBook site — the alias probe, the Search Console export, the `.md` URL
spelling, the page baseline — is impossible the moment that space is
decommissioned. Those items are collected as
[group 1 of the pre-cutover checklist](#group-1--while-gitbook-is-still-live),
and they are the reason the checklist comes before the cutover procedure rather
than alongside it.

- **The redirect inventory has no crawl behind it.** It is built from
  GitBook's sitemap, the alias and history probes, and the Search Console
  export (all of which have landed — see
  [group 1](#group-1--while-gitbook-is-still-live)). A URL in none of those
  sources would surface only in [the 404 watch](#watching-for-404s).
- **No WYSIWYG editor.** Starlight pairs with git-backed CMSes such as
  [Keystatic](https://keystatic.com/) or [TinaCMS](https://tina.io/); neither
  is wired up.
- **Analytics is unverified.** The plan is Cloudflare's automatic injection,
  which can only be checked once `docs.kiln.app` serves this site — see
  [Analytics](#analytics).
- **Production has not served this site yet.** A Workers preview has —
  `_redirects`, the `.md` endpoints and the trailing-slash statuses were
  observed there — but the `docs.kiln.app` custom domain is attached only at
  cutover. See
  [Deploying to Cloudflare Workers](#deploying-to-cloudflare-workers).
- **The GitBook converter is still here, and is meant to be deleted.**
  Reconciliation is up to date as of `origin/main` `2e4a884` — no GitBook page
  is outstanding — but `scripts/gitbook_to_starlight.py` and
  `scripts/test_gitbook_to_starlight.py` are kept deliberately, because GitBook
  is still live and an edit made there before decommissioning would need them.
  It has already happened once: 15 commits landed on `main` after the first
  reconciliation declared there would be no more, and this tool is what brought
  them across. **Deleting them is the last step of
  the project**, and it is gated on step 8 of the cutover, not on anything
  here — see [The GitBook converter](#the-gitbook-converter).
- **The live-site baseline was never captured.** Egress to the live docs site
  is blocked from this environment — `docs.kiln.app` now, `docs.kiln.tech` when
  phase 1 tried — so no page has been diffed — in text or in a
  screenshot — against the GitBook original. The mechanical sweep in
  [Page QA](#page-qa) reduces what such a diff has to find; it does not replace
  it, and it cannot see content GitBook rendered that the markdown never
  contained.
- **2 anchors are still broken**, inherited from GitBook and excused from link
  validation until someone writes the missing sections —
  `#option-3-combining-git-and-shared-drives` in `docs/collaboration/index.md`
  and `#set-up-a-data-guide` in
  `docs/synthetic-data-generation/generating-synthetic-data.md`. See
  [Link validation](#link-validation). The other 22 were repaired.
- **`docs/evals-and-specs/openenv.md` is a placeholder, and its original was
  never in git.** The page exists in GitBook (in the live sitemap, `lastmod`
  2026-11-23) and in no branch of this repo — it was authored in GitBook's
  editor and never synced, so it would have 404ed after cutover and its content
  would have been lost. It was added from text supplied by hand: a "coming
  soon" line and a link to Kiln's Synthetic Worlds page. Two things follow.
  Its real content, if GitBook ever had more than this, is only available while
  GitBook is live. And the way it was found — diffing the live sitemap against
  the built output — is worth repeating before decommission, because nothing
  else in this repo can detect a page that exists only upstream.

## Troubleshooting

**`npm run dev` fails intermittently** with
`Class extends value undefined is not a constructor or null`, or similar
module errors pointing inside `node_modules/astro/`, while `npm run build`
works. The code is fine; the install is being modified underneath the dev
server.

The usual cause is a file-syncing client (Dropbox, iCloud Drive, OneDrive,
Google Drive) rewriting files under `node_modules` while Vite reads them. The
dev server imports modules lazily, one request at a time, so it sees whatever
half-synced state exists at that moment — which is why it fails sometimes and
not others. `astro build` reads everything in a single pass up front and
usually survives.

First reinstall from the lockfile:

```sh
cd site
rm -rf node_modules
npm ci
```

If it recurs, exclude the build directories from syncing. On macOS Dropbox:

```sh
xattr -w com.dropbox.ignored 1 site/node_modules
xattr -w com.dropbox.ignored 1 site/dist
xattr -w com.dropbox.ignored 1 site/.astro
```

Moving the checkout outside the synced folder entirely also works, and is the
more reliable option.

Meanwhile, `npm run serve` builds and serves the static output in one step and
does not depend on the dev server.

**`Could not find requested image`** at build time means a markdown image path
does not resolve. Check the number of `../` segments and check the filename for
spaces — see [Images](#images).

## Deploying to Cloudflare Workers

`npm run build` emits a fully static `site/dist`. There is no server, no
database and no external search service — Pagefind is built at build time — so
deployment is "upload a directory", plus three text files Cloudflare reads out
of it: `_redirects`, `_headers` and `404.html`.

**This site deploys to Cloudflare Workers with static assets, not to Cloudflare
Pages.** Cloudflare is folding Pages into Workers, and the project was created
as a Worker. Three consequences run through the rest of this section, because
they are the places where Workers is not Pages:

- **`wrangler.jsonc` at the repo root is the deployment config**, and it is
  committed. Pages had no committed config beyond `pages_build_output_dir`;
  Workers reads `assets.directory`, `not_found_handling` and `html_handling`
  from this file. Build *settings* — the build command, the deploy and preview
  commands, the Root directory, build variables — are **dashboard/API only**
  and cannot be committed. See [Project settings](#project-settings).
- **There is no GitHub Deployment and no `deployment_status` event.** Workers
  Builds' GitHub integration gives a pull request comment listing the Preview
  URLs, and a check run. Nothing else. So deployment verification is a manual
  workflow dispatch — see
  [Verifying a deployment](#verifying-a-deployment).
- **A custom domain on Workers requires the zone's nameservers to be on
  Cloudflare**, and cannot be attached from the dashboard over an existing
  `CNAME`. Both matter at cutover, because `docs.kiln.app` is a live `CNAME` to
  GitBook today — see [Cutover](#cutover) step 4.

`_redirects` and `_headers` are supported natively, with the same file format
Pages used. The Workers limits are in [Redirects](#redirects); they are not the
Pages numbers.

**No `.assetsignore`.** The migration guide calls for one because Pages
excluded `node_modules`, `.DS_Store` and `.git` from an upload automatically
and Workers does not. It does not apply here: `assets.directory` is
`./site/dist`, which is Astro's build output and nothing else — it is
`.gitignore`d, nothing installs into it, and `npm run build` writes it from
scratch. Add one if that ever stops being true, i.e. if the assets directory is
ever pointed at a directory a human also works in.

**Every command in this section runs from `site/`, not the repo root**, against
an installed tree:

```sh
cd site
npm ci
```

Nothing below repeats it. Where a command has to run from somewhere else, it
says so.

Read [Before cutover](#before-cutover-things-only-a-human-can-do) before
[Cutover](#cutover). Part of it is only answerable while GitBook is still
serving `docs.kiln.app`, and stops being answerable forever the moment that
space is deleted.

### Before cutover: things only a human can do

None of these can be done from a sandbox. They are ordered so that each one is
possible when you reach it: the expiring ones first, then the Worker's
settings, then everything that needs the deployment to work.

#### Group 1 — while GitBook is still live

**Everything in this group is a question only the live `docs.kiln.app` can
answer, and deleting the GitBook space destroys the answer permanently.** None
of it depends on the Worker or on DNS, so do it *now*, even if cutover
is weeks away. Doing it early is also what makes the redirect map right *at*
cutover rather than patched afterwards.

Save raw output — into `ref/`, an issue, anywhere durable. A remembered answer
is not evidence, and this is the one part of the migration that cannot be
redone.

- [x] **Probe the `.md` URL spelling — done 2026-12-01.** Live GitBook
      answered `/docs/quickstart.md` with `200 text/markdown; charset=utf-8`,
      so our endpoints use GitBook's own spelling. GitBook also sent
      `X-Robots-Tag: noindex` on it; we deliberately do not, so the markdown
      copies can be indexed (see `MARKDOWN_HEADERS` in
      `scripts/build_integrations.mjs`).

- [x] **Probe the `alias-generated` rows — done 2026-12-01.** Run against
      live GitBook (with `ref/probe_gitbook_redirects.sh`, which also probed
      30 historical URLs mined from git history; raw output in
      `ref/gitbook_probe_2026-12-01.tsv`, including the 9 history URLs that
      answered 404 and so have no row). Result: **only 3 of the 16 flat
      aliases exist** (`/docs/fine-tuning-guide`,
      `/docs/guide-train-a-reasoning-model`, `/docs/evaluations`), and all 3
      were pages' former URLs rather than a general GitBook alias feature.
      Those 6 rows are promoted to `alias`; the other 13 aliases (26 rows) are
      deleted and listed in `ref/alias_exclusions.txt`. The same run confirmed
      21 historical URLs, now `manual` rows in `redirects.csv` (42 with both
      slash forms).

      To re-check any `alias-generated` rows that appear later, this loop asks
      the live site about each slashless form. (The site-root form,
      `/fine-tuning-guide`, was probed too and answered 404, so no second
      alias family exists.)

      ```sh
      awk -F, '$4=="alias-generated" && $1 !~ /\/$/ {print $1}' redirects.csv \
      | while read -r path; do
          printf '%s %s\n' "$path" \
            "$(curl -sS -o /dev/null -w '%{http_code} %{redirect_url}' \
                 "https://docs.kiln.app$path")"
        done | tee ref/alias_probe.txt
      ```

      **Keep the `redirect_url`.** A `301` proves the alias existed; it does
      not say where GitBook *sent* it, and promoting a row to `alias` freezes
      our inferred destination as confirmed fact. If the `Location` disagrees
      with the row's `new_path`, the row is wrong rather than confirmed. This
      is the one field you cannot go back for.

      **What the probe is really for.** A generated row that GitBook never
      served is dead weight, not a bug — the generator already refuses to
      create an alias that would shadow a real page, so an unused one costs
      nothing. The risk runs the other way: aliases the pattern *failed* to
      generate are live URLs with no redirect, and they are what a 404 spike is
      made of. So the 404s in that output are hygiene; the reason to run it is
      to find out whether the pattern is right at all. Also try the shape phase
      4 flagged and could not settle — an alias at the site root rather than
      under `/docs`:

      ```sh
      curl -sS -o /dev/null -w '%{http_code}\n' https://docs.kiln.app/fine-tuning-guide
      ```

      A 200 there means a whole second family of live URLs is missing from the
      inventory, and `_alias_rows` in `scripts/build_redirects.py` needs one
      more generated form. Settle up per
      [Adding to the inventory](#adding-to-the-inventory).

- [x] **Export Search Console's indexed pages — done 2026-12-01.** The export
      held 41 docs URLs (on `docs.kiln.tech`), every one a current page already
      covered by a sitemap row, so it added no rows. Kept, filtered to the
      docs, as `ref/gsc_indexed_docs_2026-12-01.csv`. The original instructions
      follow, for a later re-export: Search Console → Indexing →
      Pages → *All submitted pages* → Export. **This is the only source for
      historical URLs that have already dropped out of GitBook's sitemap**, and
      it is the source the inventory has never had. Nothing in this repo or in
      a crawl can reconstruct it. Merge each URL not already in `redirects.csv`
      as a `gsc` row per
      [Adding to the inventory](#adding-to-the-inventory).

      Do this even if you plan to watch Search Console after cutover anyway:
      the export tells you the gaps *before* users find them, and the export
      does not survive the property being reworked around a new site.

- [ ] **Capture the page baseline, if it is ever going to be captured.**
      `specs/projects/gitbook-to-starlight-migration/phase_plans/phase_1.md` is
      a self-contained brief for it: rendered text and a full-page screenshot
      of every page (46 when it was written, 48 now). It never ran, because this environment cannot reach
      the live docs site (`docs.kiln.tech` at the time, `docs.kiln.app` now).
      Page QA has been done without it — see
      [Page QA](#page-qa) — and the migration is not blocking on it, but it is
      the only thing that can ever answer "did this page lose something GitBook
      rendered that the markdown never contained". After decommission, that
      question is permanently unanswerable.

#### Group 2 — set up the deployment

The Worker itself exists. What is left is the settings that cannot be
committed, and one confirmation.

- [ ] **Check the Worker's build settings against
      [Project settings](#project-settings).** The project was created already;
      the point of this item is that the build command, the deploy and preview
      commands and the Root directory are dashboard-only, so nothing in git
      proves they are right. The Root directory coupling is the one that bites:
      get it wrong and the build fails looking for `wrangler.jsonc`.
- [ ] **Enable Preview Builds**, in **Settings → Build → Branch control →
      Enable Preview Builds**. Without it, non-production branches do not get a
      Preview URL and there is nothing for
      [Verifying a deployment](#verifying-a-deployment) to check.

      Two traps here. A project connected to Git **before** Worker Previews
      existed needs a one-time switch in Settings → Builds, and **it is
      irreversible** — read the dashboard's own wording before clicking.
      And the PR comment says "No Preview URL" rather than failing if Wrangler
      is older than **4.135.0** or if no host is enabled, so make sure the
      Worker has either `workers.dev` or a custom domain turned on.
- [ ] **Set the Cloudflare Web Analytics token** while you are in the
      dashboard. Create a Web Analytics site for `docs.kiln.app`, then set
      `CLOUDFLARE_ANALYTICS_TOKEN` as a build variable under **Settings → Build
      → Variables and Secrets**. Without it the site deploys with no analytics
      at all — see [Analytics](#analytics).
- [ ] **Confirm the first build produced a PR comment and a check run**, and
      that the comment carries a Preview URL.

      This is the Workers replacement for an item that used to read "confirm
      `deployment_status` fired". It does not fire, and cannot: **Workers
      Builds does not create GitHub Deployments.** Its GitHub integration
      produces exactly two artifacts — a pull request comment listing the
      Preview URLs, and a check run — so those are what to look at. The dead
      trigger has been removed from
      `.github/workflows/verify-preview.yml`; the workflow is manual now, by
      design, and the reasoning is in a comment at the top of that file.

      What to look for, on the first pull request after the Worker is
      connected:

      - **A pull request comment from Cloudflare** with a Preview URL in it. If
        it says "No Preview URL", the cause is one of the two in the Preview
        Builds item above (Wrangler below 4.135.0, or no host enabled) — not
        anything in this repo.
      - **A check run** for the build on the PR's checks list.
      - **No comment and no check run at all**: the GitHub integration is not
        connected. Re-authorize it in the dashboard. Nothing in this repo will
        fix it.

      Then run the verification by hand against the Preview URL from that
      comment — see [Verifying a deployment](#verifying-a-deployment). Expect
      301 at the slashless paths: a preview already showed 301 with the rule
      and 307 without it, which settled the open question in
      `specs/projects/gitbook-to-starlight-migration/phase_plans/phase_4.md`.

#### Group 3 — before the site becomes the public one

- [ ] **Read the three descriptions nobody at Kiln wrote.**
      `docs/structured-data-json.md` and `docs/keyboard-shortcuts.md` had none
      in GitBook, and `docs/evals-and-specs/openenv.md` was added by hand with
      a placeholder, so the copy in them is ours. Thirty seconds each.
- [ ] ~~**Check the static-redirect rule cap against current Cloudflare
      docs.**~~ **Done, from the docs rather than the account.** Workers allows
      **2,000 static redirects plus 100 dynamic ones**, 2,100 in total, at
      1,000 characters per line. `MAX_RULES` in `scripts/build_redirects.py` is
      2,000, which matches; we emit 105 static rules and no dynamic ones. The
      `_headers` cap was *not* confirmed for Workers — see
      [Machine-readable output](#machine-readable-output) — but the build's own
      guard stops at 90 and the corpus needs 47.
- [ ] **Write down the DNS record `docs.kiln.app` has today** — type, name,
      target, proxy status, TTL — verbatim, somewhere you will still have it in
      a hurry. It is the only thing that gets you back to GitBook, and once
      Cloudflare has replaced it the previous value is not shown anywhere. See
      [If it goes wrong](#if-it-goes-wrong-rolling-back).
- [ ] **Lower that record's TTL to 60 seconds, at least a day before cutover.**
      TTL is what bounds how long a rollback takes to reach people who have
      already resolved the name. Lowering it after you have a problem does
      nothing — resolvers are already holding the old value for the old TTL.
      A record proxied through Cloudflare (orange cloud) has an effectively
      short TTL already; an unproxied record inherits whatever it was set to,
      which is commonly an hour or more.

Then work through [Cutover](#cutover), which is the ordered procedure rather
than a checklist. One thing to know before you start it: the sitemap to submit
to Search Console is **`https://docs.kiln.app/sitemap-index.xml`**, not
`/sitemap.xml` — that one is a redirect kept for the URL Search Console already
has on file.

### Project settings

Split in two, and the split matters: **what is committed** is in
`wrangler.jsonc`; **what is dashboard-only** is in the Worker's settings.
Cloudflare is explicit that "neither Wrangler configuration nor
`cloudflare.config.ts` stores Workers Builds settings", so the table below
cannot be moved into the repo.

#### Committed: `wrangler.jsonc` at the repo root

```jsonc
{
  "name": "kiln-docs",
  "compatibility_date": "2026-12-01",
  "assets": {
    "directory": "./site/dist",
    "not_found_handling": "404-page",
    "html_handling": "auto-trailing-slash"
  },
  "previews": {},
  "preview_urls": true
}
```

- **`name` must match the Worker's name in the dashboard.** If it does not, the
  build fails. This is the first thing to check against a build that fails
  before it runs the build command.
- **`not_found_handling: "404-page"` has to be explicit.** Pages inferred it
  from the presence of `404.html`; Workers does not. Without it a URL with no
  asset gets Workers' default rather than `site/dist/404.html`.
- **`html_handling: "auto-trailing-slash"`** matches `trailingSlash: 'always'`
  and `build.format: 'directory'` in `astro.config.mjs` — every page is
  `path/index.html`. See [Trailing slashes](#trailing-slashes).
- **`previews: {}` plus `preview_urls: true`** is the pairing the Pages
  migration guide gives for preview URLs. The dashboard switch in
  [group 2](#group-2--set-up-the-deployment) is the other half.
- **No `routes`.** The production custom domain is attached during
  [Cutover](#cutover), deliberately not committed — committing it would move
  `docs.kiln.app` off GitBook the moment a production build ran.

#### Dashboard-only: the Worker's build settings

| Setting | Value |
| --- | --- |
| Build command | `cd site && npm ci && npm run build` |
| Deploy command | `npx wrangler deploy` *(production branch)* |
| Preview command | `npx wrangler preview` *(every other branch)* |
| Root directory | *(leave unset — the repo root)* |
| Node version | From `.nvmrc` at the repo root. `NODE_VERSION` as a build variable is the documented alternative, and a belt-and-braces fallback if the pin is ever not honoured. |
| Build variables | `CLOUDFLARE_ANALYTICS_TOKEN` — see [Analytics](#analytics). |
| Branch control | Preview Builds **enabled** — see [group 2](#group-2--set-up-the-deployment). |

The deploy and preview commands coexist in one project: the production branch
runs the deploy command, every other branch runs the preview command. There is
no second project for previews.

#### Root directory is coupled to three files, and this is the arrangement that works

**Root directory is where Workers Builds looks for `wrangler.jsonc`, for
`.nvmrc`/`.node-version`, and for `package.json`'s `packageManager` field.**
It is also where the build command runs. So the setting is not a cosmetic
path — it moves three lookups at once, and the two coherent arrangements are:

| Root directory | `wrangler.jsonc` | `assets.directory` | `.nvmrc` | Build command |
| --- | --- | --- | --- | --- |
| **unset — what we use** | repo root | `./site/dist` | repo root | `cd site && npm ci && npm run build` |
| `site` | `site/wrangler.jsonc` | `./dist` | **`site/.nvmrc`** | `npm ci && npm run build` |

**The unset arrangement is the supported one here.** It is what the repo is
laid out for and what has been seen to build. Nothing about it is a workaround:
the repo root is also where CI reads `.nvmrc` from, so there is one Node pin
for the deploy and for `ci.yml`.

**If anyone ever sets Root directory to `site`, all three have to move
together.** `wrangler.jsonc` into `site/` with `assets.directory` changed to
`./dist`, `.nvmrc` into `site/` — a repo-root one stops being read, which is
the half that is easy to miss, because the build does not fail, it quietly
builds on the image's default Node — and the `cd site` dropped from the build
command. `ci.yml`'s `node-version-file` would need the same move. **Do not mix
the two rows.**

Astro 7 needs Node ≥ 22.12 (`site/package.json` `engines`). The build image's
default is 24.22.1, with 22.23.4 and 24.22.1 preinstalled, so a pin that is not
being read still builds — which is exactly why the `.nvmrc` location is worth
getting right rather than inferring from a green build.

The build needs **no Python**. `public/_redirects` is committed rather than
generated at deploy time, so the rules that ship are the rules reviewable in
git, and `npm run redirects:check` in CI is what keeps the two in step.

#### Build variables Pages had and Workers does not

If anything ever reaches for Cloudflare's own build-time variables: they are
renamed, and one is gone. `CF_PAGES` → `WORKERS_CI`, `CF_PAGES_BRANCH` →
`WORKERS_CI_BRANCH`, `CF_PAGES_COMMIT_SHA` → `WORKERS_CI_COMMIT_SHA`, and
**`CF_PAGES_URL` has no Workers equivalent at all** — there is no build-time
variable that tells the build its own deployment URL.

Nothing in this repo's own sources, scripts, config or workflows reads any of
them today — only `node_modules/ci-info`'s vendor list mentions `CF_PAGES`, and
that is a lookup table, not a dependency on the variable — so the retarget
needed no change for this. It is recorded because
"inject the preview URL at build time" is an obvious-looking idea that Workers
cannot do, and the alternative is the manual dispatch in
[Verifying a deployment](#verifying-a-deployment).

### The pre-cutover check

One command that runs everything this repo can prove without a deployment. Run
it on the commit you are about to cut over from. **This is the one block that
starts at the repo root** — it carries its own `cd site`, so it can be pasted
into a fresh shell:

```sh
cd site && npm ci \
  && npm test \
  && npm run redirects:check \
  && npm run build \
  && npm run verify:redirects -- --dist dist \
  && npm run qa \
  && echo "PRE-CUTOVER CHECKS PASSED"
```

`&&` throughout on purpose: the first failure stops the chain, so a green
`PRE-CUTOVER CHECKS PASSED` is the only way to see that line. What each link
proves:

| Step | What a pass means |
| --- | --- |
| `npm test` | The Python and JS suites: chain-flattening, duplicate detection, the redirect verifier's own logic, the QA detectors. |
| `npm run redirects:check` | `public/_redirects` still matches `redirects.csv` — nobody hand-edited one without the other. |
| `npm run build` | Builds, **and** every internal link resolves, the stale-anchor list is current, `dist/_headers` was written, and no unoptimized image original leaked into `dist/_astro`. |
| `npm run verify:redirects -- --dist dist` | All 201 paths resolve when the rules in `dist/_redirects` are applied — offline, so this is about the rules, not the host. |
| `npm run qa` | No residual GitBook markup in the content sources. |

This is the set CI runs on every PR, in the same order, **plus `npm run qa`** —
which CI does not run in either half, because the part worth gating needs a
browser and CI has none (see [Page QA](#page-qa)). Add the browser half by
hand; it is the one worth having before a launch:

```sh
npm install --no-save playwright && npx playwright install chromium
npm run qa -- --browser
```

Both commands, from `site/`, and in that order — see [Page QA](#page-qa) for
why the second one alone is not enough. `--no-save` keeps Playwright out of
`package.json` and out of `package-lock.json`, so this leaves the repo clean.

**Nothing above touches a deployment.** The checks that need the real host are
[Verifying a deployment](#verifying-a-deployment), and they are the ones that
gate the DNS move.

### Verifying a deployment

Everything CI can prove offline, it already has. What is left needs the real
host: whether Workers applies `_redirects`, whether it honours `_headers`, and
whether `html_handling` normalisation or a `_redirects` rule reaches a
slashless path first.

#### Where the preview URL comes from

Workers Builds comments on the pull request with the Preview URLs, and writes a
check run. **Those two are the whole of its GitHub integration** — it creates
no GitHub Deployment, so there is no `deployment_status` event and nothing in
GitHub Actions starts by itself when a preview goes up. Read the URL off the
comment.

Two shapes, and the difference matters when a push may land mid-check:

| Shape | What it points at |
| --- | --- |
| `https://<preview-name>-kiln-docs.<subdomain>.workers.dev` | Always the **latest** deployment for that preview. |
| `https://<deployment-id>-kiln-docs.<subdomain>.workers.dev` | Pinned to **one** deployment. Prefer this one for verification. |

**How `<preview-name>` derives from a branch name is not documented.** One
observed data point, from this branch's own preview: `claude/spec-implement-3iykb2`
became `claude-spec-implement-3iykb2` — the `/` became `-` — giving
`claude-spec-implement-3iykb2-kiln-docs.scosman.workers.dev`. **That is one
branch name, not a rule**: it says nothing about length limits, truncation,
case folding or any other character. So do not construct either URL by hand;
copy it from the PR comment.

#### Running the checks

`.github/workflows/verify-preview.yml` runs the three host-side checks — the
redirect verifier without `--dist`, so the *server* has to do the redirecting;
the `Content-Type` on a `.md` endpoint; and the status a slashless path answers
with. **It is manual only**, because the automatic trigger it used to carry
depended on Pages creating GitHub Deployments:

> Actions → **Verify deployment** → Run workflow → paste the URL

**Run it from the branch that produced the deployment.** The URL is checked
against the `redirects.csv` in whatever ref you dispatch from — dispatching
from `main` against a PR's preview compares one commit's inventory with another
commit's site, and any disagreement is reported as a redirect failure. There is
no automatic path with no such trap any more; the dispatch ref *is* the
inventory, so choose it deliberately.

Or run the same checks locally, from `site/`, with `URL` set to the deployment
you are checking — a `*.workers.dev` preview, or `https://docs.kiln.app` once
DNS has moved:

```sh
URL=https://<deployment-id>-kiln-docs.<subdomain>.workers.dev

npm run verify:redirects -- --base-url "$URL"
curl -sS -o /dev/null -w '%{content_type}\n' "$URL/docs/quickstart.md"  # want: text/markdown
curl -sS -o /dev/null -w '%{http_code}\n'    "$URL/docs/quickstart"     # want: 301
```

No `--dist` on the verifier, deliberately: the server has to do the redirecting
for this run to say anything the offline check has not already said.

**That last one wants a 301, and only a 301.** On a real Workers preview our
`_redirects` rule runs before `html_handling` normalisation, so a slashless
legacy URL answers the 301 the CSV asks for — see
[`_redirects` runs before `html_handling`](#_redirects-runs-before-html_handling-so-the-slashless-rules-are-load-bearing).
What each other answer would mean:

| Status | Meaning |
| --- | --- |
| **301** | Our rule ran. What we expect, and what transfers ranking. |
| **302** | Our rule ran, during a deliberate [302 launch window](#if-it-goes-wrong-rolling-back). Fine *if* that window is open; otherwise check `redirects.csv`'s `status` column. |
| **307** | **Our rule did not apply** — `html_handling` normalisation answered instead. The URL still resolves, so nothing looks broken, but the redirect is temporary and passes no ranking. Check `dist/_redirects` shipped. |
| **200** | A surprise, and a contradiction of documented behaviour: Workers says "redirects are always followed, regardless of whether or not an asset matches the incoming request". It would mean Cloudflare is serving the page at a URL that disagrees with its own canonical tag. The verifier fails on it too. |

The first real deployment is still the thing that confirms the ordering on the
edge rather than in the local runtime, so **write the status down** either way.

The browser sweep is worth pointing at a deployment too. `--base-url` needs
`--browser`; on its own it is refused rather than quietly ignored, because
"no findings" for a site nothing requested is the worst possible cutover
result:

```sh
npm run build                                   # the page list comes from dist
npm run qa -- --browser --base-url "$URL"
```

Also worth an eye on the first preview, none of which is automated:

- the 404 page, by requesting a path that does not exist
- search, which is a separate Pagefind bundle
- the OG image, via any card-preview debugger

### Cutover

The order matters. Everything before step 4 is reversible by doing nothing;
from step 4 on, see [If it goes wrong](#if-it-goes-wrong-rolling-back).

1. **Finish [Before cutover](#before-cutover-things-only-a-human-can-do).**
   Group 1 especially — after step 8 those answers no longer exist, and group 1
   is what makes the redirect map right rather than patched.
2. **Run [the pre-cutover check](#the-pre-cutover-check)** on the commit you
   are cutting over from. It must end with `PRE-CUTOVER CHECKS PASSED`.
3. **Deploy to preview and verify it**, per
   [Verifying a deployment](#verifying-a-deployment). Do not skip the manual
   look at the 404 page and search.
4. **Attach `docs.kiln.app` to the Worker as a Custom Domain**, and let it
   issue the certificate. **Read all of this step before starting it** — on
   Workers it is not the same action it was on Pages.

   **Check the nameservers first, because this step is impossible without
   them.** Cloudflare: "unlike Pages, Workers does not support any domain whose
   nameservers are not managed by Cloudflare." Pages would hand you a `CNAME`
   to set at an external DNS provider; **Workers will not**. So if `kiln.app`'s
   nameservers are somewhere other than Cloudflare, moving them is a
   prerequisite to this step and a separate piece of work with its own
   rollback — stop here and do that first. There is no external-DNS path to
   fall back on.

   **Use Wrangler, not the dashboard, for this hostname.** The dashboard path
   is Workers & Pages → the Worker → Domains → Custom Domains and Routes →
   **+ Add Domain**, and it is the right path for a fresh hostname. It will not
   work for this one: **the dashboard refuses to add a Custom Domain on a
   hostname that already has a `CNAME` record, and `docs.kiln.app` is a live
   `CNAME` to GitBook.** Wrangler can replace the existing record; the
   dashboard cannot. So add it to `wrangler.jsonc` and deploy:

   ```jsonc
   "routes": [{ "pattern": "docs.kiln.app", "custom_domain": true }]
   ```

   This is the one thing in `wrangler.jsonc` that is deliberately **not
   committed ahead of time** — committing it would move `docs.kiln.app` off
   GitBook the moment any production build ran, which is this step happening by
   accident at a time nobody chose. Commit it as part of cutover, when you mean
   it.

   Custom Domains do their own DNS and certificate management, so replacing the
   GitBook record is Cloudflare's doing rather than a second action of yours —
   **which is why you wrote that record down first.** It is not shown anywhere
   afterwards.

   **Give the certificate fifteen minutes before concluding anything.** A TLS
   error or a Cloudflare error page in the first few minutes after a custom
   domain is added is normal and resolves itself. Rolling back on it wastes the
   window and teaches you nothing.
5. **Re-run the verification against production**, before telling anyone:

   ```sh
   npm run verify:redirects -- --base-url https://docs.kiln.app
   npm run qa -- --browser --base-url https://docs.kiln.app
   ```

   No `--dist`. A rule that worked on `*.workers.dev` and not on the custom
   domain would be a surprise, but this is a two-minute check and it is the
   last point at which a rollback is cheap.

   The `npm ci` in step 2 removed any `--no-save` Playwright, so the second
   line needs `npm install --no-save playwright && npx playwright install
   chromium` again first — see [The pre-cutover check](#the-pre-cutover-check).
   The redirect verifier is the one that gates the cutover; the sweep is the
   one that reads the pages.
6. **Submit `https://docs.kiln.app/sitemap-index.xml`** to Search Console,
   then watch it — see [Watching for 404s](#watching-for-404s).
7. **Confirm analytics is receiving data** before assuming the token is right.
   Cloudflare Web Analytics, not Search Console; give it an hour and a few real
   page views.
8. **Keep GitBook running until all of the above is settled**, and until the
   404 watch has been quiet for a full Search Console reporting cycle — see
   [Watching for 404s](#watching-for-404s) for what "quiet" means. Only then
   decommission the space and cancel the subscription.

   **Once you have, delete the converter.** `scripts/gitbook_to_starlight.py`
   and `scripts/test_gitbook_to_starlight.py` are still in the repo only
   because GitBook was still editable; this step is the moment that stops being
   true, and nothing else in the repo depends on them. See
   [The GitBook converter](#the-gitbook-converter). It is the last piece of
   migration machinery left, and this is the step that is supposed to remove
   it — if it is skipped here, it will not come up again.

   **This is the irreversible step in the whole project.** It ends the rollback
   option, and it destroys every group 1 answer. Nothing else here is worth
   hurrying to reach it; the subscription is cheaper than the evidence.

### If it goes wrong: rolling back

Rollback is putting the old DNS record back. It works because step 8 has not
happened — GitBook is still serving, and the only thing that changed is where
the name points.

1. **Detach `docs.kiln.app` from the Worker first**, so Cloudflare stops
   claiming the hostname: remove the `routes` entry from `wrangler.jsonc` and
   deploy, or remove the Custom Domain in Workers & Pages → the Worker →
   Domains → Custom Domains and Routes. Doing this before touching DNS is
   deliberate: with the domain still attached, Cloudflare may re-assert its own
   record, and a rollback that appears not to take is the worst thing to be
   debugging at that moment. **Unconfirmed against a real deployment** — if it
   turns out the custom domain must go second, the order here is the thing to
   fix.
2. **Restore the DNS record you wrote down** in group 3. If Cloudflare replaced
   it when you attached the Custom Domain, delete the record Cloudflare wrote
   and recreate the original.
3. **Wait out the TTL.** This is the 60 seconds you set a day ahead, not the
   hour it may have been before.
4. Confirm with a resolver you have not used yet — `curl -sSI
   https://docs.kiln.app/docs/quickstart` from a machine that has not visited
   today, or `dig +short docs.kiln.app @1.1.1.1`.

**What rollback does not undo: the 301s already served.** A browser that
followed one caches it, often until its cache is cleared, and will keep
rewriting that URL after the name points back at GitBook. The blast radius is
whoever visited during the window, so a short window is the mitigation.

If you want that risk gone rather than bounded, the functional spec allows
serving **302** for launch week and flipping to 301 once the site is settled.
The mechanics: change the `status` column in `redirects.csv` from `301` to
`302`, `npm run redirects`, redeploy, and pass `--allow-temporary` to the
verifier — without it, a temporary redirect is reported as a failure, which is
the correct default and exactly wrong during a deliberate 302 window. Flipping
back to 301 is a tracked follow-up, not an optional one: 302s do not pass
ranking signals on.

**While a 302 window is open, `--refresh-csv` closes it.** The refresh
rebuilds every generated row from `ref/` — `sitemap`, `alias-generated`,
`structural` and `md-endpoint`, which today is 94 of the 153 — and writes
them back at their default `301`. The other 59 (53 `manual`, 6 `alias`) keep
whatever status they are given, so a 302 window has to be closed on them by hand. Verified: a
CSV with all generated rows at `302` comes out of a refresh with them all at
`301`. So running
[the 404 fix](#watching-for-404s), whose step 2 is a refresh, reverts the whole
map to permanent redirects. It is loud about it (a `changed` line per
row), but it is easy to scroll past when you are chasing a 404. Re-apply the
`302` after any refresh taken during the window.

**When to roll back, and when not to.** Roll back for: the site not serving at
all past the certificate window, or `verify:redirects` failing broadly against
production — dozens of paths, which means `_redirects` is not being applied
rather than that the inventory has a gap. Do not roll back for: a handful of
404s on paths nobody predicted (that is [the 404
watch](#watching-for-404s), and the fix ships forward in minutes), a missing
analytics beacon, or a rendering complaint on one page.

### Watching for 404s

The redirect inventory is built from GitBook's sitemap, group 1's alias and
history probes, and the Search Console export, so the known gaps are closed and
this is confirmation. It is also the only instrument left for a URL none of
those sources knew — and a gap it finds is permanent, because the site that
could have explained it is gone.

**Where to look.** Search Console → Indexing → **Pages** → *Not found (404)*.
The Pages report lags two to three days, so the first two days showing nothing
is not evidence of anything. Watch it for two weeks, then check again at 28
days.

**What counts as a spike.** Not the hit count — this is a 47-page docs site,
and volumes are small enough that a raw count says nothing. Count **distinct
paths**, and read them, because the two shapes of failure need different
responses:

| What you see | What it means | What to do |
| --- | --- | --- |
| A handful of distinct 404 paths, none of them in `redirects.csv` | The inventory has a gap: a live GitBook URL nobody knew about. Most likely a flat alias the pattern did not generate, or a historical URL that had already left the sitemap and was only ever in the Search Console export. | Add rows and ship forward — below. |
| A 404 on a path that **is** in `redirects.csv` | Different problem, and a serious one: the rules are not being applied. `_redirects` did not ship, or Cloudflare is not reading it. | Run `npm run verify:redirects -- --base-url https://docs.kiln.app`. If it fails broadly, this is a rollback case, not an inventory case. |
| Nothing new for a full reporting cycle after the last fix | Quiet. This is the condition step 8 waits for. | Decommission GitBook. |

There is no acceptable floor above zero for the first row: every distinct path
is one real URL that used to work. But it is also not an emergency — a missing
redirect is a fix that ships in the time it takes to build.

**The fix.** Every gap is the same shape: a URL that should have been in the
inventory. From `site/`:

1. Add each one to `redirects.csv` as a row with `source` set to `gsc`, with
   the page it should land on as `new_path`.
2. `python3 scripts/build_redirects.py --refresh-csv`
3. Move the floor if the path count changed — the verifier's error message
   names the new number. See [The floor](#the-floor).
4. `npm run build && npm run verify:redirects -- --dist dist`, review the diff,
   ship it.

   **The build is not optional here.** `--refresh-csv` writes
   `public/_redirects`; only a build copies it to `dist/_redirects`, which is
   what the verifier reads. Skip it and the verifier applies the *old* rules
   and reports `nothing redirects it` against the row you just added correctly
   — the wrong diagnosis, arriving while you are responding to a live 404
   spike. On a fresh clone there is no `dist` at all and it dies with `ENOENT`.

Full detail, including the alias promote-and-exclude rules, is in
[Adding to the inventory](#adding-to-the-inventory).

**Why the inferred rows cannot cause this — and the one way that could
change.** A generated alias for a URL GitBook never served is a rule that never
fires, so generated alias rows can only fail by being *too few*. (None are
left: the 2026-12-01 probe promoted the 3 real ones and excluded the rest.) That
is why the response to a 404 spike is always to add rows, never to remove them.

The reason it holds is not that nothing links to those URLs. It is that
`_alias_rows` in `scripts/build_redirects.py` refuses to generate an alias that
would shadow something: it skips a path `page_exists()` matches, and skips a
leaf two nested pages both claim. Verified against the current data — no
`alias-generated` `old_path` collided with a built page, with another row's
`old_path`, or with any row's `new_path` (the probe has since settled every
such row, so the CSV holds none today).

**That guard runs at generation time, not at build time.** So a page added
later at a path an existing alias row already claims would be shadowed by the
redirect, silently: neither `redirects:check` nor the link validator compares
the two. If you add a page whose URL is a flattened form of a nested one, run
`python3 scripts/build_redirects.py --refresh-csv` and read what it reports.
