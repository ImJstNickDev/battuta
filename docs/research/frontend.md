# Front-end stack and budgets

This page covers the choice of UI framework, build tools, styling, interface translation, browser storage, charts, fonts and routing for the Battuta web app, and the size and latency limits the app must stay within. It records what was measured or read, what the approved plan decided, and what is still unproven. Nothing was built or run in a browser during this research: sizes come from published files and benchmarks, and latency figures come from documentation or reasoning.

Research from December 2026. Status lines say whether an independent review confirmed a finding.

Sizes are brotli-compressed unless a line says gzip or raw. Browser versions are the minimum version that supports a feature.

## What we decided

The numbers in brackets are the findings behind each choice.

- The interface is a client-only single-page app in TypeScript, built with Svelte 5 and Vite 8, without SvelteKit. (F01, F02, F03, F04, F06)
- The typing engine is pure TypeScript with no framework. Each key updates the page immediately, and the framework stays replaceable. (F09, F10)
- The typing surface has one element per character. Positions are measured once, and each key changes at most two classes and one caret movement. (F10, F26)
- The metrics are worked out in the page, when one needs them. A Web Worker was planned, and is not needed for some tens of milliseconds. (No finding in this topic.)
- Local data is stored in IndexedDB. idb was planned; the store needs so few of its functions that about forty lines of our own replace it. The app works locally and sends data to the server after each session. (F22, F22a)
- Interface text uses Paraglide 3 with messages in ICU format. A missing translation fails CI. The version is pinned and plugins are loaded from `node_modules`, not from the network. (F12, F13)
- With two languages, all translations ship together, at a cost of about 3 KB. A separate build per language is worth considering only at around five languages. (F12, F14)
- A new interface language is added by copying the folder `web/messages/en`, translating it and adding the code to the list of languages: see [the guide](../translate.md). (F13)
- Charts are components written in the project. (F21)
- The tools are pnpm 12, oxlint, oxfmt, Vitest 5 and Playwright. (F01, F16)
- Types are checked with TypeScript 7. (F15)
- The minimum browsers are Chrome 123, Firefox 128 and Safari 18. (F17, F18)
- JavaScript up to the first typed character is limited to 120 KB, and a complete first visit until typing is possible to 180 KB. The plan said 35 and 110: it did not have the hands, the game and the sync yet. `tools/budgets.json` has the limits. (F11, F29)
- Fonts of a first visit are limited to 50 KB. There is one, Atkinson Hyperlegible Next, 26.8 KB. (F24)
- For each key, the app's own work is limited to 1 ms at p95, and layout recalculations to 0. (F10, F25)
- CI checks the sizes, the layouts and the time of our own work. (F25, F28)

The plan did not settle the router, the styling, the native UI primitives and the service worker. The router and the worker are our own (`web/src/app/router.svelte.ts`, `web/worker/`), and the styles are plain CSS (F17, F18, F20, F23).

## Findings

### Framework choice

#### F01: These were the current versions and the age of each major release on 2026-12-24

| Package | Version | Notes |
|---|---|---|
| Svelte | 5.63.0 | released 2026-12-20 |
| SvelteKit | 3.7.0 | released 2026-12-22; 3.0.0 on 2026-10-01 |
| vite-plugin-svelte | 7.4.0 | |
| Vite | 8.4.6 | released 2026-12-24; 8.0 on 2026-03-12 |
| Rolldown | 1.6.0 | 1.0 on 2026-05-07 |
| TypeScript | 7.1.2 | released 2026-12-17; 7.0 on 2026-07-08; the last 6.x is 6.0.3 |
| solid-js | 2.0.6 | 2.0.0 on 2026-11-17 |
| Preact | 11.3.0 | 11.0 on 2026-09-30 |
| Vue | 3.5.48 | stable; the next minor is at 3.6.0-rc.20 |
| Astro | 7.5.3 | |
| Paraglide | 3.5.1 | 3.0 on 2026-11-03 |
| Vitest | 5.1.2 | 5.0 on 2026-09-03 |
| Playwright | 1.66.1 | |
| Biome | 2.6.12 | |
| oxlint | 1.99.0 | |
| oxfmt | 0.84.0 | |
| Tailwind | 4.3.5 | |
| Lightning CSS | 1.33.0 | |
| Bits UI | 2.24.3 | |
| idb | 8.0.4 | |
| pnpm | 12.30.1 | 12.0.0 on 2026-08-26 |

Source: `dist-tags` and `time` fields of https://registry.npmjs.org/<package>

Status: Confirmed. Basis: measured.

