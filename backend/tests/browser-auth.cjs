// Browser regression test: ERP-only unified login, root redirects, four role
// dashboards, removed website/storefront routes, noindex, no runtime errors.
process.env.SERVE_FRONTEND = "true";
process.env.JWT_SECRET = "browser-regression-secret";
const { MongoMemoryServer } = require("mongodb-memory-server-core");
const m = require("mongoose");
const { server } = require("../server");
const User = require("../models/User");

const PW = "BrowserPass12345!";

async function run() {
  const db = await MongoMemoryServer.create();
  await m.connect(db.getUri());
  await User.create({ name: "ERP Admin", email: "erp@browser.test", password: PW, role: "super_admin", status: "active", isFirstLogin: false });
  await User.create({ name: "Office", email: "office@browser.test", password: PW, role: "office_admin", status: "active", isFirstLogin: false });
  await User.create({ name: "Godown", email: "godown@browser.test", password: PW, role: "godown_admin", status: "active", isFirstLogin: false });
  await User.create({ name: "Staff", email: "staff@browser.test", password: PW, role: "employee", status: "active", isFirstLogin: false });
  // Legacy website-only account must be rejected from ERP.
  await m.connection.db.collection("users").insertOne({
    name: "Web Admin",
    email: "web@browser.test",
    password: require("bcryptjs").hashSync(PW, 4),
    role: "website_admin",
    websitePermissions: ["content", "publish", "media", "enquiries"],
    status: "active",
    isFirstLogin: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  server.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const base = "http://127.0.0.1:" + server.address().port;

  const { chromium } = require("playwright");
  let browser;
  try {
    browser = await chromium.launch({ channel: "chromium" });
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push("PAGE ERROR: " + e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error" && !msg.text().includes("Failed to load resource")) errors.push("CONSOLE ERROR: " + msg.text());
    });
    page.on("response", (res) => {
      // The expected rejection of a website-only login is a 403; ignore it here.
      if (res.status() === 401 || res.status() === 403) {
        if (res.url().includes("/api/auth/login") && res.status() === 403) return;
        errors.push("HTTP " + res.status() + " " + res.url());
      }
    });

    async function submit(email, password) {
      await page.locator("input[name=email]").fill(email);
      await page.locator("input[name=password]").fill(password);
      await page.locator("button[type=submit]").click();
    }
    const body = () => page.locator("body").textContent().catch(() => "");

    let pass = true;
    const check = (cond, msg) => { console.log((cond ? "  \u2713" : "  \u2717") + " " + msg); if (!cond) pass = false; };

    // Unauthenticated / redirects to /login, with noindex.
    await page.goto(base + "/", { waitUntil: "networkidle" });
    await page.waitForURL("**/login", { timeout: 5000 });
    check(page.url().endsWith("/login"), "unauthenticated / redirects to /login");
    check((await page.locator('meta[name="robots"]').getAttribute("content")) === "noindex, nofollow, noarchive", "ERP shell is noindex");

    // ERP login -> /erp.
    await submit("erp@browser.test", PW);
    await page.waitForURL("**/erp", { timeout: 5000 });
    await page.locator(".erp-layout").waitFor({ timeout: 5000 });
    check((await page.locator(".erp-layout").count()) > 0, "ERP login -> /erp dashboard");
    check(!(await body()).includes("Website Administration"), "no website branding after ERP login");

    // Authenticated / redirects to /erp.
    await page.goto(base + "/", { waitUntil: "networkidle" });
    await page.waitForTimeout(400);
    check(page.url().endsWith("/erp"), "authenticated / redirects to /erp");

    // Website-only account is rejected from ERP (clear any prior ERP session first).
    await page.evaluate(() => localStorage.clear());
    await page.goto(base + "/login", { waitUntil: "networkidle" });
    await submit("web@browser.test", PW);
    await page.waitForTimeout(1500);
    check(page.url().endsWith("/login"), "website-only login does not enter ERP");
    check((await body()).includes("Access denied") || (await body()).includes("Invalid email or password"), "website-only login shows an error");
    await page.goto(base + "/erp", { waitUntil: "networkidle" });
    await page.waitForTimeout(500);
    check(page.url().endsWith("/login"), "website-only session cannot open /erp");

    // Removed website routes do not render the storefront/CMS.
    for (const route of ["/store-admin", "/store-admin/login", "/services", "/portfolio", "/about", "/request-quote"]) {
      await page.goto(base + route, { waitUntil: "networkidle" });
      await page.waitForTimeout(300);
      const txt = await body();
      check(!/\.agency\.centre/.test(txt) && !/Making Brands Visible/.test(txt), "removed route " + route + " exposes no storefront/CMS");
    }

    // All four role dashboards render with content and no error state.
    const dashboards = [
      ["erp@browser.test", "Business Overview"],
      ["office@browser.test", "Office Overview"],
      ["godown@browser.test", "Godown Overview"],
      ["staff@browser.test", "My Overview"],
    ];
    for (const [email, title] of dashboards) {
      await page.goto(base + "/login", { waitUntil: "networkidle" });
      await submit(email, PW);
      await page.waitForURL("**/erp", { timeout: 5000 });
      await page.locator(".erp-layout").waitFor({ timeout: 5000 });
      await page.waitForTimeout(800);
      check((await body()).includes(title), email + " dashboard renders (" + title + ")");
      check(!/unable to load dashboard|failed to load/i.test(await body()), email + " dashboard has no error state");
    }

    // ERP modules load with real data.
    await page.goto(base + "/login", { waitUntil: "networkidle" });
    await submit("erp@browser.test", PW);
    await page.waitForURL("**/erp", { timeout: 5000 });
    for (const route of ["/projects", "/outlets", "/recce", "/enquiries", "/employees", "/inventory", "/invoices", "/payroll", "/reports"]) {
      await page.goto(base + route, { waitUntil: "networkidle" });
      await page.waitForTimeout(900);
      const erp = (await page.locator(".erp-layout").count()) > 0;
      const hasTableOrData = (await page.locator("table, .module-table, .dashboard-stats-grid, .agency").count()) > 0;
      const errText = await body();
      check(erp && hasTableOrData && !/unable to load dashboard|failed to load/i.test(errText), "ERP module " + route + " renders with content");
    }

    // Mobile viewport has no horizontal overflow on login and a module.
    const mobile = await context.newPage();
    await mobile.setViewportSize({ width: 390, height: 844 });
    const mobileErrors = [];
    mobile.on("pageerror", (e) => mobileErrors.push(e.message));
    await mobile.goto(base + "/login", { waitUntil: "networkidle" });
    check(await mobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "mobile /login no horizontal overflow");
    await mobile.goto(base + "/erp", { waitUntil: "networkidle" });
    await mobile.waitForTimeout(800);
    check(await mobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "mobile /erp no horizontal overflow");
    check(mobileErrors.length === 0, "mobile runtime errors absent");

    // A second tab keeps a single ERP token and does not leak a website token.
    check((await page.evaluate(() => !!localStorage.getItem("limelight_website_token"))) === false, "no website token in storage");

    check(errors.length === 0, "no unexpected console/page/HTTP errors (" + errors.length + ")");
    if (errors.length) console.log("  errors:", errors);

    console.log(pass ? "BROWSER REGRESSION: PASSED" : "BROWSER REGRESSION: FAILED");
    process.exitCode = pass ? 0 : 1;
  } finally {
    await browser?.close();
    server.close();
    await m.disconnect();
    await db.stop();
  }
}

run().catch((e) => { console.error(e); process.exitCode = 1; });