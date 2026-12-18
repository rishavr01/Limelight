# Limelight agency upgrade

Branch `feature/outlet-recce-store` is a local review build. No production migration, upload, push or deployment took place.

## Getting started in the application

A Super Admin can open Website management from the ERP or sign in through `/store-admin/login`. In Accounts, create a website administrator and select permissions. Content enables the editor and library. Add Media for uploads and Publish for publishing. Enquiries grants restricted access to incoming customer requests. Leave out permissions that the administrator does not need.

In **Import PowerPoint**, select a .pptx file. The presentation stays on the device. The browser extracts slide text and JPEG, PNG and WebP files. Review the pictures at full size and remove private information from text before selecting anything. Upload only approved public pictures. They are re-encoded before upload to remove metadata. Screenshots, visible GPS overlays, financial figures, client details and identity documents still need human review. Adding edited slide text opens it as a hidden section. The importer remains mounted across tabs. Extraction runs in a worker. Common slide text and picture boxes are shown in their approximate positions, with source slide numbers next to extracted images. The importer flags some sensitive phrases and coordinate patterns. Local image OCR is offered only if the browser provides TextDetector. The review is manual and no unapproved slide is published automatically.

Use **Media** to assign the logo, favicon, portfolio images or media for a selected section. Use Replace in editor to upload a new file and change all uses of the selected asset in the current draft. This leaves older versions intact. Delete requests permanent provider deletion of an unused public asset and archives its library entry after the provider responds. Saved versions protect referenced media, including old drafts. Public library files can be reachable through Cloudinary even before publication. Keep confidential materials outside the public library.

The builder supports section editing, ordering, duplication, hiding and deletion. Custom sections use a 12-column grid with per-section width, spacing, font, colour, anchor and page settings. Named groups allow more than one gallery, hero sequence or client strip. Page navigation can override the shared menu. Form labels, footer links and floating enquiry text are editable. The live preview renders the draft at 1440, 768 or 390 CSS pixels and scales it to fit. It intercepts links and disables submission. Preview, save drafts and publish separately. History pages through saved versions in batches of 20, compares values against the editor, and restores versions into the editor. Saves carry a base version. A stale editor receives HTTP 409. Refresh history, compare, and reconcile edits before saving again. SiteVersion uses a unique sparse parent index. Ensure this index exists before concurrent editing in environments that disable Mongoose index creation. Publish it to make it live. The last published version is read on page load. No real deck was available during development. The default site uses supplied information, typographic branding and the ERP colours. Client names, testimonials, project photos, logos and phone numbers have not been invented.

## ERP audit and relationships

The project was a string on WorkOrder. The schema had an embedded outlets array, but the shared form omitted it. A separate Outlet collection held an optional reverse work order reference. The project and outlet names did not have a common reference in the form, list or reporting paths. Location already supported a state, city and area hierarchy.

The new Project collection references one Client and multiple existing Locations. Outlet references Project and Location. WorkOrder retains its project name and embedded legacy outlets and adds project, location and outlet references. Invoice retains its existing totals and tax logic. An imported outlet supplies a measurement snapshot and quantity. Rates are still entered through the financial workflow. The quotation collection stores separate finalized lines, measurements and rates.

Names alone cannot reliably identify legacy relationships. No automatic backfill was run. Existing projects represented only by text will not contribute to the new project counts until linked. Create or select the project with its locations, attach matching outlets, then edit old work orders to select the matching references. Explicitly assign field employees on the outlet. Work order assignment is separate. Each linked work order has one primary outlet. Projects can have multiple outlets and each outlet can have multiple work orders.

Recce rows, review state, photos, revision and activity history are embedded in Outlet. Width and height are in decimal feet with optional additional inches below 12. Decimal inputs have a six-place limit. Exact integer arithmetic rounds totals once at display precision. Project totals sum underlying measurements once per outlet, including saved drafts. Submitted and approved sites count as measured. Completed and verified sites count as installed. An employee sees only active sites directly assigned to them. Managers can return submissions to draft. A revision conflict requires a reload and reconciliation.

WebsiteEnquiry, SiteVersion and SiteMedia are new collections. The existing User collection gains website permissions and the website_admin role. Existing JWT authentication, audit logs, notifications, Cloudinary, inventory, attendance, payroll, leave, purchase, payment and work evidence modules remain in use. Only approved enquiries can convert. Conversion reserves stable document IDs for retries on standalone MongoDB. This is a sequence of writes, not a cross-collection transaction.

## Routes and access

