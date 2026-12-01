---
status: complete
---

# Implementation Plan: GitBook → Astro Starlight Migration

Ordered by dependency. Phases 1 and 2 come first because they must happen
while GitBook is still live; phase 9 must be last because it removes our
ability to convert anything else.

## The docs domain moved

`docs.kiln.tech` → `docs.kiln.app`. The redirect between the two is a
Cloudflare rule outside this repo and is already live; the paths did not
change, so no redirect row in `site/redirects.csv` is affected and none of
them crosses domains.

Spec text was updated **only where it is an instruction someone will act on**
— the cutover steps, the pre-cutover probes, the phase 1 brief, the
Search Console and analytics actions. Text that *records* something is left
naming `docs.kiln.tech` on purpose: the egress that was blocked at the time, a
measurement of what the build then emitted, a quotation of code as it then
read. Those are history, and rewriting them would make the record lie about
what was observed. Where such a line differs from today's code, today's code
is authoritative. `site/ref/legacy_sitemap.xml` is the same case and carries
its own note.

## Hosting moved from Cloudflare Pages to Cloudflare Workers

Cloudflare is folding Pages into Workers, so the site deploys as a Worker
serving static assets (root `wrangler.jsonc`, Workers Builds) rather than as a
Pages project. Nothing about the output changed: the same `dist/`, the same
`_redirects` and `_headers` files, the same 25 MiB per-file limit. One
behaviour was measured on a real Workers preview rather than inherited from
the Pages docs: without a rule, a slashless path gets a 307 from
`html_handling`, so the explicit slashless 301 rows are load-bearing.

Same rule as the domain move: instructions now say Workers; text that records
the original decision (the overview, the functional spec's goals, the phase 6
entry) is amended in place where it is a goal, and left alone where it is
history. `site/README.md` > "Deploying to Cloudflare Workers" is the operating
procedure.

## Where this stands

**Complete.** Phases 2-9 are done. The site is live on Cloudflare Workers at
`docs.kiln.app`, redirects were verified against production, the sitemap is
submitted to Search Console, GitBook is decommissioned, and the converter is
deleted. The one ongoing item is the 404 watch in `site/README.md` > "Watching
for 404s", which is monitoring rather than a phase.

Phase 1 stays unticked on purpose: it was never performed, and it expired when
GitBook was decommissioned. Phase 7 was completed against a mechanical sweep and
a visual QA pass instead — see `phase_plans/phase_7.md`.

## Phases

- [ ] **Phase 1: Capture the baseline.** Crawl the live GitBook site for the
  URL inventory, per-page rendered text, and full-page screenshots into
  `baseline/`. Add Search Console's indexed-page export for historical URLs.
  **Requires a session with real Chrome and public internet access** — cannot
  run in a network-restricted environment. Everything downstream depends on
  this, and it is impossible once GitBook is gone.

- [x] **Phase 2: Audit the transformer and its output.** Review
  `gitbook_to_starlight.py` against all 45 pages and fix conversion gaps before
  the output becomes hand-maintained. Add the `--out DIR` flag so later runs
  are non-destructive. Diff converted text against `baseline/pages/` to find
  systematic losses.

- [x] **Phase 3: Go Astro-native.** Run the transformer a final time, commit
  its output, and remove the gitignore rules for generated paths. **Unwire
  `npm run convert` from `npm run build` and `npm run dev`** — both call it
  today, so once `src/content/docs/` is committed the ordinary build would
  delete the hand-maintained content and regenerate it from `docs/`, which the
  functional spec forbids. `convert` stays as a standalone script for the phase
  9 reconciliation (and was removed in phase 9, once that reconciliation proved
  to be already complete). (Phase 2 added a backstop: the default run refuses when
  `src/content/docs/` is tracked in git. Unwiring is still the actual fix — the
  backstop only stops the build rather than letting it work.) Move referenced
  images into `src/assets/` and convert `<figure>` blocks per the architecture.
  Prune the ~73 unreferenced assets, including the two oversized videos. Delete
  the GitBook source tree (`docs/`, `developers/`, `README.md`, `SUMMARY.md`,
  `.gitbook/`) using `git mv` where paths map cleanly. Update `editLink` and
  rewrite `site/README.md` so it no longer describes a transform pipeline.
  **Keep the transformer itself.**

