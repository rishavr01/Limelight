# LIMELIGHT V5 local review

## A · Implementation

This is a local review build on the existing React, Vite, Express and MongoDB application. It retains the public storefront, Website Management Centre, unified login, role restrictions and existing ERP routes. New default sections apply when the site has no saved content. Existing publications remain intact. Add sections through the editor to adopt the new defaults selectively. No live data was imported.

## B · Phase status

| Phase | Status | Evidence or remaining scope |
|---|---|---|
|1 Project | Completed and tested | Verified repository, branch, React/Vite, Express, Mongoose and Render build script. Live hosting configuration was unavailable. |
|2 Preservation | Completed and tested | Captured the uncommitted V4 checkpoint. Tests use temporary databases. |
|3 Recordings | Completed and tested | Local AVFoundation extraction at one-second intervals, 54 MP4 frames, 32 screen recording frames and 54 additional reference MOV frames. |
|4 Direction | Partially implemented | Photographic scenes, original cream palette and editorial headings. Final approval pending. |
|5 Tokens | Partially implemented | Existing CSS variables plus typography, fill, border and shadow tokens. Some typography, spacing and breakpoints remain in CSS. |
|6 Navigation | Partially implemented | Floating, solid and translucent modes, active links, service disclosure and keyboard handling. Arbitrary nested navigation groups remain unsupported. |
|7 Hero | Partially implemented | Photo scene, artwork switching, animated traffic and camera, overlay, lighting presets, pointer/scroll movement, studio and video alternatives. No volumetric clouds or continuous solar simulation. |
|8 3D | Partially implemented | CSS perspective and layered lettering, six quality settings and adaptive frame sampling. No WebGL renderer, physically based materials, GLB loader, shader lighting or GPU resource manager. |
|9 Demonstrations | Partially implemented | Ten illustrative sign types, six settings, lighting, angles, comparison and reset. Before/after remains on projects. Live drawing and photometric accuracy are outside the implemented simulation. |
|10 Homepage | Partially implemented | Added editable sections. Approved projects, logos, testimonials and films are absent from the default site. |
|11 Services | Partially implemented | Photos, summaries, quote links, detail pages and Product settings. A custom Product supplies the full case-specific content. |
|12 Portfolio | Partially implemented | Search, filters, image viewer, swipe, comparisons, detail and related links. Public portfolio entries require manual authoring. No ERP project export or automatic exposure. |
|13 Video | Partially implemented | Multiple Video sections form a gallery with poster, category, modal, native playback and keyboard controls. Sample only. No separate captions track manager. |
|14 About | Partially implemented | Editorial layout with existing company modules. Needs approved story, leadership, team imagery and credentials. |
|15 Workshop | Partially implemented | Dedicated route, illustrative production banner and eight stages. No verified facility walkthrough. |
|16 Materials | Partially implemented | Four starting examples, editable rows, service links and optional related Product image. No dedicated per-material media library. |
|17 Clients | Partially implemented | Existing logo and testimonial sections available. No independent approval workflow per testimonial. |
|18 Coverage | Partially implemented | Existing city, location and map links. No interactive region map. |
|19 Contact | Partially implemented | Contact fields, actions and existing enquiry flow. No verified current contact assets or embedded directions map. |
|20 Quotation | Partially implemented | Existing five-step form, area validation, review, upload progress and reference derived from stored submission ID. Photo uploads only. No cross-session form recovery. |
|21 FAQ | Partially implemented | Topic filter, search, native disclosure and quote action. No FAQ schema. |
|22 Footer | Partially implemented | Compact columns, configurable links, social, hours and Login. Column layout remains CSS-controlled. |
|23 Routes | Partially implemented | Additional page routes, custom page slugs and branded missing page. Legal pages, brochures and videos show a contact fallback until supplied. SPA unknown paths can return HTTP 200. |
|24 Management | Partially implemented | Integrated module destinations and section controls in existing editor. No separate dedicated panel for every requested field. |
|25 Builder | Partially implemented | Existing drag, duplicate, undo, redo and preview plus unsaved warning, hidden presets and copy/paste/reset style. No automatic draft persistence or direct canvas editing. |
|26 Hero Studio | Partially implemented | Existing billboard panel expanded with scene quality and media slots. Model selection and calibrated camera paths unavailable. |
|27 Animation | Partially implemented | Existing animation controls plus traffic, environment, camera, reduced motion and scene suspension. No keyframe editor. |
|28 Branding | Partially implemented | Header logo now reaches login and default billboard. No independent login logo. Original logo file pending. |
|29 Media | Partially implemented | Existing Cloudinary and PowerPoint flow retained. New hero and simulator media targets. Live storage, model upload, full metadata sanitization and automatic video encoding unverified or unavailable. |
|30 Publishing | Partially implemented | Version conflict handling, draft isolation, restore and per-page visibility. No global one-click unpublish. |
|31 Responsive | Partially implemented | 13 homepage widths, eight editor widths and selected page checks. Physical devices and all width/page combinations remain untested. |
|32 Performance | Partially implemented | Smaller mobile scene and responsive service images. Desktop and contact transfers increased. |
|33 Accessibility | Partially implemented | Keyboard checks, motion preferences and Lighthouse. No full WCAG or screen-reader certification. |
|34 SEO | Partially implemented | New page metadata options, sitemap and existing structured data. Empty routes need editorial review before indexing. |
|35 ERP | Completed and tested | No business calculation edits. Isolated module, recce and financial regression coverage. |
|36 Login | Completed and tested | Existing unified authentication, dual-role selection, concurrent sessions and delayed 401 checks. |
|37 Data protection | Partially implemented | Existing backend permissions, content validation, media references and draft isolation exercised. No comprehensive independent security assessment. |
|38 Automation | Partially implemented | Extended integration and visual scripts. Some controls lack individual assertions. |
|39 Browser | Partially implemented | Chromium only. No Firefox, WebKit or exhaustive CRUD across every module. |
|40 Visual review | Completed and tested | Local screenshots, comparison, test fixtures and public walkthrough. |
|41 Measurements | Partially implemented | Local timings and Lighthouse. No field INP, physical device or production telemetry. |
|42 Readiness | Partially implemented | Build, lint, syntax, local dependency trees and integration tests. Live Render and Cloudinary verification outstanding. |
|43 Acceptance | Partially implemented | Review build. See incomplete rows and pending assets. |
|44 Execution | Partially implemented | Changes made directly in the existing project. Remaining scope documented here. |
|45 Git | Completed and tested | No commit, push, merge or deployment. |
|46 Report | Completed and tested | This file and the local review directory. |