Public pages are `/`, `/about`, `/services`, `/portfolio`, `/contact` and `/request-quote`. ERP routes include `/login`, `/erp`, `/projects`, `/outlets`, `/recce`, `/work-orders`, `/enquiries` and existing modules. The website portal uses `/store-admin/login` and `/store-admin`. The portals share the existing JWT session in each browser profile.

| API under /api | Access and purpose |
| --- | --- |
| GET /site, POST /site/enquiries | Public published content and rate-limited enquiries |
| GET /site/enquiries, PUT /site/enquiries/:id | Office and Super Admin, plus limited website enquiry access with permission |
| POST /site/enquiries/:id/estimate and /convert | Office and Super Admin estimates and approved conversions |
| GET and POST /site/versions, GET /site/history | Content managers, with publish permission required for publication |
| GET and POST /site/media, PUT /site/media/:id | Content access for list and media permission for changes |
| GET and POST /site/admins | Super Admin only, including access reset and activation |
| GET and POST /records/projects, PUT /records/projects/:id | Office and Super Admin project management |
| GET /field, PUT /field/:id, POST /field/:id/photos | Managers and assigned employees, with manager-only approval |
| GET and POST /field/:id/quotes | Office and Super Admin only |
| Existing auth, records, dashboard, reports and work image routes | Updated portal checks, assignments, outlet references, totals and snapshots |

Godown users retain inventory access and see assigned work orders. Website administrators cannot access ERP resources or the ERP socket. Media for Recce and enquiry references uses authenticated Cloudinary delivery. Existing work evidence continues to use its existing storage configuration.

## Configuration and release checks

Backend uses MONGO_URI, JWT_SECRET, CLIENT_URL and optional PORT. INITIAL_ADMIN_SETUP_KEY is only for existing initial setup. Cloudinary requires CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET. The frontend uses VITE_API_URL including /api when specified. The production build defaults to same-origin /api and development defaults to localhost port 5000. Keep secrets server-side. The frontend build needs access to backend/utils/area.mjs from the same checkout. Configure SPA route fallback, CORS, API base URL and proxy-aware rate limiting in the target environment. WhatsApp and Google Maps are CMS settings.

## Render configuration

The existing Render service settings have not been inspected or modified. These are alternative configurations for the branch.

- **One Web Service** — Use the repository root. The build command is `npm run build:render` and the start command is `npm start`. The root start script enables SERVE_FRONTEND and runs the backend package. Leave VITE_API_URL unset for same-origin requests. CLIENT_URL should equal the public HTTPS origin without a trailing slash. Use `/api/health` as the health endpoint. Express serves frontend/dist and handles direct SPA navigation while preserving API and Socket.IO routes.
- **Static Site and Web Service** — Keep the frontend build at the repository root to include backend/utils/area.mjs. The Static Site build is `npm ci --prefix frontend --include=dev && npm run build` with publish directory `frontend/dist`. Configure a rewrite from `/*` to `/index.html`. Set VITE_API_URL to the backend public HTTPS URL ending in /api when building. For the backend use the backend root, `npm ci --omit=dev` and `npm start`, with SERVE_FRONTEND unset and CLIENT_URL matching the frontend origin. Keep database, signing and provider secrets in backend environment settings only.

The root Render build passed in a clean temporary source copy using cached packages. Combined hosting passed the isolated browser suite with direct page loads, health checks, Socket.IO and HTTP 404 responses for unknown API and static asset requests. Live Render networking, service configuration and split-host integration are unverified. No deployment was initiated.

## Local verification on 18 December 2026

The API and Chromium suite ran against the actual Express and Socket.IO application and a disposable local MongoDB instance. It used randomly generated test accounts and synthetic business records. No production credentials, database or real customer data were used. The harness uses the frontend production build and requires a same-origin API, local Chromium and a MongoDB binary.

