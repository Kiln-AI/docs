import { defineRouteMiddleware } from '@astrojs/starlight/route-data';

import { absolutizePageBody } from './lib/page-markdown';

/**
 * Make the theme's "Copy page" blob usable outside this site.
 *
 * `starlight-theme-black` builds that blob from `entry.body`, which carries the
 * repo-relative image paths the build needs (`../../../assets/foo.png`) and
 * nobody else can resolve. Rewriting `body` here fixes the blob and the
 * "Open in ChatGPT/Claude/v0" payloads without copying 130 lines of the theme's
 * `PageTitle` markup into this repo, where it would silently diverge on the
 * next theme upgrade.
 *
 * Safe because rendering does not read `body`: `render(entry)` uses the
 * precompiled `entry.rendered`. The rewrite is also idempotent, so it does not
 * matter if an entry is seen more than once.
 */
export const onRequest = defineRouteMiddleware(async (context) => {
	const route = context.locals.starlightRoute;

	// The "Kiln AI" site title at the top left is the brand link, so it goes to
	// the product homepage. The docs home is the "Docs" nav link instead (see
	// navLinks in astro.config.mjs). Set here rather than by overriding the
	// SiteTitle component, which starlight-theme-black already overrides and
	// whose NavBar it does not export.
	if (route) route.siteTitleHref = 'https://kiln.app';

	const entry = route?.entry;
	if (!entry?.body || !context.site) return;

	route.entry = { ...entry, body: await absolutizePageBody(entry.body, context.site.origin) };
});