## C · Visual comparison

Open [the visual review](/private/tmp/ll-v5/index.html) and [the Chromium walkthrough](/private/tmp/ll-v5/review/walkthrough.webm). Move the divider over the approved 1536 × 1024 PNG. The photographic billboard and skyline were generated as a separate scene. The board lettering, navigation, text, cards and links are live. The reference call number was omitted. The floating header follows V5. Type metrics, color, skyline, spotlight positions, curve edges and service imagery differ. Cards begin around y=825 in the render and y=824 in the PNG.

The additional MOV shows side-by-side signage around 0:06, a dark video row near 0:09 and the editor and login near 0:36–0:39. The previous local recording shows the billboard and comparatively sparse About, Workshop and Portfolio pages. The new simulator supports an interactive comparison, multiple sign settings and illustrative backdrops. The workshop now includes a process timeline. No sample projects were inserted into live data.

All paths below are relative to /private/tmp/ll-v5. Reference frames are in reference/0-6.jpg and reference/0-9.jpg. The previous build is in baseline/review-1536.png and baseline/review-390.png. New captures are in review/home.png, home-390.png, menu.png, billboard.png, comparison.png, simulator.png, placement-1.png through placement-5.png, services.png, services-signage-solutions.png, portfolio.png, sample-project.png, sample-videos.png, sample-playback.png, about.png, workshop.png, materials.png, faq.png, contact.png, request-quote.png, footer.png, login.png, builder.png, editor-Billboard.png and editor-Section.png. The sample images show isolated fixtures.

