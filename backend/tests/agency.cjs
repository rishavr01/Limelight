// Isolated MongoDB and optional Chromium against the production build. Never load dotenv.
const assert = require("node:assert/strict"),
  m = require("mongoose"),
  bcrypt = require("bcryptjs"),
  { randomUUID } = require("crypto");
const { MongoMemoryServer } = require("mongodb-memory-server-core");
const User = require("../models/User");
let db, server, browser;
async function test() {
  process.env.MEDIA_STORAGE = "cloudinary";
  process.env.SERVE_FRONTEND = process.env.TEST_BROWSER ? "true" : "false";
  process.env.JWT_SECRET = randomUUID();
  for (const k of Object.keys(process.env)) if (k.startsWith("CLOUDINARY")) delete process.env[k];
  db = await MongoMemoryServer.create();
  await m.connect(db.getUri());
  const signed = [];
  require("@aws-sdk/s3-request-presigner").getSignedUrl = async (_,command) => {
    signed.push(command.input.Key);
    return "https://signed.invalid/attachment";
  };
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
  const login = async (role, website = false) => {
    const result = await call("auth/login", null, { email: role + "@test.invalid", password });
    if (!result.token) throw new Error("Login did not return a role-bound session");
    return result.token;
  };
  for (const role of ["super_admin", "employee", "office_admin", "godown_admin"])
    await User.create({ role, name: role, password, email: role + "@test.invalid", isFirstLogin: false });
  const admin = await login("super_admin"),
    emp = await login("employee"),
    office = await login("office_admin"),
    godown = await login("godown_admin");
  await call("site/admins", admin, null, "GET", 404);
// website_admin accounts have no ERP access at all. The schema rejects the
  // role, but a legacy row may still exist; it must be refused at login/middleware.
  await m.connection.db.collection("users").insertOne({
    name: "Website",
    email: "website_admin@test.invalid",
    password: await bcrypt.hash(password, 4),
    role: "website_admin",
    status: "active",
    websitePermissions: ["content", "publish", "media"],
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  const websiteLogin = await call("auth/login", null, { email: "website_admin@test.invalid", password }, "POST", 403);
  assert.equal(websiteLogin.token, undefined, "website-only login must not issue a token");
  const websiteDoc = await m.model("User").findOne({ email: "website_admin@test.invalid" });
  // A legacy website-portal token (with a valid user id) is rejected by the middleware.
  const legacyWebsiteToken = require("jsonwebtoken").sign(
    { id: String(websiteDoc._id), issuedMs: Date.now(), role: "website_admin", portal: "website" },
    process.env.JWT_SECRET,
  );
  for (const url of ["records/dashboard/stats", "site/enquiries", "site/media"])
    await call(url, legacyWebsiteToken, null, "GET", 403);
  const io = require("../../frontend/node_modules/socket.io-client").io;
  const rejected = io(base, {
    auth: { token: legacyWebsiteToken },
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
    await call(url, legacyWebsiteToken, null, "GET", 403);
  // Removed website-only endpoints must not resolve to ERP functionality.
  for (const url of ["site", "site/overview", "site/versions", "site/admins", "site/releases"])
    await call(url, admin, null, "GET", 404);
  const noStorage=new FormData();
  noStorage.append("folder","ERP");
  noStorage.append("file",new Blob([Buffer.from("not-an-image")],{type:"image/jpeg"}),"storage-check.jpg");
  const storageResponse=await fetch(base+"/api/site/media",{method:"POST",headers:{Authorization:"Bearer "+admin},body:noStorage});
  const storageError=await storageResponse.json();
  assert.equal(storageResponse.status,503);
  assert.equal(storageError.code,"MEDIA_STORAGE_UNAVAILABLE");
  console.log("Removed website endpoints 404 and media upload requires storage OK");
  // Stub only the provider boundary. Exercise real multipart handling, DB and permissions.
  process.env.CLOUDINARY_CLOUD_NAME = "isolated";
  process.env.CLOUDINARY_API_KEY = "isolated-test-key";
  process.env.CLOUDINARY_API_SECRET = "isolated-test-secret";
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
      headers: { Authorization: "Bearer " + admin },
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
  await call("site/media/" + unused._id, admin, { ...unused, archived: true }, "PUT");
  assert.deepEqual(removed, [unused.publicId]);
  const first = await upload(),
    second = await upload();
  const { S3Client } = require("@aws-sdk/client-s3");
  const commands = [];
  S3Client.prototype.send = async command => {
    if (command.constructor.name === "GetObjectCommand") {
      const file = commands.find(c => c.input.Key === command.input.Key)?.input.Body;
      assert(file);
      return {Body:require("stream").Readable.from([file]), ContentLength:file.length};
    }
    commands.push(command);
    return {};
  };
  process.env.MEDIA_STORAGE = "s3";
  process.env.S3_BUCKET = "isolated-test";
  const temp = await upload();
  assert.match(temp.url, /^s3:/);
  process.env.MEDIA_STORAGE = "cloudinary";
  await call("site/media/" + temp._id, admin, {archived:true}, "PUT");
  assert.equal(commands[commands.length-1].constructor.name,"DeleteObjectCommand");
  assert.equal("s3:"+commands[commands.length-1].input.Key,temp.publicId);
  // ERP media requires super_admin/office_admin; employees and website tokens are refused.
  await call("site/media/" + second._id, emp, {archived:true}, "PUT", 403);
  await call("site/media/" + second._id, legacyWebsiteToken, {archived:true}, "PUT", 403);
  console.log("ERP media library upload, archive, S3 deletion and role permissions OK");
  const employee = (await User.findOne({ role: "employee" })).id;
  const create = async (name, data) => (await call("records/" + name, admin, data)).data._id;
  const client = await create("clients", { companyName: "Test client" });
  const location = await create("locations", { kind: "state", name: "Bihar" });
  const project = await create("projects", { client, name: "Test project", locations: [location] });
  // Website-only release endpoints must not resolve.
  for (const wrong of [emp, godown, office]) await call("site/releases/" + project, wrong, { heading: "x", text: "y", approved: true }, "POST", 404);
  await call("site/releases", admin, null, "GET", 404);
  console.log("Removed website release endpoints 404 OK");
  const outlet = await create("outlets", {
    client,
    name: "First site",
    project,
    location,
    assignedEmployee: employee,
  });
  const other = await create("outlets", { client, name: "Other site", project, location });
  const foreignClient = await create("clients", { companyName: "Different client" });
  const foreignOutlet = await create("outlets", { client: foreignClient, name: "Foreign site" });
  await call("records/projects/" + project, admin, { outlets: [outlet, other] }, "PUT");
  await call("records/projects/" + project, admin, { outlets: [outlet, foreignOutlet] }, "PUT", 400);
  const linkedProject = (await call("records/projects?search=Test%20project", admin)).data[0];
  assert.equal(linkedProject.outletCount, 2);
  assert.deepEqual(new Set(linkedProject.outletNames), new Set(["First site", "Other site"]));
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
  const acceptClient=await create("clients",{companyName:"Acceptance client"});
  const acceptProject=await create("projects",{client:acceptClient,name:"Acceptance project"});
  const outletA=await create("outlets",{client:acceptClient,project:acceptProject,name:"Outlet A"});
  const outletB=await create("outlets",{client:acceptClient,project:acceptProject,name:"Outlet B"});
  await call("records/projects/"+acceptProject,admin,{outlets:[outletA,outletB]},"PUT");
  const measurementsA=[{name:"Front",width:10,height:5},{name:"Side",width:8,height:4}];
  const measurementsB=[{name:"Front",width:12,height:6},{name:"Board",width:5,height:3}];
  assert.equal((await call("field/"+outletA,admin,{rows:measurementsA,status:"draft",revision:0},"PUT")).total,"82.00");
  assert.equal((await call("field/"+outletB,admin,{rows:measurementsB,status:"draft",revision:0},"PUT")).total,"87.00");
  const projectSummary=()=>call("records/projects?search=Acceptance%20project",admin);
  assert.equal((await projectSummary()).data[0].totalMeasuredSqFt,169);
  const savedA=(await call("field?site="+outletA,admin)).sites[0];
  assert.equal(savedA.total,"82.00"); assert.equal(savedA.measurements.length,2);
  assert.equal((await call("field?site="+outletB,admin)).sites[0].total,"87.00");
  const editedA=savedA.measurements.map((r)=>({...r.toObject?.()||r,width:r.name==="Front"?11:r.width}));
  assert.equal((await call("field/"+outletA,admin,{rows:editedA,status:"draft",revision:1},"PUT")).total,"87.00");
  assert.equal((await projectSummary()).data[0].totalMeasuredSqFt,174);
  const afterEdit=(await call("field?site="+outletA,admin)).sites[0].measurements;
  assert.equal((await call("field/"+outletA,admin,{rows:[afterEdit[0]],status:"draft",revision:2},"PUT")).total,"55.00");
  assert.equal((await projectSummary()).data[0].totalMeasuredSqFt,142);
  await call("field/"+outletB,emp,{rows:[],status:"draft",revision:1},"PUT",404);
  const foreignProject=await create("projects",{client:foreignClient,name:"Foreign project"});
  await call("records/projects/"+foreignProject,admin,{outlets:[outletA]},"PUT",400);
  assert.equal((await call("field?site="+outletB,admin)).sites[0].measurements.length,2);
  console.log("Two-outlet Recce isolation, persistence, CRUD totals, cross-client and employee authorization OK");
  console.log(
    "Relationships, search, assignments, validation, totals, stale writes, edits, deletes, invoice and quote OK",
  );
  const socket = io(base, { auth: { token: admin }, transports: ["websocket"], reconnection: false });
  await require("events").once(socket, "connect");
  // Existing/imported enquiry records are seeded directly (public submission
  // endpoint removed); the ERP list must expose them to admins only.
  const leadId = new m.Types.ObjectId();
  await m.model("WebsiteEnquiry").create({
    _id: leadId,
    customer: "Customer",
    company: "Customer Co",
    mobile: "1234567890",
    service: "Retail",
    outlet: "New outlet",
    status: "New",
  });
  assert.equal((await call("site/enquiries", admin)).length, 1);
  await call("site/enquiries", emp, null, "GET", 403);
  await call("site/enquiries", legacyWebsiteToken, null, "GET", 403);
  socket.close();
  const lead = (await call("site/enquiries", admin)).find((r) => r._id === String(leadId)),
    path = "site/enquiries/" + lead._id;
  await call(path + "/estimate", admin, { rate: "100" });
  assert.equal((await call("site/enquiries", admin))[0].estimates[0].amount, "100.00");
  await call(path, admin, { status: "Approved" }, "PUT");
  await call(path + "/convert", admin, { client });
  const converted = (await call("site/enquiries", admin))[0];
  assert.equal(converted.client, client);
  const linked = await m.model("Outlet").findById(lead._id);
  assert.equal(String(linked.project), converted.project);
  assert.equal(String(linked.workOrder), converted.order);
  assert.equal(String((await m.model("WorkOrder").findById(converted.order)).outlet), lead._id);
  assert.equal(String((await m.model("Project").findById(converted.project)).enquiry), lead._id);
  await call("field/" + lead._id, emp, { rows, revision: 0, status: "draft" }, "PUT", 404);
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
  for (const resource of ["attendance", "payroll", "leave-requests"])
    assert((await call("records/" + resource + "?search=employee", emp)).data.length);
  assert((await call("records/stock-transactions?search=Sheet", godown)).data.length);
  assert.equal((await call("records/clients?status=inactive", admin)).data.length, 0);
  for (const kind of ["work-orders", "attendance", "inventory", "cash-flow", "payroll", "invoices"])
    assert((await call("reports?kind=" + kind, admin)).data.length);
  assert((await call("records/audit-logs", admin)).data.length);
  assert((await call("notifications", admin)).data.length);
  await call("notifications/read-all", admin, {});
  console.log(
    "Inventory, purchasing, attendance, leave, payroll, payments, cash flow, reports, audit and notifications OK",
  );
  const stats = (await call("records/dashboard/stats", admin)).data.counts;
  assert.equal(stats.find((c) => c.module === "recce").total, "260.00");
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
    browser = await require("playwright").chromium.launch({ channel: "chromium" });
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(6000);
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin === base || ["blob:", "data:"].includes(url.protocol)) return route.continue();
      return route.abort();
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (e) => {
      if (e.type() === "error" && !e.text().includes("Failed to load resource")) errors.push(e.text());
    });
    const go = (p) => page.goto(base + p);

    // Unauthenticated root redirects to /login; authenticated root redirects to /erp.
    await go("/");
    await page.waitForURL("**/login", { timeout: 5000 });
    assert(page.url().endsWith("/login"), "unauthenticated / redirects to /login");
    assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"), "noindex, nofollow, noarchive");

    // Website-only account cannot reach ERP or the removed CMS.
    await page.fill("input[name=email]", "website_admin@test.invalid");
    await page.fill("input[name=password]", password);
    await page.click("button[type=submit]");
    await page.waitForTimeout(1200);
    assert((await page.locator("body").textContent()).includes("Access denied") || page.url().endsWith("/login"),
      "website-only login is rejected from the ERP");
    await go("/erp");
    await page.waitForTimeout(500);
    assert(page.url().endsWith("/login"), "website-only token cannot open /erp");

    // ERP super admin lands on the ERP dashboard, never a public storefront.
    await page.fill("input[name=email]", "super_admin@test.invalid");
    await page.fill("input[name=password]", password);
    await page.click("button[type=submit]");
    await page.waitForURL("**/erp", { timeout: 5000 });
    await page.locator(".erp-layout").waitFor({ timeout: 5000 });
    assert(page.url().endsWith("/erp"), "ERP login -> /erp dashboard");
    assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"), "noindex, nofollow, noarchive");

    // Authenticated root redirects to /erp.
    await page.evaluate(() => localStorage.setItem("limelight_token", localStorage.getItem("limelight_token")));
    await go("/");
    await page.waitForTimeout(400);
    assert(page.url().endsWith("/erp"), "authenticated / redirects to /erp");

    // Removed public storefront routes and CMS routes are gone.
    for (const route of ["/store-admin", "/store-admin/login", "/services", "/portfolio", "/about", "/request-quote"]) {
      await go(route);
      await page.waitForTimeout(300);
      assert(!page.url().includes("store-admin") && !/\.(js|css)$/.test(route), "removed storefront route " + route + " does not render");
    }

    // All four role dashboards render.
    for (const [token, title] of [[office, "Office Overview"], [godown, "Godown Overview"], [emp, "My Overview"]]) {
      await page.evaluate((token) => localStorage.setItem("limelight_token", token), token);
      await go("/erp");
      await page.getByText(title, { exact: true }).first().waitFor();
      await page.waitForLoadState("networkidle");
      assert.equal(await page.locator(".module-error").count(), 0);
    }
    await page.evaluate((token) => localStorage.setItem("limelight_token", token), admin);
    await go("/erp");
    await page.getByText("Business Overview", { exact: true }).first().waitFor();

    // ERP modules load with real data and no runtime errors.
    for (const route of ["/projects", "/outlets", "/recce", "/enquiries", "/employees", "/inventory", "/invoices", "/payroll", "/reports"]) {
      await go(route);
      await page.waitForLoadState("networkidle");
      assert.equal(await page.locator(".module-error").count(), 0, route + " loads without error");
    }
    assert.deepEqual(errors, []);
    console.log("ERP-only routing, redirects, noindex, dashboard roles and module loading OK");
  }
  process.env.MEDIA_STORAGE="s3";
  // Existing enquiry records with S3 attachments remain readable to ERP admins
  // only; the public submission endpoint no longer exists.
  const attachmentKey = "s3:limelight/enquiries/" + randomUUID() + ".pdf";
  await m.model("WebsiteEnquiry").create({
    customer: "Attachment",
    company: "Attachment Co",
    mobile: "1234567890",
    service: "Print",
    material: "Flex",
    status: "New",
    attachmentKind: "pdf",
    image: attachmentKey,
  });
  await call("site/enquiries", legacyWebsiteToken, null, "GET", 403);
  assert.equal(signed.length, 0);
  const attachmentRows = await call("site/enquiries", admin);
  const attachment = attachmentRows.find((row) => row.customer === "Attachment");
  assert.equal(attachment.image, "https://signed.invalid/attachment");
  assert.deepEqual(signed, [attachmentKey.slice(3)]);
  assert.equal((await m.model("WebsiteEnquiry").find({ customer: "Attachment" })).length, 1);
  const workPath="work-images/"+converted.order;
  for(const [path,key] of [[workPath,"images"],["field/"+outletA+"/photos","file"]]){
    const body=new FormData();
    body.append(key,new Blob([commands[0].input.Body],{type:"image/png"}),"test.png");
    if(key==="images")body.set("category","before");
    const response=await fetch(base+"/api/"+path,{method:"POST",headers:{Authorization:"Bearer "+admin},body});
    assert.equal(response.status,201);
  }
  const count=signed.length;
  await call(workPath, legacyWebsiteToken, null, "GET", 403);
  await call("field?site="+outletA, legacyWebsiteToken, null, "GET", 403);
  assert.equal(signed.length,count);
  const workPhoto=(await call(workPath,admin)).data[0];
  assert.equal(workPhoto.url,"https://signed.invalid/attachment");
  assert.match((await m.model("WorkImage").findById(workPhoto._id)).url,/^s3:limelight\/work-orders\//);
  assert.equal((await call("field?site="+outletA,admin)).sites[0].photos[0],"https://signed.invalid/attachment");
  assert.match(signed.at(-1),/^limelight\/recce\//);
  await call(workPath+"/"+workPhoto._id,admin,null,"DELETE");
  assert.equal(commands.at(-1).constructor.name,"DeleteObjectCommand");
  console.log("S3 enquiry, Recce and work image authorization, persistence and deletion OK");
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
