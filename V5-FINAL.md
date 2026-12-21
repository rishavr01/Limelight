# Limelight V5 · local implementation review

[Open the visual comparison](/private/tmp/ll-final.LR8twv/index.html) · [Isolated site](http://127.0.0.1:4174/) · [Editor login](http://127.0.0.1:4174/login?portal=website)

The review captures an isolated empty database with default content. Existing publications retain their saved sections and overrides. The earlier V5-REVIEW.md documents the previous iteration. This report supersedes its status and metrics.

## Requirements and CMS controls

Rows marked partial identify the remaining scope. Tested refers to the local checks below. No row implies production acceptance.

| Request | Result | Implementation, editor location and limits |
|---|---|---|
|1 Preservation | Checked | Verified origin, branch and HEAD. Archived pre-existing edits and the previous distribution before this pass. |
|2 Recordings | Reviewed | Earlier one-second extraction covered 54 MP4 frames, 32 screen recording frames and 54 additional MOV frames. Comparison below. |
|3 Design | Review | Cream, burgundy, ink and gold, photographic scene and cards, serif display type. Global design and section overrides. Some spacing and breakpoints remain in CSS. |
|4 Navigation | Partial | Header modes, scroll compaction, Services and Portfolio disclosures, active state, mobile menu, configurable links and contact actions. Fixed menu hierarchy. |
|5 Hero | Partial | Separate city photograph, billboard artwork, lamps, traffic, camera drift, clouds, day/sunset/night controls and slides. The skyline is photographic and lighting changes use filters and overlays. |
|6 Motion | Partial | Viewport triggers, repeat, hover, pointer, drag and scroll, reduced motion, adaptive quality and offscreen suspension. Real WebGL lighting on optional meshes. No physical city or traffic simulation. |
|7 Homepage | Partial | Editable sections, benefits, cards, process, demonstrations, FAQ and enquiries. Business evidence requires approved content. |
|8 Experience | Partial | Sign types, backgrounds, angles, lighting, reset, before/after and placement examples. Illustrations do not predict installation dimensions or light output. |
|9 Services | Partial | Services overview, detail links and quotations. Product sections add custom media, slugs and details. Requires real specifications. |
|10 Portfolio | Partial | Search, filters, detail, related links, image viewer, comparisons and approved-copy import. No automatic public project sync. |
|11 Video | Partial | Video sections, category, poster, modal, native controls and Cloudinary delivery. Browser examples are fixtures. |
|12 About/workshop | Partial | Editable company sections, process and Tour. Actual staff, equipment and facility media pending. |
|13 Materials | Partial | Eight defaults, sample images, finish demonstration, applications and related links. Shader previews approximate finishes. |
|14 Clients | Partial | Logo and testimonial sections. No fabricated reviews or independent customer verification. |
|15 Coverage/contact | Partial | Editable locations, map links, opt-in map and contact actions. No verified address, phone or region boundaries supplied. |
|16 Quote | Partial | Guided steps, area, quantity, material, budget, review, photo or PDF, saved choices, reference, inbox and ERP conversion. One attachment per enquiry. |
|17 FAQ/footer | Partial | Search, topic disclosure, links, social, hours, login and logo. Some footer geometry is fixed. |
|18 Pages | Partial | Public routes, service and project details, custom sections and missing page. Legal text, downloads and empty collections await content. |
|19 Management | Partial | Overview, module search, builder, media, previews, enquiries, history, permission and audit controls. Several modules share a section editor. |
|20 Builder | Partial | Drag, move, duplicate, hide, remove, undo/redo, presets, style copying and layout controls. No unrestricted component canvas, saved template library or editor for every icon. |
|21 Billboard | Partial | Artwork, position, scale, rotation, light, environment, camera presets, media, motion and quality. GLB 2.0 limited to one static untextured triangle mesh with baked transforms, 8 MiB and 60,000 triangles. No rigging or external resources. |
|22 Animation | Partial | Section, text, image, hover, timing, easing, trigger, replay and device settings. No general timeline or independent intensity for every effect. |
|23 Branding | Partial | Header, mobile, footer, hero and login logo slots, favicon, dimensions, spacing, alignment, animation, colours, type, tagline and sharing metadata. Preview uses a typeset wordmark. |
|24 Media | Partial | Images, MP4, documents and restricted models, folders, filters, progress, retry, captions, alt text, replacement and deletion guards. Cloudinary delivery and private signing require live verification. |
|25 Publishing | Tested locally | Opt-in per-tab session recovery scoped to editor and base revision, warnings, drafts, preview, change summary, publish, withdrawal, republish, history, conflict checks and restore. Summary compares sections, without a visual revision diff. |
|26 Responsive | Partial | Chromium widths 320–2560, mobile images, motion limits and menu. No physical-device coverage. |
|27 Performance | Measured | Lazy admin, ERP and renderer, gzip, responsive images and event-driven rendering. See results below. |
|28 Accessibility/SEO | Partial | Keyboard checks, labels, focus, motion preferences, canonical and social metadata, sitemap, robots and structured data. Express adds crawler metadata in combined hosting. Full assistive technology and redirect audits pending. |
|29 ERP | Tested locally | Temporary records, module screens, financial checks, outlet isolation and approved-copy boundaries. |
|30 Login | Tested locally | Unified sign-in, concurrent portal sessions, workspace challenge, permissions, logout and delayed unauthorized responses. |
|31 Security | Partial | Authorization and data projection checks, restricted uploads, draft exclusion and metadata escaping. No independent security assessment or PDF malware scanning. |
|32 Functionality | Partial | Representative end-to-end workflows exercised. External providers and all possible setting combinations remain unverified. |
|33 Automated | Passed locally | Permanent tests cover new API, editor, geometry and recovery behavior. |
|34 Browser | Partial | Chromium installed. Firefox and WebKit executables absent. |
|35 Evidence | Captured | Local slider, raw PNGs, editor captures and WebM. |
|36 Readiness | Partial | Local production build, temporary MongoDB, Express SPA and API tests. Live Render, origins, secrets, production MongoDB and Cloudinary unverified. |
|37 Report | Delivered | This file, inventory, measurements and local gallery. |
|38 Git | Preserved | No commit, push, merge or deployment. |

## Visual comparison

At 1536 × 1024 the desktop capture retains the left copy, right billboard, curved maroon edges, benefit strip and four service cards. The approved PNG has a flush header, cooler skyline, different photographic details and a phone number. The preview has a floating header, warmer sunset, environment switch and no unverified phone. The mobile capture stacks copy above the scene. The lighting and slide controls sit at opposite ends below the board.

The reference shows paired signs near 0:06, a dark film gallery near 0:09 and editor/login around 0:36–0:39. The local recording shows a billboard and sparse workshop and portfolio views. The current build uses a movable comparison, film viewer and workshop timeline. The sample project, video and triangle model belong only to browser tests. The visual review does not establish a frame-for-frame match.

## Data and API

- SiteVersion gains an optional withdrawal flag. The existing versions endpoint appends a new revision with the same publication permission and parent check. GET /api/site excludes disabled content and returns an empty withdrawn state when offline. Failed requests offer retry. Sitemap and crawler metadata use publication state.
- PortfolioRelease stores unique project reference, approver, heading, text and timestamps. POST /api/site/releases/:id accepts approved copy from authorized ERP staff. GET /api/site/releases projects only heading and text for website content editors. Imports start hidden.
- WebsiteEnquiry adds material and attachmentKind. The existing enquiry route accepts a PDF signature and uses authenticated raw storage for PDF files. SiteMedia gains captions and model support. New design and media keys live in version content. No production migration, backfill or deletion ran.
- The local recovery cache is session storage, not a server draft. Use Save draft to retain edits beyond the tab. Review private media permissions and configure verified contact details and company assets before release.

## Verification and reproduction

Five regression commands passed and zero failed on the last build. Counts refer to commands because these scripts use assertions without a common test counter. The first command includes four scripts. Homepage covers 39 section types, visual checks cover 20 routes and 13 responsive widths, and the ERP suite visits 19 module screens. The browser-auth suite reported zero unexpected console, page or HTTP errors. The cinematic test intentionally simulates a 503 response and WebGL context loss.

Run from the repository root with dependencies and local browser binaries installed. Start the preview in a separate terminal. Set PREVIEW_ACCOUNTS to the temporary file path printed by that preview and REVIEW_DIR to an empty review directory. Keep the accounts file private.

```sh
npm run lint --prefix frontend
npm run build --prefix frontend
find backend -path backend/node_modules -prune -o \( -name '*.js' -o -name '*.cjs' -o -name '*.mjs' \) -print0 | xargs -0 -n 1 node --check
git diff --check
PREVIEW_PORT=4174 node backend/tests/preview.cjs

TEST_BROWSER=true npm test --prefix backend
npm run test:homepage --prefix backend
npm run test:browser --prefix backend
PREVIEW_PORT=4174 PREVIEW_ACCOUNTS="$PREVIEW_ACCOUNTS" REVIEW_DIR="$REVIEW_DIR" node backend/tests/visual-local.cjs
REVIEW_DIR="$REVIEW_DIR" node backend/tests/cinematic.cjs
```

Lint, syntax, build and whitespace checks passed. Vite warns that the optional Three.js chunk is 539.79 kB minified, 133.75 kB gzipped. The cinematic test confirms it stays out of the default homepage requests. It also checks GLB bounds and external resource rejection, metadata escaping, fallback, context restoration and failed site request recovery. Upload and delivery tests use local fixtures or storage stubs. The GLB rendering test intercepts the browser response and does not exercise a live upload.

## Performance

```sh
node backend/tests/measure-local.cjs /private/tmp/ll-final.LR8twv
CHROME_PATH="$(node -p 'require("./backend/node_modules/playwright").chromium.executablePath()')" /private/tmp/limelight-audit/node_modules/.bin/lighthouse http://127.0.0.1:4174/ --chrome-flags="--headless" --quiet --output=json --output-path=/private/tmp/ll-final.LR8twv/after.json
```

Local Lighthouse mobile scores held at 97 performance, 100 accessibility, 100 best practices and 100 SEO. The additional agentic browsing category scored 50. LCP increased from 2.552 to 2.629 seconds and misses the 2.5 second goal. Both runs recorded zero CLS and zero total blocking time. Transfer increased from 564,660 to 568,006 bytes. No field INP measurement. The earlier audit and the current one used different temporary server instances.

The separate local comparison below uses an empty-site response and WebGL disabled. Mobile emulates 4× CPU slowdown, 80 ms latency and 600,000 bytes/s download. Single runs vary. Frame intervals sample 30 animation frames and do not measure sustained GPU throughput. A preliminary run alongside other browser tests produced an outlier of 1,316 ms for baseline desktop LCP and is excluded from this isolated comparison.

| Route | Device | LCP ms before → after | Transfer bytes before → after | Final CLS | Final frame ms |
|---|---|---|---|---|---|
| / | desktop | 88 → 68 | 932678 → 935999 | 0 | 16 |
| / | mobile | 1160 → 1180 | 420719 → 424040 | 0 | 16 |
| /services | desktop | 92 → 72 | 469612 → 472933 | 0 | 16 |
| /services | mobile | 672 → 676 | 327797 → 331118 | 0 | 16 |
| /contact | desktop | 60 → 52 | 269560 → 272881 | 0 | 16 |
| /contact | mobile | 636 → 636 | 186556 → 189877 | 0 | 16 |

## Git and rollback

Origin https://github.com/rishavr01/Limelight.git on feature/outlet-recce-store at 192ccb09059b630d11ab17bab099804bf2463063. The working tree contains 20 modified and 45 untracked files including pre-existing changes. Nothing is staged.

The pre-follow-up checkpoint is /private/tmp/ll-final.LR8twv/backup.tgz. Extract into a fresh temporary directory. Compare the archived files against the corresponding working files, then restore only the intended changes. Compare the checkpoint file list with the inventory before removing any additions. Preserve unrelated changes. Reinstall dependencies from the restored lockfile and rebuild. No production database rollback is required. For published content use History to restore a revision into the editor and review it before publishing.

Local preview files and the checkpoint are temporary. The review zip excludes credentials, databases and the recovery archive. Extract it and open index.html for offline review.

### Modified and untracked files

```text
 M backend/routes/site.js
 M backend/server.js
 M backend/tests/agency.cjs
 M backend/tests/browser-auth.cjs
 M backend/tests/homepage.cjs
 M backend/tests/preview.cjs
 M backend/utils/agency.js
 M frontend/index.html
 M frontend/package-lock.json
 M frontend/package.json
 M frontend/src/App.jsx
 M frontend/src/Field.jsx
 M frontend/src/Media.jsx
 M frontend/src/Preview.jsx
 M frontend/src/Store.jsx
 M frontend/src/agency.css
 M frontend/src/assets/pages/Login.jsx
 M frontend/src/deck.worker.js
 M frontend/src/pages/shared/ModulePage.jsx
 M frontend/vite.config.js
?? V5-FINAL.md
?? V5-PROGRESS.md
?? V5-REVIEW.md
?? backend/tests/cinematic.cjs
?? backend/tests/measure-local.cjs
?? backend/tests/visual-local.cjs
?? backend/utils/compressedAssets.js
?? backend/utils/design.json
?? backend/utils/geometry.mjs
?? backend/utils/publicSite.js
?? frontend/public/campaign/branding.jpg
?? frontend/public/campaign/cards/booth.jpg
?? frontend/public/campaign/cards/branding.jpg
?? frontend/public/campaign/cards/office.jpg
?? frontend/public/campaign/cards/outdoor.jpg
?? frontend/public/campaign/cards/printing.jpg
?? frontend/public/campaign/cards/shop.jpg
?? frontend/public/campaign/cards/signage.jpg
?? frontend/public/campaign/cards/van.jpg
?? frontend/public/campaign/city-small.jpg
?? frontend/public/campaign/city.jpg
?? frontend/public/campaign/mark.svg
?? frontend/public/campaign/mobile.jpg
?? frontend/public/campaign/outdoor.jpg
?? frontend/public/campaign/printing.jpg
?? frontend/public/campaign/signage.jpg
?? frontend/public/campaign/skyline.jpg
?? frontend/public/campaign/small/branding.jpg
?? frontend/public/campaign/small/outdoor.jpg
?? frontend/public/campaign/small/printing.jpg
?? frontend/public/campaign/small/shop.jpg
?? frontend/public/campaign/small/signage.jpg
?? frontend/src/City.jsx
?? frontend/src/Downloads.jsx
?? frontend/src/Experience.jsx
?? frontend/src/PortfolioRelease.jsx
?? frontend/src/ProductCanvas.jsx
?? frontend/src/WebsiteAdmin.jsx
?? frontend/src/campaign.css
?? frontend/src/cinema.css
?? frontend/src/edition.css
?? frontend/src/management.css
?? frontend/src/renderProduct.js
?? frontend/src/storeContent.js
?? frontend/src/sunset.css

```