## D · CMS controls

Website Management Centre → Builder. Use the global settings panel for identity and navigation. Select an existing section to edit it. The Overview destinations also open the relevant editor. Save a draft, compare in Preview and publish only after approval. The following verification applies to isolated content only.

| Feature | Administrator control | Verification |
|---|---|---|
| Identity, call link, WhatsApp, header | Global name, phone, phoneLabel, logo, mobileLogo, navigation, header style | Logo add, resize, replace, clear, navigation and links tested. Login logo and all header variants require manual review. |
| Hero and highlights | Hero → Billboard artwork & lighting. Edit features one title and detail per line separated by a vertical bar. | Board text preview and published hero checked. Feature copy uses default render. |
| Scene | Quality, environment, traffic, camera, curves, movement and lighting. Use split and billboard for the photo scene. | Published low, night and traffic off tested. Static fallback verified. Other combinations sampled only. |
| Artwork | Media → section, mobileImage, beforeImage, extraImage, extraImage2. Last slot is the city photograph. | Hero media and library tested. Additional slots wired but not each published in isolation. |
| Services | Services text and overview lines, matching Product image, category and slug | Section revisions, product publish, search and quote path tested. |
| Previews | Simulator boardText, flatLabel, depthLabel and media slots | Section round trip and visitor controls tested. Fixed sign presets and fallback photographs are code-defined. |
| Materials | Materials text rows with name, description, finish, applications, service and specifications | Published edit and visitor selection tested. |
| Workshop | Workshop, Machinery and Process sections | Published content tested. Workshop artwork can be overridden. |
| Portfolio | Portfolio entries and gallery, feature switch, beforeImage, project fields | Draft, publish, search, viewer, restore and keyboard slider checked. |
| Films | Video section, heading, category, poster image, video, order, columns | Two browser fixtures and modal metadata verified. Live Cloudinary playback pending. |
| FAQ, contact and quote | Topic::Question followed by a vertical bar and answer. Contact email and hours. Quotation labels and budget. | Search, keyboard disclosure, submission, draft isolation and existing lead workflow tested. |
| Custom pages and SEO | Section presets → custom slug, page assignment, global SEO settings | Existing page metadata and sitemap tested. New custom slug controls need end-to-end coverage. |
| Layout and motion | Section presets, layout, section animation, global settings | Section styles and animation persistence verified. Style clipboard and presets need individual round trips. |

## E–F · Reproduction and regressions

Final successful runs had exit code 0. The suites are assertion scripts with overlapping coverage. Counts describe distinct reported checks or workflows, without adding them together.

| Command | Scope |
|---|---|
| npm run lint --prefix frontend | oxlint |
| npm run build --prefix frontend | production build and gzip assets |
| npm ls --prefix frontend --depth=0 and npm ls --prefix backend --depth=0 | installed dependency trees, no registry vulnerability scan |
| npm test --prefix backend | four scripts covering area, agency, environment accounts and permissions |
| TEST_BROWSER=true npm test --prefix backend | same four scripts with browser workflows enabled, including 19 ERP screens |
| npm run test:browser --prefix backend | 78 checks, including two sessions, delayed failures, independent logouts, editor widths |
| npm run test:homepage --prefix backend | 37 section round trips, preview, publish, media, navigation, quote, history restore, sitemap |
| node backend/tests/visual-local.cjs | 20 routes, 13 home widths, gallery and project fixtures. PREVIEW_ACCOUNTS set to the isolated accounts file for editor captures. |
| node backend/tests/measure-local.cjs > /private/tmp/ll-v5/metrics.log | two builds, three pages, two conditions |
| git diff --check and git diff --cached --check | whitespace checks |