- [x] **Phase 4: Redirects.** Build `redirects.csv` from the phase 1 inventory
  plus the known flat-alias pattern. Implement `build_redirects.py` (with unit
  tests for chain-flattening and duplicate detection) and
  `verify_redirects.mjs`. Set `trailingSlash`/`build.format` explicitly.

- [x] **Phase 5: Feature parity.** `starlight-llms-txt` plus a visible link to
  it. Static OG image wired through `head`. Cloudflare Web Analytics. Confirm
  the 404 page is useful. Check whether GitBook's per-page `.md` URLs need
  redirect rules.

- [x] **Phase 6: CI and deployment.** GitHub Actions running build and
  `starlight-links-validator` on PRs. Cloudflare Pages project, building from
  `site/`, with preview deployments (retargeted to Cloudflare Workers since;
  see above). Run `verify_redirects.mjs` against the
  preview URL. Document the deploy and cutover process.

- [x] **Phase 7: Page-by-page QA.** Work through all 45 pages against the
  baseline text and screenshot diffs. Fix rendering and styling issues; every
  page must meet or exceed the GitBook version. Prioritise by what the diffs
  flag rather than reviewing all 45 by eye. Interactive polish of sidebar,
  header, and other chrome lands here.

- [x] **Phase 8: Cutover.** Point `docs.kiln.app` at the Cloudflare Worker. Verify
  redirects against production. Submit the new sitemap to Search Console and
  watch for 404 spikes. Keep GitBook running until the new site is confirmed
  good, then decommission it and cancel the subscription.

  **Done, by a human following the runbook in `site/README.md`:** production
  deploy on the Worker's custom domain, `verify:redirects` and the sitemap
  check passing against production, the sitemap submitted, GitBook
  decommissioned. The 404 watch continues. *Original note:* every action here
  needs credentials nobody in this session holds, and each is irreversible; egress to `docs.kiln.tech` is
  blocked besides. The phase instead produced the cutover runbook in
  `site/README.md` and verified locally everything that could be verified
  locally. A human runs it from there. The checkbox stays unticked until
  someone does. See `phase_plans/phase_8.md`.

- [x] **Phase 9: Reconcile late content, then remove the transformer.** Diff
  `origin/main` against the freeze commit `1dde281` for anything that landed
  after the freeze. Convert those pages with `--out` into a scratch directory
  and copy them in individually — never a destructive full re-run. Once
  reconciled, delete `gitbook_to_starlight.py`, the `npm run convert` wiring,
  and the remaining migration scripts.

  **Done.** The transformer and its tests were deleted once GitBook was
  decommissioned (cutover step 8); there was no `npm run convert` wiring left to
  remove, and the redirect tooling stays because the redirect map is permanent.
  *Earlier note, from when it was half done:* *Reconciliation is complete:* nothing landed on
  `origin/main` after the freeze that is not already here. Main was merged into
  this branch at `3e16f5a` before phase 3 converted, so PR #15's 8 files went
  through the audited transformer in the ordinary full conversion; `origin/main`
  `722d4cd` is that merge's own second parent and its GitBook sources are
  bit-identical to the ones this content was built from. No page needed copying
  in, so the `.mdx` merge hazard was never reached. *The transformer is not
  deleted*, because phase 8 is unperformed: GitBook is still live and still
  editable, and this is the only tool that can convert a further edit. Deleting
  it would also strand the recovery procedure, which needs today's copy at
  `HEAD` — the copy at `GITBOOK_TREE_COMMIT` is an older version whose output is
  wrong in ways nothing validates. The `npm run convert` wiring *was* removed:
  it could only invoke the destructive mode the backstop refuses. Delete
  `gitbook_to_starlight.py` and `test_gitbook_to_starlight.py` once phase 8
  decommissions GitBook; the checkbox stays unticked until then. See
  `phase_plans/phase_9.md`.