#### F02: In the same benchmark app, Svelte is 9.7 KB, Preact with signals 8.3 KB and Solid 2 20.3 KB

| Implementation | Size (KB) | First paint (ms) |
|---|---|---|
| Vanilla | 2.5 | not recorded here |
| alien-signals | 2.9 | not recorded here |
| Solid 1.9 | 4.5 | not recorded here |
| Preact with hooks | 5.9 | not recorded here |
| Preact with signals | 8.3 | not recorded here |
| Svelte | 9.7 | 62 |
| Vue Vapor | 18.7 | not recorded here |
| Solid 2 | 20.3 | 87 |
| Leptos | 48.8 | 233 |
| React 19.2 | 51.4 | not recorded here |
| Dioxus | 114.9 | 536 |

The figures are from the official Chrome 158 run of js-framework-benchmark. Its entries lag behind current releases: Svelte 5.42.1, Solid 2.0.0-rc.18, Leptos 0.7.0 (stable is 0.8.23) and Dioxus 0.7.2.

A cross-check of tree-shaken bundles on bundlejs gave 8.08 KB for `@preact/signals` including Preact, 22.5 KB for Solid 2.0.6 web with common exports, 7.85 KB for Solid 1.9 and 1.72 KB for alien-signals.

Source: https://raw.githubusercontent.com/krausest/js-framework-benchmark/chrome158/webdriver-ts-results/src/results.ts ; https://deno.bundlejs.com

Status: Confirmed. The reviewer's note covers the main sizes and React, and does not mention the first-paint times or the bundlejs cross-check. Basis: read in a source.

#### F03: SvelteKit adds about 24 KB gzip of client JavaScript over plain Svelte

| App | Size (B, gzip) |
|---|---|
| Svelte hello world | 11,358 |
| Svelte counter | 11,556 |
| Svelte small todo app | 14,679 |
| SvelteKit minimal template | 35,257 |
| SvelteKit demo template | 51,635 |

The minimal template minus hello world is 23,899 B gzip. These are production sizes produced by the script of the author of Svelte PR #19446, which shipped in 5.61.1.

The brotli values are derived, not measured. Four published runtimes had a brotli to gzip ratio of 0.89 to 0.91, which puts the todo app at about 13.2 KB and the SvelteKit overhead at about 21.5 KB.

Source: https://github.com/sveltejs/svelte/pull/19446 and /19422

Status: Confirmed. Basis: read in a source.

#### F04: Most of what SvelteKit 3 changed is on the server side, and it had 20 security advisories published in 2026

Of the 20 advisories, 5 are high, 10 medium and 5 low, and 2 are marked as duplicates. They mostly concern remote-function forms, adapter-node, redirects and prerendering. Svelte itself had 12 (1 high), mostly cross-site scripting in server-side rendering. A static client-only app behind a separate backend avoids nearly all of these paths.

The breaking changes in 3.0.0 centre on remote functions, cookies, adapters, form actions and environment variables. There have been 16 stable 3.x releases since 2026-10-01, and 140 issues opened since that date are still open. The first version counted 17 releases in 90 days and 139 open issues.

Source: `gh api '/advisories?ecosystem=npm&affects=@sveltejs/kit'` ; https://github.com/sveltejs/kit/blob/main/packages/kit/CHANGELOG.md

Status: Confirmed, with the two counts above adjusted. Basis: measured.

#### F05: Solid 2 is stable in name but too young, and it lost its size advantage

