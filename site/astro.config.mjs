// @ts-check
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightThemeBlack from 'starlight-theme-black';
import starlightLlmsTxt from 'starlight-llms-txt';
import starlightLinksValidator from 'starlight-links-validator';
import rehypeInlineImages from './scripts/rehype_inline_images.mjs';
import {
  markdownContentType,
  pagefindIgnoreMarkdownActions,
  mobileNavWithGroups,
  themeFonts,
  optimizedImagesOnly,
  staleAnchorsStillStale,
} from './scripts/build_integrations.mjs';
import {
  parseStaleAnchors,
  staleAnchorExclusion,
  STALE_ANCHORS_FILE,
} from './scripts/stale_anchors.mjs';

const SITE = 'https://docs.kiln.app';

/**
 * Cloudflare Web Analytics site token.
 *
 * Unset by design: the plan is Cloudflare's automatic injection, which adds the
 * beacon at the edge with no token in the site. This is the fallback if
 * injection turns out not to apply to the Worker: set `CLOUDFLARE_ANALYTICS_TOKEN`
 * as a build variable on the Worker (or paste it below) and redeploy. Do not do
 * both — see "Analytics" in README.md.
 */
const CLOUDFLARE_ANALYTICS_TOKEN = process.env.CLOUDFLARE_ANALYTICS_TOKEN ?? '';

// One static image for every page, per the architecture; no per-page
// generation. public/og.png is Kiln's brand card, committed as-is. The
// dimensions below must match the PNG if it is ever replaced.
const OG_IMAGE = new URL('/og.png', SITE).href;
const OG_IMAGE_WIDTH = '1200';
const OG_IMAGE_HEIGHT = '630';

// The 24 links whose target headings GitBook had already lost before this
// migration started. They are excused from link validation, and audited on
// every build so the list cannot outlive them — see scripts/stale_anchors.mjs.
const CONTENT_DIR = fileURLToPath(new URL('./src/content/docs', import.meta.url));
const staleAnchors = parseStaleAnchors(
  readFileSync(new URL(`./${STALE_ANCHORS_FILE}`, import.meta.url), 'utf8'),
);

// Committed content, kept out of this file so the config stays readable.
// Originally generated from GitBook's SUMMARY.md; edited by hand since.
let sidebar;
try {
  sidebar = JSON.parse(readFileSync(new URL('./sidebar.json', import.meta.url), 'utf8'));
} catch (cause) {
  throw new Error('site/sidebar.json could not be read.', { cause });
}