| Check | Observed result |
| --- | --- |
| Build and static checks | Frontend production build passed. Frontend lint finished without warnings. Backend JS, CJS and MJS syntax, measurement arithmetic tests and Git whitespace checks passed. |
| CMS | Tested draft isolation, publication, rejected stale saves, live heading changes, revision comparison, synthetic PowerPoint slide import and desktop, tablet and mobile frame widths. |
| Media | Multipart upload, logo replacement, portfolio addition and removal, deletion of an unused file and refusal to delete a referenced file passed with a simulated provider. |
| Roles | Both sign-in screens, website account deactivation, ERP API restrictions, denied website socket connection, denied unauthorised CMS access and employee outlet restrictions passed. |
| Website enquiries | A browser quotation submission appeared in the ERP inbox. Estimate, approval, conversion, duplicate prevention and real local socket notification delivery passed. |
| Outlets | Project creation with an inline outlet, searchable project list, work order selection and report by outlet name passed. |
| Recce | The basic editor shows width, height and computed square feet. Quantity, inches and notes are optional. Multiple rows produced 118.00 sq ft. Adding 150 and 200 produced 468.00 sq ft in the database-backed API. The assigned employee saw only 118.00. Edits, deletions, invalid entries, stale revisions, reload and downloads passed. |
| Finance | Applying a rate of 50 to 118 sq ft yielded 5,900. The released invoice retained its amount after a Recce edit. A payment of 100 left 5,800 outstanding. |
| ERP | Chromium opened 19 module screens plus dashboard, enquiry inbox and Recce. Tested supplier and inventory creation, purchase order placement and receipt, stock issue, attendance check-in and checkout, leave review, payroll approval and payment, cash entries, audit logs, notifications and all six legacy report types. No browser console errors occurred on the exercised paths. |
| Storefront | Checked 390, 768 and 1200 pixel widths for horizontal overflow, mobile menu sizing, billboard interaction and reduced-motion fallback. Performance measurements are local Chromium timings until the hero becomes visible, using the default storefront without real portfolio assets. The combined hosting run measured 119 ms on the first load, then 32, 35 and 38 ms at the three widths. The browser reported 525,154 transferred resource bytes. These figures do not predict public network performance. |

## Local preview and release blockers

The local preview entry point is backend/tests/preview.cjs. It uses loopback, an isolated MongoDB process, a temporary media directory and generated sign-ins stored in a temporary owner-only accounts file. It does not load backend/.env. The test application ran during verification and then stopped. Automatic approval review rejected the persistent preview launch because the Codex account session could not refresh. There is currently no verified persistent preview URL.

- The real PowerPoint was absent from the workspace, attachments and searched home directories. No actual company logo, client list or project photography was imported or reviewed for GPS overlays or confidential details. Do not publish the default content as a verified portfolio.
- All three Cloudinary settings were empty. No real Cloudinary upload, replacement, deletion, video transformation or private image delivery was attempted. Live provider verification requires a nonproduction account.
- Slide layout review approximates standard text and picture shapes. It does not recreate PowerPoint masters, grouped transformations, charts or animations. OCR availability varies by device. Human review is required even when no warning appears.
- The section editor provides a responsive grid. It does not allow arbitrary HTML or scripts. Changes to grouped sections share styling from the first item. History comparison is positional. Simultaneous changes require manual reconciliation.
- Individual site and project views use scoped queries. The all-sites report still reads every permitted measurement. Inline creation uses separate saves, which may leave the first record available for reuse if a subsequent save fails. Enquiry conversion uses resumable writes. Review concurrency and load with representative staging data.
- Tests exercised selected workflows and module navigation. Full role-by-role regression, physical devices, non-Latin PDF font coverage, restart durability, real camera uploads, large live portfolios and production network performance remain unverified.

## Files

Added

- AGENCY-UPGRADE.md
- backend/models/Project.js
- backend/routes/field.js
- backend/routes/site.js
- backend/tests/agency.cjs
- backend/tests/area.mjs
- backend/tests/preview.cjs
- backend/utils/agency.js
- backend/utils/area.mjs
- backend/utils/relationships.js
- frontend/src/Field.jsx
- frontend/src/Media.jsx
- frontend/src/Preview.jsx
- frontend/src/Store.jsx
- frontend/src/agency.css
- frontend/src/context/session.js
- frontend/src/deck.js
- frontend/src/deck.worker.js
- frontend/src/pdf.js

Modified

- package.json
- backend/controllers/authController.js
- backend/controllers/erpController.js
- backend/controllers/reportController.js
- backend/middleware/authMiddleware.js
- backend/models/Invoice.js
- backend/models/Outlet.js
- backend/models/User.js
- backend/models/WorkOrder.js
- backend/package-lock.json
- backend/package.json
- backend/routes/workImageRoutes.js
- backend/server.js
- frontend/package-lock.json
- frontend/package.json
- frontend/src/App.jsx
- frontend/src/assets/pages/Login.jsx
- frontend/src/context/AuthContext.jsx
- frontend/src/layouts/DashboardLayout.jsx
- frontend/src/pages/shared/AuditLogs.jsx
- frontend/src/pages/shared/Dashboard.jsx
- frontend/src/pages/shared/ModulePage.jsx
- frontend/src/pages/shared/Notifications.jsx
- frontend/src/pages/shared/Reports.jsx
- frontend/src/services/api.js
- frontend/vite.config.js
