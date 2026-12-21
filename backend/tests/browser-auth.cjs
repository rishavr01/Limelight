// Browser regression test: unified login, simultaneous ERP + Website Admin sessions
// in ONE browser profile, independent logout, failed-login non-interference,
// no runtime errors, mobile viewport.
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
  await User.create({ name: "Web Admin", email: "web@browser.test", password: PW, role: "website_admin", websitePermissions: ["content","publish","media","enquiries"], status: "active", isFirstLogin: false });

  server.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const base = "http://127.0.0.1:" + server.address().port;

  const { chromium } = require("playwright");
  let browser;
  try {
    browser = await chromium.launch({ channel: "chromium" });




    // ONE browser profile (single localStorage) to prove simultaneous sessions in one browser.
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push("PAGE ERROR: " + e.message));
    page.on("console", (msg) => {
      // Browser "Failed to load resource" echoes HTTP responses tracked by the response listener.
      if (msg.type() === "error" && !msg.text().includes("Failed to load resource")) errors.push("CONSOLE ERROR: " + msg.text());
    });
    page.on("response", (res) => {
      if (res.status() === 401 || res.status() === 403) {
        const expected = res.status() === 401 && (res.url().includes("/api/auth/login") || res.headers()["x-test"] === "stale");
        if (!expected) errors.push("HTTP " + res.status() + " " + res.url());
      }
    });

    async function submit(email, password) {
      await page.locator("input[name=email]").fill(email);
      await page.locator("input[name=password]").fill(password);
      await page.locator("button[type=submit]").click();
    }
    const body = () => page.locator("body").textContent().catch(() => "");

    let pass = true;
    const check = (cond, msg) => { console.log((cond ? "  ✓" : "  ✗") + " " + msg); if (!cond) pass = false; };

    // ERP login first
    await page.goto(base + "/login", { waitUntil: "networkidle" });
    check(!(await body()).includes("Website Administration") && !(await body()).includes("ERP Management"), "login hides workspace names before authentication");
    await submit("erp@browser.test", PW);
    await page.getByRole("button", { name: "ERP Management" }).click();
    await page.waitForURL("**/erp", { timeout: 5000 });
    await page.locator(".erp-layout").waitFor({ timeout: 5000 });
    check((await page.locator(".erp-layout").count()) > 0, "ERP login -> /erp dashboard");
    check(!(await body()).includes("Use the correct sign-in portal"), "no portal 403 on ERP dashboard");

    // While ERP is logged in, switch workspace to Website Administrator and log in (must NOT log out ERP)
    await page.goto(base + "/login?portal=website", { waitUntil: "networkidle" });
    check(!(await body()).includes("Website Administration"), "legacy preference does not expose workspace before authentication");
    await submit("web@browser.test", PW);
    await page.waitForURL("**/store-admin", { timeout: 5000 });
    await page.locator(".agency.centre .centre-heading").waitFor({ timeout: 5000 });
    check((await page.locator(".agency.centre").count()) > 0, "website login -> /store-admin CMS");

    // Simultaneous: ERP still active in the SAME browser profile
    await page.goto(base + "/erp", { waitUntil: "networkidle" });
    check((await page.locator(".erp-layout").count()) > 0, "ERP session still active simultaneously (same browser)");

    // Independent logout: log out Website Admin, ERP must remain
    await page.goto(base + "/store-admin", { waitUntil: "networkidle" });
    const ws = page.locator("text=Sign out").first();
    if ((await ws.count()) > 0) { await ws.click(); await page.waitForTimeout(1000); }
    await page.goto(base + "/erp", { waitUntil: "networkidle" });
    check((await page.locator(".erp-layout").count()) > 0, "ERP still active after website logout (independent)");

    // Failed login must not clear the ERP session
    await page.goto(base + "/login?portal=website", { waitUntil: "networkidle" });
    await submit("web@browser.test", "WrongPass123!");
    await page.waitForTimeout(1500);
    check((await body()).includes("Invalid email or password") || (await body()).includes("check your credentials"), "failed login shows error");
    await page.goto(base + "/erp", { waitUntil: "networkidle" });
    check((await page.locator(".erp-layout").count()) > 0, "ERP session NOT cleared by failed website login");

    // ERP logout must not clear website (re-login website after ERP logout)
    await page.goto(base + "/login", { waitUntil: "networkidle" });
    await submit("erp@browser.test", PW);
    await page.getByRole("button", { name: "ERP Management" }).click();
    await page.waitForURL("**/erp", { timeout: 5000 });
    // logout ERP
    await page.locator(".profile-button").click();
    await page.waitForTimeout(500);
    const es = page.locator("text=Sign out").first();
    if ((await es.count()) > 0) { await es.click(); await page.waitForTimeout(1000); }
    check(page.url().includes("/login"), "ERP logout -> /login");
    // re-login website and confirm it still works independently
    await page.goto(base + "/login?portal=website", { waitUntil: "networkidle" });
    await submit("web@browser.test", PW);
    await page.waitForURL("**/store-admin", { timeout: 5000 });
    await page.locator(".agency.centre .centre-heading").waitFor({ timeout: 5000 });
    check((await page.locator(".agency.centre").count()) > 0, "website login works independently after ERP logout");

    // Refresh preserves the website session
    await page.reload({ waitUntil: "networkidle" });
    check((await page.locator(".agency.centre").count()) > 0, "website persists after refresh");

    // ERP modules load with real data / layout and no runtime errors (logged in as ERP super_admin)
    await page.goto(base + "/login", { waitUntil: "networkidle" });
    await submit("erp@browser.test", PW);
    await page.getByRole("button", { name: "ERP Management" }).click();
    await page.waitForURL("**/erp", { timeout: 5000 });
    for (const route of ["/projects", "/outlets", "/recce", "/employees", "/inventory", "/invoices", "/payroll", "/reports"]) {
      await page.goto(base + route, { waitUntil: "networkidle" });
      await page.waitForTimeout(900);
      const erp = (await page.locator(".erp-layout").count()) > 0;
      const hasTableOrData = (await page.locator("table, .module-table, .dashboard-stats-grid, .agency").count()) > 0;
      const errText = await body();
      const noFakeZeroError = !/unable to load dashboard|failed to load/i.test(errText);
      check(erp && hasTableOrData && noFakeZeroError, `ERP module ${route} renders with content (no error)`);
    }
    // Dashboard stats are real (loaded from API), not a fake-zero error state
    await page.goto(base + "/erp", { waitUntil: "networkidle" });
    await page.waitForTimeout(1200);
    const dashBody = await body();
    check(!/unable to load dashboard|failed to load dashboard/i.test(dashBody), "ERP dashboard loads real stats (no error state)");

    // CMS sections load under /store-admin as website admin
    await page.goto(base + "/store-admin", { waitUntil: "networkidle" });
    check((await page.locator(".agency.centre").count()) > 0, "CMS loads");
    const cmsTabs = await page.locator(".agency .tools button, .agency [role=tab]").count();
    check(cmsTabs > 0, "CMS section navigation present (" + cmsTabs + " tabs)");

    // Mobile viewport
    const mobile = await context.newPage();
    await mobile.setViewportSize({ width: 390, height: 844 });
    const mobileErrors = [];
    mobile.on("pageerror", (e) => mobileErrors.push(e.message));
    await mobile.goto(base + "/login", { waitUntil: "networkidle" });
    const noHScroll = await mobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    check(noHScroll, "mobile /login no horizontal overflow");
    for (const tab of ["Builder", "Products", "Media", "Enquiries", "Accounts", "History"]) {
      if (tab === "Builder") await mobile.goto(base + "/store-admin", { waitUntil: "networkidle" });
      await mobile.getByRole("button", { name: tab, exact: true }).click();
      await mobile.waitForLoadState("networkidle");
      for (const width of [320, 360, 390, 414, 768, 1024, 1440, 1920]) {
        await mobile.setViewportSize({ width, height: 900 });
        const fits = await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
        check(fits, tab + " fits " + width);
        if (!fits) console.log("  overflow elements:", await mobile.evaluate(() => [...document.querySelectorAll("body *")].map(el=>({tag:el.tagName,cls:typeof el.className==="string"?el.className:"",label:el.getAttribute("aria-label")||el.getAttribute("title")||el.getAttribute("name")||"",right:Math.round(el.getBoundingClientRect().right),width:Math.round(el.getBoundingClientRect().width),parents:(()=>{const rows=[];for(let p=el.parentElement;p&&rows.length<4;p=p.parentElement)rows.push({tag:p.tagName,cls:typeof p.className==="string"?p.className:"",width:Math.round(p.getBoundingClientRect().width),scroll:p.scrollWidth});return rows})()})).filter(row=>row.right>innerWidth+1).sort((a,b)=>b.right-a.right).slice(0,8)));
      }
      await mobile.setViewportSize({ width: 390, height: 844 });
    }
    check(mobileErrors.length === 0, "mobile runtime errors absent");
    await mobile.close();

    check((await body()).includes("Web Admin ·"), "CMS shows website identity during concurrent ERP login");
    // A second tab replaces the token after a request leaves but before its 401 arrives.
    for (const [key, email, website] of [
      ["limelight_token", "erp@browser.test", false],
      ["limelight_website_token", "web@browser.test", true],
    ]) {
      const old = await page.evaluate(k => localStorage.getItem(k), key);
      const response = await context.request.post(base + "/api/auth/login", { data: { email, password: PW } });
      const login = await response.json();
      const sessionResponse = login.selectionRequired
        ? await context.request.post(base + "/api/auth/select-workspace", { data: { challenge: login.challenge, workspace: website ? "website" : "erp" } })
        : response;
      const { token } = await sessionResponse.json();
      let intercepted = false;
      const stale = async route => {
        if (route.request().headers().authorization !== "Bearer " + old) return route.continue();
        intercepted = true;
        await page.evaluate(([k, t]) => localStorage.setItem(k, t), [key, token]);
        await route.fulfill({ status: 401, headers: { "x-test": "stale" }, json: {} });
      };
      await page.route("**/api/auth/me", stale);
      await page.goto(base + "/login", { waitUntil: "networkidle" });
      await page.unroute("**/api/auth/me", stale);
      check(intercepted && token && token !== old && await page.evaluate(k => localStorage.getItem(k), key) === token,
        key + " survives delayed 401");
    }
    await page.goto(base + "/erp", { waitUntil: "networkidle" });
    await page.locator(".profile-button").click();
    await page.getByText("Sign out", { exact: true }).first().click();
    await page.waitForURL("**/login");
    await page.goto(base + "/store-admin", { waitUntil: "networkidle" });
    check((await body()).includes("Web Admin ·"), "active website session survives ERP logout");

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