/** @type {NonNullable<Parameters<typeof starlight>[0]['head']>} */
const head = [
  // Starlight already emits og:title/type/url/description/site_name and
  // twitter:card=summary_large_image. Only the image tags are missing.
  { tag: 'meta', attrs: { property: 'og:image', content: OG_IMAGE } },
  { tag: 'meta', attrs: { property: 'og:image:width', content: OG_IMAGE_WIDTH } },
  { tag: 'meta', attrs: { property: 'og:image:height', content: OG_IMAGE_HEIGHT } },
  { tag: 'meta', attrs: { property: 'og:image:alt', content: 'Kiln AI: The AI workbench for teams' } },
  { tag: 'meta', attrs: { name: 'twitter:image', content: OG_IMAGE } },
  // The Kiln favicon set (public/). Starlight emits <link rel="icon"> for the
  // `favicon` option below; the sized PNGs, touch icon and manifest are extra.
  { tag: 'link', attrs: { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32x32.png' } },
  { tag: 'link', attrs: { rel: 'icon', type: 'image/png', sizes: '16x16', href: '/favicon-16x16.png' } },
  { tag: 'link', attrs: { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' } },
  { tag: 'link', attrs: { rel: 'manifest', href: '/site.webmanifest' } },
];

if (CLOUDFLARE_ANALYTICS_TOKEN) {
  head.push({
    tag: 'script',
    attrs: {
      defer: true,
      src: 'https://static.cloudflareinsights.com/beacon.min.js',
      'data-cf-beacon': JSON.stringify({ token: CLOUDFLARE_ANALYTICS_TOKEN }),
    },
  });
}

export default defineConfig({
  markdown: {
    // Tags icons mid-sentence and badge rows so custom.css can keep them on the
    // line; see the plugin for which images count.
    rehypePlugins: [rehypeInlineImages],
  },
  vite: { plugins: [pagefindIgnoreMarkdownActions(), mobileNavWithGroups()] },
  site: SITE,
  // Set explicitly rather than inherited from Astro's defaults: the canonical
  // URL form is what `redirects.csv` targets and what Starlight stamps into
  // <link rel="canonical"> and sitemap-0.xml. See specs phase_plans/phase_4.md.
  trailingSlash: 'always',
  build: { format: 'directory' },
  integrations: [
    // All three are post-build assertions about `dist` rather than build steps;
    // see scripts/build_integrations.mjs for what each one is defending against.
    markdownContentType(),
    optimizedImagesOnly(),
    staleAnchorsStillStale({ entries: staleAnchors, contentDir: CONTENT_DIR }),
    starlight({
      title: 'Kiln AI',
      favicon: '/favicon.ico',
      // "[logo] Kiln AI": replacesTitle stays false so the title text renders
      // beside it, and alt stays empty because that text already names it.
      // The SVG animates once on load, only under prefers-reduced-motion:
      // no-preference.
      logo: { src: './src/assets/logo.svg' },
      description: 'Rapid AI Prototyping and Dataset Collaboration Tool',
      customCss: ['./src/styles/custom.css'],
      head,
      social: [
        { icon: 'github', label: 'GitHub', href: 'https://github.com/Kiln-AI/Kiln' },
      ],
      // No `editLink`: the docs repo is private, so an "Edit page" link would
      // send readers to a GitHub 404.
      components: {
        // Adds the visible llms.txt link. starlight-theme-black overrides Head,
        // Hero, MobileMenuToggle, PageTitle, Pagination, Sidebar, SiteTitle and
        // ThemeSelect, so Footer is free to take.
        Footer: './src/components/Footer.astro',
      },
      // Rewrites each page's raw markdown so the theme's "Copy page" blob
      // carries absolute image URLs. See the file for why this is not a
      // component override.
      routeMiddleware: './src/starlightRouteData.ts',
      plugins: [
        // The CI link gate, and it runs on every build so it cannot drift from
        // what CI sees. Only the pre-existing broken anchors in
        // ref/stale_anchors.txt are excused, page by page; anything else fails.
        starlightLinksValidator({
          exclude: staleAnchorExclusion(staleAnchors, CONTENT_DIR),
          // An absolute https://docs.kiln.app/... link inside the site sends a
          // preview deployment back to production, so require the root-relative
          // form rather than ignoring same-site links, which is the default.
          sameSitePolicy: 'error',
        }),
        starlightThemeBlack({
          // Render sidebar groups as collapsible dropdowns rather than flat,
          // always-expanded sections. SUMMARY.md relies on expanding groups.
          sidebar: { useDropdowns: true },
          docs: {
            // The "Copy page" menu offers ChatGPT, v0, Claude and Scira by
            // default. Listed agents override the defaults, so this drops
            // Scira and leaves the other three.
            showMarkdownActions: { agents: { scira: false } },
          },
          // The site title ("Kiln AI", to the left of these) links to kiln.app,
          // not here: see siteTitleHref in src/starlightRouteData.ts.
          navLinks: [
            { label: 'Docs', link: '/' },
            { label: 'Quickstart', link: '/docs/quickstart/' },
            { label: 'Download', link: 'https://kiln.app/download' },
          ],
        }),
        // After the theme, whose font entries it edits.
        themeFonts(),
        // Replaces the llms.txt GitBook generated for us. Emits /llms.txt (an
        // index), /llms-full.txt and /llms-small.txt.
        starlightLlmsTxt({
          details: [
            'Kiln is a desktop app and Python library for fine-tuning, evals, synthetic data',
            'generation, and shipping AI systems. These docs cover both the app and the library.',
            '\n\nEvery page is also available as markdown at its own URL with a `.md` suffix,',
            'for example <https://docs.kiln.app/docs/quickstart.md>.',
          ].join(' '),
          optionalLinks: [
            {
              label: 'Kiln on GitHub',
              url: 'https://github.com/Kiln-AI/Kiln',
              description: 'Source for the app and the Python library.',
            },
          ],
        }),
      ],
      sidebar,
    }),
  ],
});
