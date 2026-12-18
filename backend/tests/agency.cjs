// Isolated MongoDB and optional Chromium against the production build. Never load dotenv.
const assert = require("node:assert/strict"),
  m = require("mongoose"),
  { randomUUID } = require("crypto");
const { MongoMemoryServer } = require("mongodb-memory-server-core");
const User = require("../models/User");
let db, server, browser;
async function test() {
  process.env.SERVE_FRONTEND = process.env.TEST_BROWSER ? "true" : "false";
  process.env.JWT_SECRET = randomUUID();
  for (const k of Object.keys(process.env)) if (k.startsWith("CLOUDINARY")) delete process.env[k];
  db = await MongoMemoryServer.create();
  await m.connect(db.getUri());
  const { app, server: actual } = require("../server");
  server = actual.listen(0, "127.0.0.1");
  await require("events").once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  const password = randomUUID();
  async function call(url, token, body, method = body ? "POST" : "GET", status) {
    if (url === "site/versions" && body && body.baseVersion === undefined)
      body.baseVersion = (await m.model("SiteVersion").findOne().sort("-_id"))?.id || "initial";
    const res = await fetch(base + "/api/" + url, {
      method,
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    assert(status ? res.status === status : res.ok, url + " " + res.status + " " + text.slice(0, 120));
    return text.startsWith("{") || text.startsWith("[") ? JSON.parse(text) : text;
  }
  const login = async (role, website = false) =>
    (await call("auth/login", null, { email: role + "@test.invalid", password, website })).token;
  for (const role of ["super_admin", "employee", "office_admin", "godown_admin"])
    await User.create({ role, name: role, password, email: role + "@test.invalid", isFirstLogin: false });
  const admin = await login("super_admin"),
    emp = await login("employee");
  await call("site/admins", admin, {
    name: "Content",
    email: "website_admin@test.invalid",
    password,
    status: "active",
    websitePermissions: ["content", "publish", "media"],
  });
  const web = await login("website_admin", true);
  const office = await login("office_admin"),
    godown = await login("godown_admin");
  for (const token of [office, godown, emp]) await call("site/versions", token, null, "GET", 403);
  for (const token of [office, godown, emp, admin]) await call("records/dashboard/stats", token);
  for (const module of "inventory suppliers purchases clients attendance leave-requests payments cash-transactions work-orders stock-transactions projects outlets locations".split(
    " ",
  ))
    await call("records/" + module, web, null, "GET", 403);
  for (const url of [
    "notifications",
    "records/audit-logs",
    "site/admins",
    "work-images/" + new m.Types.ObjectId(),
  ])
    await call(url, web, null, "GET", 403);
  await call("auth/login", null, { email: "website_admin@test.invalid", password }, "POST", 403);
  const io = require("../../frontend/node_modules/socket.io-client").io;
  const rejected = io(base, {
    auth: { token: web },
    transports: ["websocket"],
    reconnection: false,
    timeout: 3000,
  });
  await require("events").once(rejected, "connect_error");
  rejected.close();
  console.log("Portal, API and socket isolation OK");
  for (const url of [
    "records/payroll",
    "records/employees",
    "records/dashboard/stats",
    "records/invoices",
    "field",
    "site/enquiries",
    "reports?kind=invoices",
  ])
    await call(url, web, null, "GET", 403);
  await call("site/versions", web, {
    published: false,
    content: { name: "Test", navigation: "", sections: [] },
  });
  assert.equal(await call("site"), "null");
  // Stub only the provider boundary. Exercise real multipart handling, DB and permissions.
  process.env.CLOUDINARY_CLOUD_NAME = "isolated";
  require("cloudinary").v2.uploader.upload_stream = (options, callback) =>
    new (require("stream").Writable)({
      write(chunk, enc, next) {
        const id = randomUUID();
        callback(null, {
          public_id: id,
          secure_url: "https://res.cloudinary.com/isolated/image/upload/" + id + ".webp",
        });
        next();
      },
    });
  async function upload() {
    const form = new FormData();
    form.append(
      "file",
      new Blob(
        [
          Buffer.from(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
            "base64",
          ),
        ],
        { type: "image/png" },
      ),
      "test.png",
    );
    const response = await fetch(base + "/api/site/media", {
      method: "POST",
      headers: { Authorization: "Bearer " + web },
      body: form,
    });
    assert.equal(response.status, 200);
    return response.json();
  }
  const removed = [];
  require("cloudinary").v2.uploader.destroy = async (id) => {
    removed.push(id);
    return { result: "ok" };
  };
  const unused = await upload();
  await call("site/media/" + unused._id, web, { ...unused, archived: true }, "PUT");
  assert.deepEqual(removed, [unused.publicId]);
  const first = await upload(),
    second = await upload();
  const content = {
    navigation: "",
    name: "Test",
    logo: first.url,
    sections: [{ kind: "Portfolio", text: "", heading: "Photo", image: second.url }],
  };
  await call("site/versions", web, { published: true, content });
  assert.equal((await call("site")).sections[0].image, second.url);
  await call("site/versions", web, { baseVersion: "initial", published: true, content }, "POST", 409);
  await call("site/media/" + first._id, web, { archived: true }, "PUT", 400);
  assert.equal(removed.length, 1);
  await call("site/versions", web, {
    published: true,
    content: { ...content, logo: second.url, sections: [] },
  });
  assert.equal((await call("site")).logo, second.url);
  assert.equal((await call("site")).sections.length, 0);
  console.log("Library, logo replacement, portfolio, deletion guard with storage stub OK");
  console.log("Authentication, website restrictions and draft isolation OK");
  const employee = (await User.findOne({ role: "employee" })).id;
  const create = async (name, data) => (await call("records/" + name, admin, data)).data._id;
  const client = await create("clients", { companyName: "Test client" });
  const location = await create("locations", { kind: "state", name: "Bihar" });
  const project = await create("projects", { client, name: "Test project", locations: [location] });
  const outlet = await create("outlets", {
    client,
    name: "First site",
    project,
    location,
    assignedEmployee: employee,
  });
  const other = await create("outlets", { client, name: "Other site", project, location });
  await create("work-orders", {
    client,
    project,
    location,
    outlet,
    category: "Signs",
    assignedEmployees: [employee],
  });
  await call(
    "records/work-orders",
    admin,
    { client, outlet, category: "Signs", projectName: "Unrelated" },
    "POST",
    400,
  );
  assert.equal((await call("records/work-orders?search=First", admin)).data[0].outlet.name, "First site");
  assert.equal((await call("field", emp)).sites.length, 1);
  await call("field/" + other, emp, {}, "PUT", 404);
  const rows = [
    { width: 10, height: 5, total: 123 },
    { width: 8, height: 4 },
    { width: 6, height: 3, quantity: 2 },
  ];
  const save = (rows, revision, status) =>
    call("field/" + outlet, emp, { rows, status: "draft", revision }, "PUT", status);
  for (const bad of [
    { width: 0 },
    { height: -1 },
    { quantity: 0 },
    { quantity: 1.3 },
    { width: "Infinity" },
    { height: "NaN" },
    { widthInches: 12 },
  ])
    await save([{ ...rows[0], ...bad }], 0, 400);
  assert.equal((await save(rows, 0)).total, "118.00");
  await save(rows, 0, 409);
  const read = () => call("field", admin);
  assert.equal((await read()).projects[0].total, "118.00");
  const saved = (await read()).sites.find((s) => s._id === outlet).measurements;
  const quote = await call("field/" + outlet + "/quotes", admin, {
    rates: Object.fromEntries(saved.map((r) => [r._id, "50"])),
    revision: 1,
  });
  assert.equal(quote.total, "5900.00");
  const invoice = await create("invoices", {
    client,
    outlet,
    quantity: 1000,
    rate: 50,
    description: "Recce",
  });
  await call("records/invoices/" + invoice + "/release", admin, {});
  assert.equal((await save([{ ...saved[0], width: 10, widthInches: 6, height: 5.5 }], 1)).total, "57.75");
  assert.equal((await save([], 2)).total, "0.00");
  assert.equal((await call("records/invoices", admin)).data[0].totalAmount, 5900);
  await save(rows, 3);
  const third = await create("outlets", { client, project, location, name: "Third site" });
  for (const [id, width] of [
    [other, 150],
    [third, 200],
  ]) {
    await call(
      "field/" + id,
      admin,
      { revision: 0, status: "approved", rows: [{ width, height: 1 }] },
      "PUT",
    );
  }
  assert.equal((await read()).projects[0].total, "468.00");
  assert.equal((await call("field", emp)).projects[0].total, "118.00");
  await call("field/" + outlet + "/quotes", emp, null, "GET", 403);
  await call("field/" + outlet, emp, { revision: 4, status: "approved", rows }, "PUT", 403);
  await call("field/" + other, admin, { revision: 1, status: "draft", rows: [] }, "PUT");
  await call("field/" + third, admin, { revision: 1, status: "draft", rows: [] }, "PUT");
  assert.equal((await read()).projects[0].total, "118.00");
  console.log(
    "Relationships, search, assignments, validation, totals, stale writes, edits, deletes, invoice and quote OK",
  );
  const socket = io(base, { auth: { token: admin }, transports: ["websocket"], reconnection: false });
  await require("events").once(socket, "connect");
  const received = require("events").once(socket, "notification:new", { signal: AbortSignal.timeout(3500) });
  await call("site/enquiries", null, {
    customer: "Customer",
    mobile: "1234567890",
    service: "Retail",
    outlet: "New outlet",
  });
  assert.equal((await received)[0].link, "/enquiries");
  socket.close();
  const lead = (await call("site/enquiries", admin))[0],
    path = "site/enquiries/" + lead._id;
  await call(path + "/estimate", admin, { rate: "100" });
  assert.equal((await call("site/enquiries", admin))[0].estimates[0].amount, "100.00");
  await call(path, admin, { status: "Approved" }, "PUT");
  await call(path + "/convert", admin, { client });
  await call(path + "/convert", admin, { client }, "POST", 409);
  console.log("Enquiry, socket delivery and conversion OK");
  const supplier = await create("suppliers", { name: "Supply" });
  const item = await create("inventory", {
    name: "Sheet",
    sku: "S1",
    unit: "sheet",
    category: "ACP",
    supplier,
    quantity: 5,
  });
  const purchase = await create("purchases", { supplier, item, quantity: 3, unitCost: 100 });
  for (const action of ["place", "receive"])
    await call("records/purchases/" + purchase + "/" + action, godown, {});
  await call("records/stock-transactions", godown, { item, kind: "outward", quantity: 2 });
  assert.equal((await call("records/inventory", godown)).data[0].quantity, 6);
  const checkin = await call("records/attendance", emp, { date: new Date().toISOString() });
  await call("records/attendance/" + checkin.data._id + "/checkout", emp, {});
  const leave = await call("records/leave-requests", emp, {
    startDate: "2026-08-01",
    endDate: "2026-08-02",
    leaveType: "personal",
    reason: "Test",
  });
  await call("records/leave-requests/" + leave.data._id + "/review", admin, { status: "approved" });
  const salary = await create("payroll", { employee, payPeriod: "2026-08", monthlySalary: 3000 });
  await call("records/payroll/" + salary + "/approve", admin, {});
  await call("records/payroll/" + salary + "/pay", admin, { method: "cash" });
  await call("records/payments", admin, { invoice, amount: 100, method: "cash" });
  assert.equal((await call("records/invoices", admin)).data[0].outstandingAmount, 5800);
  assert((await call("records/cash-transactions", admin)).data.length >= 2);
  for (const kind of ["work-orders", "attendance", "inventory", "cash-flow", "payroll", "invoices"])
    assert((await call("reports?kind=" + kind, admin)).data.length);
  assert((await call("records/audit-logs", admin)).data.length);
  assert((await call("notifications", admin)).data.length);
  await call("notifications/read-all", admin, {});
  console.log(
    "Inventory, purchasing, attendance, leave, payroll, payments, cash flow, reports, audit and notifications OK",
  );
  const stats = (await call("records/dashboard/stats", admin)).data.counts;
  assert.equal(stats.find((c) => c.module === "recce").total, "118.00");
  for (const key of [
    "employees",
    "attendance",
    "clients",
    "work-orders",
    "inventory",
    "suppliers",
    "stock-transactions",
    "cash-transactions",
    "invoices",
    "payments",
    "payroll",
    "leave-requests",
    "locations",
    "outlets",
    "purchases",
  ])
    await call("records/" + key, admin);
  if (process.env.TEST_BROWSER) {
    await call("site/versions", web, {
      published: true,
      content: {
        name: "Test",
        title: "Test",
        navigation: "About /about",
        sections: [
          { kind: "Hero", heading: "Home", text: "" },
          { kind: "Services", heading: "Services", text: "Retail" },
          { kind: "Quotation", heading: "Request", text: "" },
        ],
      },
    });
    browser = await require("playwright").chromium.launch({ channel: "chromium" });
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(6000);
    // Keep all browser traffic on this disposable server even if a developer has configured another API.
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin === base || ["blob:", "data:"].includes(url.protocol)) return route.continue();
      return route.abort();
    });
    page.on("response", async (r) => {
      if (r.status() >= 400) console.log(r.url(), r.status(), (await r.text()).slice(0, 180));
    });
    page.on("pageerror", (e) => console.log(e.message));
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (e) => {
      if (e.type() === "error") errors.push(e.text());
    });
    assert.equal((await fetch(base+"/api/unknown")).status,404);
    assert.equal((await fetch(base+"/assets/unknown.js")).status,404);
    assert.equal((await call("health")).database,"connected");
    const go = (p) => page.goto(base + p);
    const publicPage = await call("site");
    await m.model("SiteVersion").updateMany({}, { published: false });
    await go("/");
    await page.locator(".Hero").waitFor();
    console.log(
      "Cold page",
      await page.evaluate(() => ({
        visibleMs: Math.round(performance.now()),
        resourceBytes: performance.getEntriesByType("resource").reduce((sum, r) => sum + r.transferSize, 0),
      })),
    );
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert(await page.locator(".hamburger").evaluate((el) => el.clientHeight < 60));
    for (const width of [390, 768, 1200]) {
      await page.setViewportSize({ width, height: 844 });
      await go("/");
      await page.locator(".Hero").waitFor();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      console.log(
        "Home",
        width,
        await page.evaluate(() => ({
          visibleMs: Math.round(performance.now()),
          bytes: performance.getEntriesByType("resource").reduce((sum, r) => sum + r.transferSize, 0),
        })),
      );
    }
    await page.emulateMedia({ reducedMotion: "reduce" });
    assert.equal(await page.locator(".billboard").evaluate((el) => getComputedStyle(el).transform), "none");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.locator(".billboard").click();
    await page.getByText("Hoardings", { exact: true }).first().waitFor();
    await page.setViewportSize({ width: 1200, height: 760 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.setViewportSize({ width: 390, height: 844 });
    await call("site/versions", web, { published: true, content: publicPage });
    await go("/request-quote");
    await page.getByText("Request", { exact: true }).waitFor();
    await page.fill("input[name=customer]", "Browser");
    await page.fill("input[name=mobile]", "1234567890");
    await page.selectOption("select[name=service]", "Retail");
    await page.click(".quote button");
    await page.getByText(/request has been received/).waitFor();
    assert.equal((await call("site/enquiries", admin))[0].customer, "Browser");
    await go("/store-admin/login");
    await page.fill("input[name=email]", "website_admin@test.invalid");
    await page.fill("input[name=password]", password);
    await page.click("button[type=submit]");
    for (const [device, width] of Object.entries({ Desktop: 1440, Tablet: 768, Mobile: 390 })) {
      await page.getByRole("button", { name: device, exact: true }).click();
      const frame = page.frameLocator("iframe");
      await frame.locator("h1").waitFor();
      assert.equal(
        await frame.locator("body").evaluate((el) => el.ownerDocument.defaultView.innerWidth),
        width,
      );
    }
    await page.locator(".builder").getByLabel("heading", { exact: true }).fill("Live heading");
    await page.frameLocator("iframe").getByText("Live heading", { exact: true }).waitFor();
    await page.getByText("Import PowerPoint", { exact: true }).click();
    const { zipSync, strToU8 } = require("../../frontend/node_modules/fflate");
    await page.setInputFiles("input[type=file]", {
      name: "test.pptx",
      mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      buffer: Buffer.from(
        zipSync({ "ppt/slides/slide1.xml": strToU8('<a:t xmlns:a="urn:test">Reviewed</a:t>') }),
      ),
    });
    await page.getByText("Review slide text (1)").click();
    await page.getByText("Add edited text", { exact: false }).click();
    await page.getByText("Publish", { exact: true }).click();
    await page.getByText("Published", { exact: true }).waitFor();
    assert.equal((await call("site")).sections[0].heading, "Live heading");
    await page.getByRole("button", { name: "History", exact: true }).click();
    await page.getByRole("button", { name: "Compare with editor" }).nth(1).click();
    await page.getByText("Live heading", { exact: true }).waitFor();
    await page.evaluate(() => localStorage.clear());
    await go("/login");
    await page.fill("input[name=email]", "super_admin@test.invalid");
    await page.fill("input[name=password]", password);
    await page.click("button[type=submit]");
    await page.waitForURL("**/erp");
    await page.getByText("Measured sq ft", { exact: true }).waitFor();
    await go("/enquiries");
    await page.locator("article").filter({ hasText: "Browser" }).first().waitFor();
    for (const route of "employees attendance clients work-orders inventory suppliers stock-movements cash-flow purchases invoices payments locations outlets payroll leave audit-logs notifications reports projects".split(
      " ",
    )) {
      await go("/" + route);
      await page.locator(".erp-content").waitFor();
      await page.waitForLoadState("networkidle");
      assert.equal(await page.locator(".module-error").count(), 0, route);
    }
    await page.getByText("First site", { exact: false }).first().waitFor();
    console.log("19 ERP module screens, enquiry inbox and responsive previews OK");
    await go("/recce?site=" + outlet);
    await page.getByText(/Grand total · 118/).waitFor();
    const downloaded = page.waitForEvent("download");
    await page.getByText("Download PDF", { exact: true }).click();
    const pathPDF = await (await downloaded).path();
    assert.equal(require("fs").readFileSync(pathPDF).subarray(0, 4).toString(), "%PDF");
    const pdf = await page.pdf();
    assert(pdf.length > 1000);
    await page.reload();
    await page.getByText(/Grand total · 118/).waitFor();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.getByText("Add another measurement").click();
    await page.getByLabel("Width (feet)").fill("15.5");
    await page.getByLabel("Height (feet)").fill("4");
    await page.getByText(/Grand total · 180/).waitFor();
    await page.getByText("Save draft").click();
    await page.getByText(/Saved revision 5/).waitFor();
    await go("/projects");
    await page.locator(".module-table").waitFor();
    await page.locator(".module-button-primary").first().click();
    await page.getByText("New outlet name").waitFor();
    const field = (key) =>
      page.locator(".module-modal label").filter({ has: page.locator("span", { hasText: key }) });
    await field("Client").locator("select").selectOption(client);
    await field("Project name").locator("input").fill("UI Project");
    await field("Locations").locator("select").selectOption(location);
    await field("New outlet name").locator("input").fill("UI Site");
    await page.getByText("Save record", { exact: true }).click();
    await page.getByText("UI Project", { exact: true }).waitFor();
    const site = (await read()).sites.find((s) => s.name === "UI Site");
    assert(site);
    await go("/work-orders");
    await page.locator(".module-button-primary").first().click();
    await field("Corporate client").locator("select").selectOption(client);
    await field(/^Project$/)
      .locator("select")
      .selectOption(site.project._id);
    await field("Location").locator("select").selectOption(location);
    await field("Outlet name").locator("select").selectOption(site._id);
    await field("Work category").locator("input").fill("Retail");
    await page.getByText("Save record", { exact: true }).click();
    await page.locator(".module-table").getByText("UI Site").waitFor();
    assert.equal((await call("records/projects?search=UI%20Site", admin)).data[0].outletNames[0], "UI Site");
    assert((await call("reports?kind=work-orders", admin)).data.some((r) => r.outlet === "UI Site"));
    await go("/recce?site=" + outlet);
    await page.getByText(/Grand total · 180/).waitFor();
    const excel = page.waitForEvent("download");
    await page.getByText("Excel", { exact: true }).click();
    const xlsx = require("fs").readFileSync(await (await excel).path());
    assert(require("../../frontend/node_modules/fflate").unzipSync(xlsx)["xl/sheet.xml"]);
    assert.deepEqual(errors, []);
    const account = (await call("site/admins", admin))[0];
    await call("site/admins", admin, { ...account, status: "inactive" });
    await call("site/versions", web, null, "GET", 403);
    console.log(
      "Mobile home, portals, slide import, publish, ERP login, Recce refresh and print PDF, project modal, console OK",
    );
  }
}
test()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await browser?.close();
    server?.closeAllConnections();
    server?.close();
    await m.disconnect();
    await db?.stop();
  });