Backend syntax command

```sh
find backend -path backend/node_modules -prune -o \( -name '*.js' -o -name '*.cjs' -o -name '*.mjs' \) -print0 | xargs -0 -n 1 node --check
```

No final script failures. Earlier iterations caught duplicate footer links, the workshop route, video preload and stale selectors for the previous background and menu. A rebuild interrupted one run. All were rerun after corrections. Firefox and WebKit binaries were absent. The editor and portal tests use Chromium on temporary databases. Live uploads and real-device tests were skipped.

Public paths included /, /services, all four default service detail links, /portfolio, /about, /workshop, /experience, /materials, /faq, /contact, /request-quote, /videos, /downloads, /privacy, /terms, /missing and /login. Project detail and playback were also tested with local fixtures. Homepage widths in pixels were 320, 360, 375, 390, 414, 480, 768, 820, 1024, 1280, 1440, 1920 and 2560. The separate editor suite checks Builder, Products, Media, Enquiries, Accounts and History at eight widths.

ERP screens included employees, attendance, clients, work orders, inventory, suppliers, stock movements, cash flow, purchases, invoices, payments, locations, outlets, payroll, leave, audit logs, notifications, reports and projects. Tests also exercised role dashboards, enquiry conversion, multiple outlets, recce totals, revisions, Excel and PDF. Screen visits do not establish full CRUD coverage.

## G · Performance

Local Lighthouse 13.9.0 default mobile simulation against the isolated homepage, one run per reported build. The performance score changed from 82 to 97. Accessibility, best practices and SEO were 100 in both runs. LCP went from 4.804 to 2.552 seconds, just above the 2.5-second target. CLS was zero in both runs. TBT went from 5 ms to zero. Lighthouse transfer changed from 842,374 to 564,660 bytes. Initial JS went from 401,102 to 412,911 bytes raw and 129,095 to 133,419 bytes gzipped. The optimized mobile city image is approximately 90 KiB. Actual production conditions may differ.

```sh
CHROME_PATH="$(node -p 'require("./backend/node_modules/playwright").chromium.executablePath()')" /private/tmp/limelight-audit/node_modules/.bin/lighthouse http://127.0.0.1:4173/ --chrome-flags="--headless" --quiet --output=json --output-path=/private/tmp/ll-v5/after.json
```

The matching before.json used the saved V4 build before the V5 changes. Separate local Chromium samples used WebGL disabled, an empty site API response and fresh browser contexts. Desktop was 1536 × 1024. Simulated mobile was 390 × 850 with CPU slowed 4×, latency of 80 ms and 600,000 bytes/s downstream. Frame timing samples cover 30 animation frames. Heap values are snapshots. These are neither long-term leak tests nor field INP. See metrics.log for exact readings. No WebGL assets load. The gallery fetches video on demand.

| Build and page | LCP ms | Requests | Bytes | CLS | Mean frame ms | Heap bytes |
|---|---:|---:|---:|---:|---:|---:|
| before / desktop  | 76 | 10 | 840431 | 0 | 16 | 4276183 |
| before / mobile  | 1860 | 10 | 840431 | 0 | 16 | 4277516 |
| before /services desktop  | 72 | 9 | 403587 | 0 | 16 | 3844305 |
| before /services mobile  | 608 | 9 | 403587 | 0 | 16 | 3832869 |
| before /contact desktop  | 48 | 5 | 148197 | 0 | 16 | 4073646 |
| before /contact mobile  | 600 | 5 | 148197 | 0 | 16 | 4046613 |
| after / desktop  | 72 | 12 | 932678 | 0 | 16 | 4474444 |
| after / mobile  | 1144 | 11 | 420719 | 0 | 16 | 4470819 |
| after /services desktop  | 56 | 10 | 469612 | 0 | 16 | 4057055 |
| after /services mobile  | 672 | 10 | 327797 | 0 | 16 | 4052791 |
| after /contact desktop  | 52 | 6 | 269560 | 0 | 16 | 4147701 |
| after /contact mobile  | 632 | 6 | 186556 | 0 | 16 | 4117080 |