- Version 2.0.0 shipped on 2026-11-17. 31 issues opened since then are still open, several about torn or stuck state (#5118, #5117, #5609).
- Solid's own CI records hello world at 9,795 B.
- Issue #5292 reports that importing `isPending` or `createOptimistic` slows plain updates. Its title says 30% to 2x. The first version gave the range as 17 to 103%.
- The build plugin moved to `@solidjs/vite-plugin` 3.0.1, while `vite-plugin-solid@latest` still targets Solid 1. `@solidjs/start@latest` (2.2.5) still requires solid-js ^1.9.15.

Source: https://github.com/solidjs/solid/pull/5449 ; https://github.com/solidjs/solid/issues/5292 ; npm `peerDependencies`

Status: Confirmed, except for the slowdown range noted above. Basis: read in a source.

#### F06: Preact 11 with signals is the closest alternative, but it is only 1.4 KB smaller than Svelte in the same app

The comparison that counts is the one in F02: 8.3 KB for Preact with signals and 9.7 KB for Svelte. The first version claimed a gap of about 5 KB, because it compared bare Preact plus signals (8.1 KB) with Svelte plus a todo app (13.2 KB). The smaller gap makes Svelte the better choice, not a compromise.

In Preact's favour, TSX is handled directly by TypeScript 7, oxlint, oxfmt and Biome, with no content mapper. Preact lacks:

- scoped CSS with removal of unused rules;
- built-in transitions (in Svelte, fly plus fade measured 0.4 KB, and Tween plus Spring 1.6 KB);
- compile-time accessibility warnings.

Font choice moves more bytes than this gap: JetBrains Mono is 39.5 KB and Atkinson Hyperlegible Mono 17.3 KB.

Source: measurements on bundlejs and esm.sh; https://github.com/preactjs/preact ; js-framework-benchmark, Chrome 158 run

Status: Corrected. Basis: reasoned.

#### F07: Vue Vapor is not released yet

The latest stable Vue is 3.5.48. Vapor exists only in 3.6.0-rc.20 (2026-12-18). A tiny app that uses only Vapor is 20.2 KB gzip, and mixing Vapor with regular components adds 24 to 27 KB gzip to the initial bundle.

Source: https://github.com/vuejs/core/issues/16737

Status: Not re-checked. Basis: read in a source.

#### F08: Astro islands do not appear to fit this product

Almost every screen is interactive, sits behind a login and shares state such as the session, settings and progress. Islands would still load a UI runtime and would add code to share state between them. The benefit would be limited to the login and invite pages.

Source: architectural reasoning from the requirements. Astro 7.5.3 was checked on npm only.

Status: Not re-checked. Basis: reasoned.

#### F09: Plain TypeScript alone would be smallest, but it is a poor fit for this many features

Two existing tutors without a framework were examined.

- `khangtu22/touch-typing-tutor` has 36 JavaScript files totalling 1,050,882 B raw (about 205 to 228 KB brotli). One file, `ui.js`, is 301,995 B. The code uses `innerHTML` 102 times and calls `addEventListener` 297 times. Its typing engine takes times from `Date.now()`. It has no licence, so its code must not be copied.
- `Dinoopdas/keyflow` is a single HTML file of 110,529 B raw (30,016 B brotli) under the MIT licence.

Source: `gh api repos/khangtu22/touch-typing-tutor` (`js/ui.js`, `js/typing-engine.js:352`); `gh api repos/Dinoopdas/keyflow/contents/index.html`

Status: Confirmed. Basis: measured.

#### F10: The cost of a framework update is small next to a frame, so it should not decide the choice

Median script time for the "select row" test on 1,000 rows, with the CPU slowed 4 times:

| Implementation | Time (ms) |
|---|---|
| Vanilla | 0.1 |
| Solid | 0.9 |
| Preact with signals | 1.7 |
| Svelte | 2.4 |
| Preact with hooks | 10.3 |

A frame at 60 Hz lasts 16.7 ms. Monkeytype renders its words through Solid's `<For>`, so a typing surface driven by a framework is viable. Imperative writes are still recommended because their cost is predictable: one or two class changes and one caret transform per key, in the same task as the input event.

Source: js-framework-benchmark, Chrome 158 run; Monkeytype `frontend/src/ts/components/pages/test/Words.tsx:166`

Status: Confirmed, including the 4x CPU slowdown. Basis: read in a source.

### Size of existing sites and of our own bundle

#### F11: Entry pages of existing typing sites reference roughly 130 to 650 KB of JavaScript

| Site | JavaScript (KB) | CSS (KB) |
|---|---|---|
| Monkeytype | 651 | 31 |
| typing.com | 522 | 34 |
| typelit | 476 | 3 |
| typ.ing | 439 | 25 |
| 10fastfingers | 438 | 2 |
| ratatype | 224 | 23 |
| keybr (own scripts) | 202.9 | 14 |
| typingclub | 132 | 31 |

The first version gave keybr 353 KB. Its own scripts are 202.9 KB, and the rest is probably third-party analytics on the page.

Sizes are brotli level 9 of the files referenced in the entry HTML. Lazy chunks are not counted, and some referenced files may not execute. Monkeytype also preloads 214 KB of fonts. It uses Solid 1.9, Vite 8 and TypeScript 7, so its size comes mainly from dependencies such as Chart.js and TanStack, not from the framework.

Source: `curl` of each entry page and its script, modulepreload and stylesheet links; Monkeytype `frontend/package.json`; https://monkeytype.com/ and https://www.keybr.com/ fetched again by the reviewer on 2026-12-24

Status: Corrected for keybr; Monkeytype matched at 651.9 KB. The other six sites are Not re-checked. Basis: measured.

#### F28: Svelte's runtime has been growing, so its size needs a CI gate

With the same esm.sh method for the `mount` export, version 5.42.1 is 34,117 B raw and 11,682 B brotli, and version 5.63.0 is 52,908 B raw and 17,951 B brotli. These figures overstate production size, because that bundler does not drop async-only code and Vite builds do (#19422, #19446). The trend is still worth watching. The research recommends leaving `experimental.async` off.

Source: https://esm.sh/svelte@5.42.1 and @5.63.0 with `exports=mount`

Status: Not re-checked. Basis: measured.

#### F29: The 35 KB budget looks reachable, on an estimate of about 30 KB

| Part of the first typing screen | Estimate (KB) |
|---|---|
| Svelte runtime | 13.2 |
| Router | 1 |
| Paraglide runtime and messages | 2 |
| Typing engine and metrics | 6 |
| Typing UI | 7 |
| Keyboard layout data | 1 |
| Total | 30.2 |

Only the Svelte line rests on published sizes. The others are guesses. The research recommended per-locale translation builds, while the plan ships both languages together. If the Paraglide line assumed one language, the default output adds about 2.8 KiB (F12) and leaves roughly 2 KB of margin.

Transferring 35 KB takes 175 ms at 1.6 Mbps and 28 ms at 10 Mbps.

Source: arithmetic on F03 and F13; the remaining lines are estimates

Status: Not re-checked. The reviewer found the arithmetic right but had nothing to check the estimates against. Basis: reasoned.

### Interface translation

#### F12: Paraglide 3 ships every language for each message in use by default, and separate builds per language bring no measured readiness gain with two languages

Initial transfer in the vendor's published benchmark:

| Messages per route | Languages | Default output (KiB) | Per-locale build (KiB) |
|---|---|---|---|
| 50 | 2 | 8.6 | 5.8 |
| 50 | 5 | 13.0 | 5.9 |
| 50 | 10 | 22.1 | 5.9 |
| 200 | 10 | 60.1 | 10.2 |

With two languages the default output costs about 2.8 KiB more. The same benchmark shows no benefit in the time until translated content is in the DOM: 174 ms in both modes with 50 messages, and 179 and 184 ms with 200, where the review does not state clearly which mode is which. A visit that includes one language switch is larger with per-locale builds:

| Two languages | Default output | Per-locale build |
|---|---|---|
| Visit with one language switch, 50 messages (KiB) | 10.7 | 14.4 |
| Visit with one language switch, 200 messages (KiB) | 23.8 | 29.2 |

The first version reported only the initial transfer, and the research recommended per-locale builds on that basis.

The option `experimentalPerLocaleBuild` is opt-in and experimental. It builds one Vite 8 client environment per language, needs a full page load to switch language, needs the server to choose a directory, and throws an error if another tool owns `builder.buildApp`. The documentation says SvelteKit and TanStack Start cannot use it.

Source: https://github.com/generaltranslation/paraglide-js/blob/main/docs/compiling-messages.md ; /benchmark/README.md

Status: Corrected. Basis: read in a source.

#### F13: Paraglide is still a better choice than a custom translation compiler, with four conditions

It provides typed message functions, an ICU plugin with standard plurals (`{count, plural, one {# item} other {# items}}`), and `inlang check`, which fails CI on missing translations, variables and plural forms. A custom compiler would mean writing the ICU compiler, type generation, checks and documentation for roughly the same number of bytes.

The conditions are:

1. Load plugins from `node_modules`. The default runs code from jsDelivr at build time (#676, open).
2. Accept about 75 raw bytes of overhead per message in fixed-locale builds (#960, open).
3. Count 1.42 KB gzip for the runtime plus one message (#967, open).
4. Accept that the project is now maintained by General Translation, a commercial vendor, under the MIT licence.

Source: https://github.com/generaltranslation/paraglide-js/issues/676 , /960 , /967 ; `docs/checking-translations.md` ; `docs/file-formats.md`

Status: Confirmed. Basis: read in a source.

#### F14: Svelte with per-locale builds should work, but no public example was found

Paraglide creates each language environment with `consumer: 'client'`, and vite-plugin-svelte 7.4.0 chooses client output from `environment.config.consumer`, so the two should fit together. The combination itself is unproven.

This matters only if separate builds are reconsidered. A trial would then need to answer two questions. Output goes to `__paraglide/<locale>/`, so nested routes need absolute asset URLs. Chunks without text might hash identically across languages and be shareable. The fallback is `experimentalStaticLocale`, whose documentation comment describes detecting the language from a cookie or `Accept-Language` and serving `dist/<locale>/`.

Source: paraglide-js `src/bundler-plugins/per-locale-build/vite-environments.ts:114-184` ; `src/compiler/compiler-options.ts:147-175` ; `@sveltejs/vite-plugin-svelte@7.4.0` `src/plugins/compile.js:34`

Status: Confirmed as a reading of the code. Basis: read in a source.

### Types, linting and dependencies

#### F15: TypeScript 7 support for Svelte exists but is labelled experimental

- svelte-check 4.8.0 (2026-12-11) added TypeScript 7.1 support through `@sveltejs/ts-content-mapper`. Its README says results can differ from the default mode.
- svelte-language-server 0.19.3 still requires TypeScript `^5.9.2 || ^6.0.2`, so the editor and CI may use different compilers.
- typescript-eslint 8.77.0 requires TypeScript below 6.1.0, which rules out typed ESLint with TypeScript 7.
- TypeScript 6.0.3 is the documented fallback for svelte-check.

Source: https://cdn.jsdelivr.net/npm/svelte-check@4.8.2/README.md lines 55-130; npm `peerDependencies`

Status: Confirmed. Basis: read in a source.

#### F16: oxlint with oxfmt is the better match, but neither they nor Biome fully cover .svelte files

- oxlint does not lint Svelte templates. The pull request that would have extended type-aware rules to `.svelte` scripts was closed unmerged on 2026-11-24 (#30137).
- oxfmt formats Svelte natively only since 0.84.0 (2026-12-21). Its pull request reports that 1,023 of 1,138 files match prettier-plugin-svelte. The research recommends pinning oxfmt to an exact version.
- Biome 2.6 formats and lints Svelte, including CSS, but marks this as experimental, off by default and open to false positives. It documents support for TypeScript 5.9.
- `svelte-check --fail-on-warnings` covers template accessibility and unused CSS.

Logic should live in `.ts` files so that type-aware rules apply to it.

Source: https://oxc.rs/compatibility.html ; https://github.com/oxc-project/oxc/pull/31593 and /30137 ; https://biomejs.dev/internals/language-support/

Status: Confirmed for oxlint and oxfmt. The Biome part is Not re-checked. Basis: read in a source.

#### F27: Several open Svelte issues and recent deprecations affect this project

- #19475 (open, with fix PR #19476 also open): creating or swapping rows in a keyed `{#each}` takes quadratic time, 2.6 ms at 1,000 rows and 89 ms at 8,000. Paginate long lists.
- #19914 (open): an `{#if}` that reads state written by an attachment has been quadratic since 5.58.1. Do not write state from `{@attach}` during mount.
- #19136 (open): possible memory leak with an `{#each}` of `<picture>` elements.
- Svelte 5.62 deprecated `use:`, `class:` and legacy mode, which older examples and AI-generated code often use.

Source: https://github.com/sveltejs/svelte/issues/19475 , /19914 , /19136 ; `packages/svelte/CHANGELOG.md` 5.62.0

Status: Confirmed. Basis: read in a source.

#### F30: The toolchain releases very often, so updates should be delayed and batched

Stable releases in the last 90 days: pnpm 55, Vite 24, Rolldown 22, SvelteKit 17, Paraglide 16, Svelte 14. Vite 8.4.6 and 8.5.0-beta.0 were published on the same day. The pnpm setting `minimumReleaseAge` defaults to 1 day and can be set to 7 days (10080 minutes).

Source: npm registry `time` fields; https://pnpm.io/supply-chain-security

Status: Not re-checked. Basis: measured.

### Styling, primitives and fonts

#### F17: Vite 8 already minifies CSS with Lightning CSS, so plain CSS needs no extra tooling

`build.cssMinify` defaults to `'lightningcss'`. The setting `css.transformer: 'lightningcss'` is still experimental and is not needed. A CSS target of Chrome 123, Firefox 128 and Safari 18 keeps nesting, `light-dark()` and relative colours native.

The preflight of Tailwind 4.3.5 alone is 2,448 B. Atomic CSS saves most on large, repetitive interfaces. About ten bespoke screens are not that case, and class lists move bytes into the JavaScript templates. Default utility scales also tend towards a generic look, which is a judgement and not a measurement. For comparison, the larger of the two reference tutors ships 301,646 B of raw CSS (40 to 52 KB brotli) with 79 gradients and 23 uses of `backdrop-filter`.

Source: https://github.com/vitejs/vite/blob/main/docs/config/build-options.md ; CDN measurement of `tailwindcss@4.3.5/preflight.css` ; MDN browser-compat-data 8.1.14

Status: Confirmed. Basis: read in a source.

#### F18: Native elements cover dialogs, menus, tooltips and selects in all three engines, with one gap

| Feature | Chrome | Firefox | Safari |
|---|---|---|---|
| `popover` | 114 | 125 | 17 |
| `commandfor` | 135 | 144 | 26.2 |
| `position-area` | 129 | 147 | 26 |
| `dialog` with `closedby` | 134 | 141 | 27.3 (2026-12-14) |
| Customizable `select` | 135 | behind a flag | 27 |

The gap is the customizable `select` in Firefox, which falls back to a normal select. Of the features in the table, only `popover` is available in all the minimum browsers of the plan (Chrome 123, Firefox 128, Safari 18). The others need a working fallback there.

Not available across browsers: `Keyboard.getLayoutMap` (Chromium only), `scheduler.yield` (not in Safari) and `interpolate-size` (Chrome only).

Source: https://cdn.jsdelivr.net/npm/@mdn/browser-compat-data@8.1.14/data.json

Status: Confirmed. Basis: read in a source.

#### F19: Bits UI does not look worth adopting as the base

It pulls in floating-ui (6.26 KB measured), `@internationalized/date`, runed, svelte-toolbelt and tabbable. Its Command component also hits the open quadratic mount bug in Svelte (#19914). The size of a real tree-shaken Bits UI build could not be measured: bundlejs timed out, and esm.sh does not shake its barrel file.

Source: bundlejs for `@floating-ui/dom` ; https://github.com/sveltejs/svelte/issues/19914

Status: Not re-checked. Basis: measured.

#### F24: Two good variable fonts fit in 60 KB without custom subsetting

Fontsource Latin files, WOFF2, weight axis only. Here 1 KB is 1,024 B.

| Font | Size (KB) |
|---|---|
| Funnel Sans | 17.0 |
| Atkinson Hyperlegible Mono | 17.3 |
| Familjen Grotesk | 18.5 |
| Red Hat Mono | 21.9 |
| Geist Mono | 22.6 |
| Martian Mono | 23.0 |
| Geist | 28.7 |
| Instrument Sans | 29.4 |
| JetBrains Mono | 39.5 |
| Bricolage Grotesque | 40.3 |
| Inter | 47.2 |

The reviewer also measured Intel One Mono at 20,824 B. Extra axes are expensive: with more axes Bricolage is 128.5 KB and Recursive 297.8 KB. Italian accents are in Latin-1, so the `latin-ext` files are not needed for Italian or English. `ascent-override` reached Safari only in 27.3 (2026-12-14), so fallback metrics that avoid any layout shift are not available everywhere.

The plan has since set a stricter limit of 40 KB in two files and named two other fonts, Asap and Inconsolata. This topic did not measure them.

Source: https://data.jsdelivr.com/v1/packages/npm/@fontsource-variable/<font> ; MDN browser-compat-data 8.1.14

Status: Confirmed. Basis: measured.

### Routing, storage, charts and offline use

#### F20: A small typed router on the Navigation API is enough for about ten routes

`NavigateEvent.intercept` is available from Chrome 105, Firefox 147 and Safari 26.2. Where it is missing, plain links do a full page load against the same HTML shell, so no fallback code is needed. Under the plan's minimum versions this applies to Firefox 128 to 146 and to Safari from 18 up to 26.2.

The estimate is 80 to 120 lines and about 1 KB. The alternative, sv-router 0.20.0, claims about 5 KB gzip, is pre-1.0 and has 226 stars. It is the fallback if nested layouts or guards grow.

Source: MDN browser-compat-data 8.1.14 ; https://cdn.jsdelivr.net/npm/sv-router@0.20.0/README.md

Status: Confirmed. The line count remains an estimate. Basis: reasoned.

#### F21: uPlot would use more than half of the JavaScript budget for charts that can be drawn by hand

uPlot 1.6.32 is 19,834 B (22.6 KB through bundlejs) plus 605 B of CSS. Its last npm release is from 2025-03-14, although the repository had commits on 2026-12-23. LayerChart 2.17 lists more than 20 d3 and helper dependencies.

The data series are small: 60 to 120 points per test and 365 per year. Hand-written SVG components for lines, bands, bars and the keyboard heatmap are estimated at 2 to 4 KB.

Source: https://cdn.jsdelivr.net/npm/uplot@1.6.32/dist/uPlot.iife.min.js ; npm registry

Status: Confirmed. Basis: measured. The 2 to 4 KB figure is an estimate.

#### F22: IndexedDB through idb costs about 1.3 KB, while SQLite compiled to WebAssembly costs 360 KB

`sqlite3.wasm` 3.55.0 is 909,466 B raw and 359,935 B brotli before its JavaScript glue, about ten times the whole JavaScript budget. `openDB` from idb is 1,330 B.

Write one record per session, as a packed typed array, and not one record per key. Safari deletes storage created by scripts after seven days of browser use without interaction on the site. The backend must therefore hold the durable copy, and unsent sessions should be sent when a session ends.

Source: CDN measurement; https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria

Status: Confirmed. Basis: measured.

#### F22a: Many small records are slow to read at start, and packs of them are not

Reading 5,000 runs of about 300 letters with `getAll` took 270 to 440 ms in Chromium and 150 to 220 ms in Firefox, on a busy computer. The same runs in 20 records of JSON text, 250 runs each, took 30 to 45 ms and 18 to 26 ms, all parsed. JSON text in 5,000 records was as slow as objects: the cost is the number of records. The store therefore packs the runs that the server has confirmed.

Source: local measurement with Playwright 1.66.0, December 2026, load average between 35 and 75.

Status: Not re-checked. Basis: measured.

#### F23: The service worker is probably better written by hand than with vite-plugin-pwa

vite-plugin-pwa 2.0.0 has an open bug: with `builder.sharedConfigBuild`, the service worker is generated once per build environment into the same output directory (#940). That is a warning sign for a setup with one environment per language, although it was not confirmed that the same setting applies. The plan does not use such a setup for now.

A small worker needs only a precache list from the build manifests, cache-first handling of hashed assets, and no caching of API responses.

Source: https://github.com/vite-pwa/vite-plugin-pwa/issues/940

Status: Not re-checked. Basis: reasoned.

### Measuring latency and drawing the text

#### F25: The time from key to paint is measurable in all engines, but only coarsely, so CI needs a baseline comparison

`PerformanceEventTiming.duration` is rounded to 8 ms, and `durationThreshold` cannot go below 16 ms. It is supported from Chrome 76, Firefox 89 and Safari 26.2.

At 60 Hz a perfect handler can still report 16 to 32 ms because of frame alignment. This is reasoning, not a measurement. An absolute gate of 16 ms at p95 would therefore be misleading, and times should be compared with an empty page measured in the same job. Chrome's `LayoutCount` and `RecalcStyleCount` counters are far less noisy on shared runners.

Source: https://developer.mozilla.org/en-US/docs/Web/API/PerformanceEventTiming ; https://www.w3.org/TR/event-timing/ ; https://pptr.dev/api/puppeteer.metrics

Status: Confirmed. Basis: read in a source.

#### F26: Pre-split character spans are the recommended way to draw the active lines, with the CSS Custom Highlight API as an option to test

No published benchmark comparing the two was found. A WebKit bug, fixed on 2026-10-19, made repaints about 2.5 times slower with 421 ranges, and the cost grew with the number of ranges. Full `::highlight()` support in Firefox starts at 149. The API cannot animate individual characters. If it is used, keep it to a handful of contiguous ranges.

Source: https://bugs.webkit.org/show_bug.cgi?id=323171 ; MDN browser-compat-data 8.1.14

Status: Not re-checked. Basis: read in a source.

## Parameters

Rows marked "plan" are limits from the approved plan. Rows marked "proposal" come from the recommendation of the research, which the plan does not repeat; they are provisional.

| Name | Value | Unit | Finding | Note |
|---|---|---|---|---|
| JavaScript to the first typed character | 35 | KB | F29 | plan; the research aims for 30 |
| Complete first visit until typing is possible | 110 | KB | none | plan |
| Fonts, two files | 40 | KB | F24 | plan; replaces the 60 KB of the research |
| Extra font in the code section | 12 | KB | none | plan |
| Own work per key, p95 | 1 | ms | F25 | plan; provisional until calibrated in phase 0; the research proposed 2 |
| Key to screen at 60 Hz, p95 | 32 | ms | F25 | plan; provisional until calibrated in phase 0 |
| Layout recalculations per key | 0 | count | F25 | plan; replaces the limit of 1 in the research |
| Minimum browsers | Chrome 123, Firefox 128, Safari 18 | version | F17 | plan; also the CSS target |
| Own work per key, p99 | 4 | ms | F25 | proposal |
| Key to paint above the empty-page baseline, p95 | 8 | ms | F25 | proposal |
| Style recalculations per key | 1 | count | F25 | proposal |
| Longest task during a session | 50 | ms | none | proposal |
| Layout shift on the typing screen | 0 | score | none | proposal |
| HTML shell with inlined critical CSS | 10 | KB | none | proposal |
| Each other route, extra JavaScript | 12 | KB | none | proposal; 15 for statistics and admin |
| All JavaScript | 110 | KB | none | proposal |
| Worker | 15 | KB | none | proposal |
| CSS | 8 critical, 20 total | KB | none | proposal |
| Largest contentful paint, slow profile | 1.2 | s | none | proposal; 150 ms round trip, 1.6 Mbps, 4x CPU slowdown |
| Largest contentful paint, fast profile | 500 | ms | none | proposal; 40 ms round trip, 10 Mbps, 4x CPU slowdown |
| Custom `typing-ready` mark | 1.8 slow, 0.6 fast | s | none | proposal; same two profiles |
| pnpm `minimumReleaseAge` | 10080 | minutes | F30 | proposal |

The size proposals use brotli level 11. The research also proposes how to enforce the limits:

1. A short Node script reads the Vite manifest, follows static imports per route, compresses with zlib brotli level 11, compares the result with a `budgets.json` file and writes the difference to the job summary. This is a hard gate.
2. A Playwright performance project, with one worker and the median of five runs, types 300 characters. Layout and style counts are hard gates. Time limits are compared with the empty-page baseline.
3. The same project checks largest contentful paint and `typing-ready` under network and CPU throttling.
4. A new runtime dependency requires an explicit change to `budgets.json`.

The plan keeps the Playwright run of 300 characters, the comparison with an empty page and a budget check in `tools/`.

## Options discarded

- SvelteKit 3: about 24 KB gzip more, for server features the app would not use, and it cannot use Paraglide's per-locale builds (F03, F04, F12).
- Preact 11 with signals: 1.4 KB smaller than Svelte in the same app, but with more styling, motion and accessibility work to do by hand. The research names it as the fallback framework (F02, F06).
- Solid 2: released five weeks before this research, with open bugs about state consistency, and larger than Svelte in the same app (F02, F05).
- Vue Vapor: still a release candidate (F07).
- Astro: the wrong shape for an app that is interactive and behind a login (F08).
- Leptos and Dioxus: 5 to 12 times the size of Svelte, with a slower first paint (F02).
- React: 51.4 KB in the same benchmark app (F02).
- Plain TypeScript for the whole interface: a poor fit for the number of features. It is used for the typing engine only (F09).
- Paraglide per-locale builds: no readiness gain with two languages, a larger visit after one language switch, and an extra agreement with the server. To be reconsidered at around five languages (F12, F14).
- A custom translation compiler: more code to write for roughly the same bytes (F13).
- uPlot and LayerChart: too large, or too many dependencies, for small data series (F21).
- SQLite in the browser: about ten times the JavaScript budget (F22).

The research also advises against the following, on points the plan does not mention:

- Tailwind and UnoCSS: little to save on about ten bespoke screens (F17).
- Bits UI: extra dependencies, and native elements cover the need (F18, F19).
- Biome: its Svelte support is experimental (F16).
- vite-plugin-pwa: an open bug with several build environments, and only a small worker is needed (F23).

## Risks and open points

- No browser was run during the research. Key latency, paint cost and readiness times are calculated or read from sources. The latency test bench in phase 0 has to calibrate the time limits, and behaviour on a low-end laptop is unknown.
- The estimate for the first typing screen is mostly guesswork (F29). Shipping both languages together may leave only about 2 KB of margin.
- Svelte's runtime has grown over the past year (F28). Without the size gate in CI, the 35 KB limit would erode.
- svelte-check on TypeScript 7.1 is experimental, and the editor may use a different compiler from CI (F15). The trial is planned for phase 0, with TypeScript 6.0.3 as the documented fallback.
- Type-aware lint rules do not cover `.svelte` script blocks (F16). Asynchronous mistakes inside components can go unnoticed unless logic lives in `.ts` files.
- Two quadratic-time bugs in Svelte are open (F27). Long admin or history lists must be paginated.
- Paraglide has belonged to a new company since November, and a single account publishes it. The plan answers with a pinned version, local plugins and standard ICU messages, so that it can be replaced.
- Several native features in F18 and the Navigation API in F20 are newer than the minimum browsers. Each use needs a check on the oldest supported versions.
- Shared CI runners are noisy, so time gates may be unreliable. Layout and style counts are the dependable gate (F25).
- Safari can delete unsent sessions if synchronisation fails for a long time (F22). Synchronising after every session reduces this risk but does not remove it.
- The router, the styling approach, the use of native elements and the hand-written service worker are recommendations not yet confirmed by the plan. An own router, service worker and chart set also mean more code to maintain.
- Spans have not been compared with the CSS Custom Highlight API in a real browser (F26).
- Eight findings were not re-checked by the reviewer: F07, F08, F19, F23, F26, F28, F29 and F30.