## H–J · Security, files and data

Public rendering uses the published site endpoint and existing media IDs. The test suites checked website/ERP isolation, permissions, hidden content, draft separation, validation and media deletion protection. The new screens do not publish ERP records. Authentication clients and role middleware remain in place. The editor uses existing version documents and the additional validated design choices in backend/utils/design.json. New routes use the existing SPA fallback. No V5 database migrations, new API endpoints, account changes, production writes or new runtime dependencies were required.

The following complete Git inventory includes earlier uncommitted work. V5 work touched the site route and sitemap, three regression scripts, the new measurement and visual scripts, design choices, index markup, App, Store, WebsiteAdmin, Login, Media, City, Experience, storeContent, sunset and cinema styles and campaign assets. Other listed local changes were already present.

```text
 M backend/routes/site.js
 M backend/server.js
 M backend/tests/agency.cjs
 M backend/tests/browser-auth.cjs
 M backend/tests/homepage.cjs
 M backend/tests/preview.cjs
 M frontend/index.html
 M frontend/src/App.jsx
 M frontend/src/Field.jsx
 M frontend/src/Media.jsx
 M frontend/src/Preview.jsx
 M frontend/src/Store.jsx
 M frontend/src/agency.css
 M frontend/src/assets/pages/Login.jsx
 M frontend/src/deck.worker.js
 M frontend/vite.config.js
?? V5-REVIEW.md
?? backend/tests/measure-local.cjs
?? backend/tests/visual-local.cjs
?? backend/utils/compressedAssets.js
?? backend/utils/design.json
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
?? frontend/src/WebsiteAdmin.jsx
?? frontend/src/campaign.css
?? frontend/src/cinema.css
?? frontend/src/edition.css
?? frontend/src/management.css
?? frontend/src/storeContent.js
?? frontend/src/sunset.css
```

## K–M · Remaining inputs, Git and local review

Confirm the actual logo, contact numbers, business locations, coverage, production capabilities and copy before publication. Supply approved projects, team images, client marks, testimonials, manufacturing footage, brochures, terms and privacy text. Illustrative images are generated assets. The default brand treatment is text. No illustrative phone number was used.

Repository origin https://github.com/rishavr01/Limelight.git. Branch feature/outlet-recce-store at 192ccb09059b630d11ab17bab099804bf2463063. Working tree remains dirty and unstaged. No commits, pushes, merges, deployment or production environment changes.

The V4 checkpoint is /private/tmp/ll-v5/checkpoint.tgz. It contains the then-modified and untracked files, including work predating V5. The corresponding built frontend is in /private/tmp/ll-v5/base. To roll back selectively, extract the checkpoint into a fresh temporary directory, compare changed paths with the current tree and apply only the desired hunks. Review new files against files.txt before removing any. Avoid restoring the whole tree over unrelated work. Temporary review files may disappear after system cleanup.

Run from /Users/krish/Limelight

```sh
npm run build --prefix frontend
npm run preview:isolated --prefix backend
```

This serves the built frontend and temporary backend together at http://127.0.0.1:4173/. Use /login?portal=website with the temporary accounts file named in server output. Never share the accounts file. For editor screenshots, set PREVIEW_ACCOUNTS to that file path before running node backend/tests/visual-local.cjs in another terminal. For separate development servers use npm run dev --prefix backend and npm run dev --prefix frontend in two shells with a configured development database. The Vite default is http://localhost:5173/. Keep live credentials out of local testing.
