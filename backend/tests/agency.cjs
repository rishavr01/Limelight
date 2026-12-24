// Isolated MongoDB and optional Chromium against the production build. Never load dotenv.
const assert = require("node:assert/strict"),
  m = require("mongoose"),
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
    if (result.token) return result.token;
    if (!result.selectionRequired) throw new Error("Login did not return a session or workspace challenge");
    return (await call("auth/select-workspace", null, { challenge: result.challenge, workspace: website ? "website" : "erp" })).token;
  };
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
  const websiteSuper = await login("super_admin", true);
  await call("auth/users/" + new m.Types.ObjectId() + "/password", websiteSuper, {}, "PATCH", 403);
  await call("site/admins", web, {
    name: "Forbidden", email: "forbidden@test.invalid", password, status: "active", websitePermissions: ["enquiries"]
  }, "POST", 403);
  const office = await login("office_admin"),
    godown = await login("godown_admin");
  for (const token of [office, godown, emp]) await call("site/versions", token, null, "GET", 403);
  for (const token of [office, godown, emp, admin]) await call("records/dashboard/stats", token);
  for (const module of "inventory suppliers purchases clients attendance leave-requests payments cash-transactions work-orders stock-transactions projects outlets locations".split(
    " ",
  ))
    await call("records/" + module, web, null, "GET", 403);
  // website_admin may manage website accounts (/site/admins) because that is a
  // website-scoped capability, but must NOT access ERP resources.
  for (const url of ["notifications", "records/audit-logs", "work-images/" + new m.Types.ObjectId()])
    await call(url, web, null, "GET", 403);
  await call("site/admins", web, null, "GET", 200); // website admin with content manages website accounts
  await call("site/admins", office, null, "GET", 403); // office admin cannot manage accounts
  const websiteLogin = await call("auth/login", null, { email: "website_admin@test.invalid", password });
  assert.equal(websiteLogin.portal, "website", "website-only login selects website automatically");
  await call("site/admins", websiteLogin.token, null, "GET", 200);
  await call("records/dashboard/stats", websiteLogin.token, null, "GET", 403);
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
  await call("site/overview", null, null, "GET", 401);
  await call("site/overview", emp, null, "GET", 403);
  const overview = await call("site/overview",web);
  assert.equal(overview.live,null);
  assert.equal(overview.enquiries,undefined);
  const noStorage=new FormData();
  noStorage.append("folder","Homepage");
  noStorage.append("file",new Blob([Buffer.from("not-an-image")],{type:"image/jpeg"}),"storage-check.jpg");
  const storageResponse=await fetch(base+"/api/site/media",{method:"POST",headers:{Authorization:"Bearer "+web},body:noStorage});
  const storageError=await storageResponse.json();
  assert.equal(storageResponse.status,503);
  assert.equal(storageError.code,"MEDIA_STORAGE_UNAVAILABLE");
  console.log("POST /api/site/media without Cloudinary configuration returns explicit 503");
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
  const comparison = await upload();
  assert.match(comparison.url, /^\/api\/media\//);
  process.env.MEDIA_STORAGE = "cloudinary";
  await call("site/media/" + temp._id, web, {archived:true}, "PUT");
  assert.equal(commands[2].constructor.name,"DeleteObjectCommand");
  assert.equal("s3:"+commands[2].input.Key,temp.publicId);
  const content = {
    navigation: "",
    name: "Test",
    logo: first.url,
    sections: [{ kind: "Portfolio", text: "", heading: "Photo", image: second.url, beforeImage: comparison.url }],
  };
  await call("site/versions", web, { published: true, content: { ...content, pageContactPublished: "false" } }, "POST", 400);
  for (const patch of [{boardLight:"unknown"},{trigger:"invalid"},{screenVideo:true,backdrop:true},{regionMap:"javascript:bad"},{heroHeight:130},{composition:"missing"},{overlay:95},{mobileImage:"https://example.test/unmanaged.png"},{extraVideo:first.url},{guided:"yes"},{footerLinks:"Policy javascript:bad"}])
    await call("site/versions",web,{published:false,content:{...content,sections:[{...content.sections[0],...patch}]}},"POST",400);
  await call("site/versions",web,{published:true,content,withdrawn:true});
  assert.deepEqual(await call("site"),{withdrawn:true,sections:[]});
  await call("site/versions",web,{published:true,content:{...content,pagePortfolioPublished:false}});
  assert.deepEqual((await call("site")).sections,[]);
  await call("site/versions", web, { published: true, content });
  await call("site/media/" + comparison._id, web, { archived: true }, "PUT", 400);
  assert.equal(commands.length,3);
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
  await call("site/admins",admin,{name:"Content only",email:"content-only@test.invalid",password,status:"active",websitePermissions:["content"]});
  const contentOnly=await login("content-only",true);
  await call("site/versions",contentOnly,null,"GET",200);
  await call("site/history",contentOnly,null,"GET",200);
  await call("site/versions",contentOnly,{published:true,content},"POST",403);
  await call("site/media/"+first._id,contentOnly,{archived:true},"PUT",403);
  await call("site/admins",contentOnly,null,"GET",200);
  await call("site/admins",contentOnly,{name:"Escalation",email:"escalate@test.invalid",password,status:"active",websitePermissions:["content","publish"]},"POST",403);
  console.log("Library, logo replacement, portfolio, deletion guard with storage stub OK");
  console.log("Authentication, website restrictions and draft isolation OK");
  const employee = (await User.findOne({ role: "employee" })).id;
  const create = async (name, data) => (await call("records/" + name, admin, data)).data._id;
  const client = await create("clients", { companyName: "Test client" });
  const location = await create("locations", { kind: "state", name: "Bihar" });
  const project = await create("projects", { client, name: "Test project", locations: [location] });
  const approved={heading:"Window concept",text:"Approved copy",approved:true};
  for(const wrong of [web,websiteSuper,emp,godown])await call("site/releases/"+project,wrong,approved,"POST",403);
  await call("site/releases/"+project,admin,{...approved,approved:false},"POST",400);
  await call("site/releases/"+project,admin,{...approved,client},"POST",201);
  assert.deepEqual(await call("site/releases",web),[{heading:approved.heading,text:approved.text}]);
  assert(!(JSON.stringify(await call("site"))).includes(approved.text));
  console.log("Approved copy handoff, projection and portal boundaries OK");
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
  const received = require("events").once(socket, "notification:new", { signal: AbortSignal.timeout(3500) });
  await call("site/enquiries", null, {
    submissionId: "f".repeat(32),
    customer: "Customer",
    mobile: "1234567890",
    service: "Retail",
    outlet: "New outlet",
  });
  assert.equal((await received)[0].link, "/enquiries");
  await call("site/enquiries", null, {
    submissionId: "f".repeat(32), customer: "Customer", mobile: "1234567890", service: "Retail", outlet: "New outlet"
  });
  assert.equal((await call("site/enquiries", admin)).length, 1);
  socket.close();
  const lead = (await call("site/enquiries", admin))[0],
    path = "site/enquiries/" + lead._id;
  await call(path + "/estimate", admin, { rate: "100" });
  assert.equal((await call("site/enquiries", admin))[0].estimates[0].amount, "100.00");
  await call(path, admin, { status: "Approved" }, "PUT");
  await call(path + "/convert", websiteSuper, { client }, "POST", 403);
  await call(path + "/estimate", websiteSuper, { rate: "1" }, "POST", 403);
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
      if (url.hostname === "res.cloudinary.com" && url.pathname.includes("/isolated/")) return route.fulfill({ status: 200, contentType: "image/png", body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64") });
      return route.abort();
    });
    page.on("response", async (r) => {
      if (r.status() >= 400) console.log(r.url(), r.status(), (await r.text()).slice(0, 180));
    });
    page.on("pageerror", (e) => console.log(e.message));
    const errors = [];
    page.on("requestfailed", (request) => {
      if (!(new URL(request.url()).hostname === "res.cloudinary.com" && request.url().includes("/isolated/")))
        errors.push(`Request failed: ${request.url()}`);
    });
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (e) => {
      if (e.type() === "error" && !e.text().includes("Failed to load resource: net::ERR_FAILED")) errors.push(e.text());
    });
    assert.equal((await fetch(base+"/api/unknown")).status,404);
    assert.equal((await fetch(base+"/assets/unknown.js")).status,404);
    assert.equal((await call("health")).database,"connected");
    await page.goto(base + comparison.url);
    assert.equal(await page.locator("img").evaluate(img=>img.naturalWidth),1);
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
    const checkSkyline = async () => {
      const path = await page.locator(".Hero[data-sunset] .city .camera").evaluate(async el => {
        const src = getComputedStyle(el).backgroundImage.match(/url\("([^"]+)"\)/)[1];
        const image = new Image();
        image.src = src;
        await image.decode();
        return new URL(src).pathname;
      });
      assert.equal(path, page.viewportSize().width <= 760 ? "/campaign/city-small.jpg" : "/campaign/city.jpg");
    };
    await checkSkyline();
    for (const width of [390, 768, 1200]) {
      await page.setViewportSize({ width, height: 844 });
      await checkSkyline();
      await go("/");
      await page.locator(".Hero").waitFor();
      await checkSkyline();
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
    await page.locator(".city[data-quality=static]").waitFor();
    assert.equal(await page.locator(".city .camera").evaluate(el=>getComputedStyle(el).animationName),"none");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    // City rotates creatives automatically. Wait for the third slide.
    await page.locator(".city .art").getByText("Signage Solutions", { exact: true }).waitFor({timeout:40000});
    await page.setViewportSize({ width: 1200, height: 760 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.setViewportSize({ width: 390, height: 844 });
    await checkSkyline();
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
      await frame.locator("body").evaluate(el => new Promise(resolve => {
        const win = el.ownerDocument.defaultView;
        if (win.document.readyState === "complete") resolve();
        else win.addEventListener("load", () => resolve(), { once: true });
      }));
      assert.equal(
        await frame.locator("body").evaluate((el) => el.ownerDocument.defaultView.innerWidth),
        width,
      );
    }
    await page.getByLabel("Preview mode").selectOption("published");
    await page.getByText("Published website preview", { exact: true }).waitFor();
    await page.frameLocator("iframe").locator("h1").waitFor();
    await page.getByRole("button", { name: "Refresh preview" }).click();
    await page.frameLocator("iframe").locator("h1").waitFor();
    await page.getByLabel("Preview mode").selectOption("draft");
    await page.getByText("Private draft preview", { exact: true }).waitFor();
    await page.getByText("Brand, navigation, SEO, contact & motion", { exact: true }).click();
    await page.getByLabel("logoWidth", { exact: true }).fill("220");
    await page.getByLabel("Logo animation", { exact: true }).selectOption("pulse");
    await page.getByLabel("logoAnimationDuration", { exact: true }).fill("900");
    await page.getByLabel("logoAnimationIntensity", { exact: true }).fill("0.8");
    await page.locator(".builder").getByLabel("heading", { exact: true }).fill("Live heading");
    await page.frameLocator("iframe").locator("h1").filter({ hasText: "Live heading" }).waitFor();
    await page.getByText("Import PowerPoint", { exact: true }).click();
    const { zipSync, strToU8 } = require("../../frontend/node_modules/fflate");
    await page.setInputFiles("input[type=file]", {
      name: "test.pptx",
      mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      buffer: Buffer.from(zipSync({
        "ppt/slides/slide1.xml": strToU8('<p:sld xmlns:p="urn:p" xmlns:a="urn:a" xmlns:r="urn:r"><p:cSld><p:spTree><p:pic><p:blipFill><a:blip r:embed="rId1"/></p:blipFill><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="100" cy="100"/></a:xfrm></p:spPr></p:pic><p:sp><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="100" cy="100"/></a:xfrm></p:spPr><p:txBody><a:p><a:r><a:t>Reviewed slide</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>'),
        "ppt/slides/_rels/slide1.xml.rels": strToU8('<Relationships xmlns="urn:rels"><Relationship Id="rId1" Target="../media/image1.png" Type="image"/></Relationships>'),
        "ppt/media/image1.png": Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64"),
      })),
    });
    await page.locator('input[type="checkbox"]').last().check();
    await page.getByRole("button", { name: "Upload 1 reviewed images" }).click();
    await page.getByRole("button", { name: /Portfolio \(hidden\)/ }).waitFor();
    await page.getByText("Import PowerPoint", { exact: true }).click();
    await page.getByText("Review slide text (1)").click();
    await page.getByRole("button", { name: "Add as hidden draft service" }).click();
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await page.getByText("Saved", { exact: true }).waitFor();
    assert(!(await call("site")).sections.some(s => s.kind === "Product"), "imported service remains draft and hidden");
    await page.getByText("Import PowerPoint", { exact: true }).click();
    await page.getByText("Add edited text", { exact: false }).click();
    await page.getByText("Publish", { exact: true }).click();
    await page.locator("strong[role=status]").filter({hasText:/^Published$/}).waitFor();
    await page.waitForLoadState("networkidle"); // Let the post-publish overview refresh finish before leaving.
    assert.equal((await call("site")).sections[0].heading, "Live heading");
    assert.equal((await call("site")).logoWidth, "220");
    assert.equal((await call("site")).logoAnimation, "pulse");
    assert.equal((await call("site")).logoAnimationDuration, "900");
    await page.getByRole("button", { name: "History", exact: true }).click();
    await page.getByRole("button", { name: "Compare with editor" }).first().click();
    await page.getByRole("table").waitFor();
    const button = (name) => page.getByRole("button", { name, exact: true }).first();
    await button("Products").click();
    await page.fill("input[name=product]", "LED display");
    await page.fill("input[name=category]", "Displays");
    await button("Add product").click();
    await button("Save draft").click();
    await page.getByText("Saved", { exact: true }).waitFor();
    assert(!(await call("site")).sections.some(s => s.kind === "Product"));
    await button("Publish").click();
    await page.locator("strong[role=status]").filter({hasText:/^Published$/}).waitFor();
    await page.waitForLoadState("networkidle"); // Let the post-publish overview refresh finish before leaving.
    await go("/services");
    await button("Displays").click();
    await page.getByText("View service details ↗", { exact: true }).click();
    await page.getByText("Request a quotation ↗", { exact: true }).click();
    await page.locator("select[name=service]").waitFor();
    assert.equal(await page.inputValue("select[name=service]"), "LED display");
    await go("/store-admin");
    await button("History").click();
    await page.getByRole("button", { name: "Restore in editor" }).nth(2).click();
    await button("Publish").click();
    await page.locator("strong[role=status]").filter({hasText:/^Published$/}).waitFor();
    await page.waitForLoadState("networkidle"); // Let the post-publish overview refresh finish before leaving.
    assert(!(await call("site")).sections.some(s => s.kind === "Product"));
    console.log("Product draft, category, publishing, quote and restoration OK");
    await go("/store-admin");
    process.env.MEDIA_STORAGE = "s3";
    const slot = page.locator(".section-media-slot").filter({has:page.getByLabel("Upload image",{exact:true})});
    await slot.locator("input[type=file]").setInputFiles({
      name:"section-check.png", mimeType:"image/png", buffer:commands[0].input.Body
    });
    const preview = slot.locator('img[src^="/api/media/"]');
    await preview.waitFor();
    const src = await preview.getAttribute("src");
    await preview.evaluate(img=>img.decode());
    await slot.getByRole("button",{name:"Choose from Media Library"}).click();
    await page.getByRole("heading",{name:"Public media"}).waitFor();
    const libraryImage = page.locator('article img[src="'+src+'"]').first();
    await libraryImage.scrollIntoViewIfNeeded();
    await libraryImage.evaluate(img=>img.decode());
    console.log("S3 direct section preview and Media Library image decoded OK");
    process.env.MEDIA_STORAGE = "cloudinary";
    await page.evaluate(() => localStorage.clear());
    await go("/login");
    await page.fill("input[name=email]", "super_admin@test.invalid");
    await page.fill("input[name=password]", password);
    await page.click("button[type=submit]");
    await page.getByRole("button", { name: "ERP Management" }).click();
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
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), route + " overflow");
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
    const uiOutletA=await create("outlets",{client,name:"Multi UI Outlet A",location});
    const uiOutletB=await create("outlets",{client,name:"Multi UI Outlet B",location});
    await page.locator(".module-button-primary").first().click();
    await field("Client").locator("select").selectOption(client);
    await field("Project name").locator("input").fill("Multi Outlet UI Project");
    await field("Locations").locator("select").selectOption(location);
    await field("Linked outlets").locator("select").selectOption([uiOutletA,uiOutletB]);
    await page.getByText("Save record",{exact:true}).click();
    await page.getByText("Multi Outlet UI Project",{exact:true}).waitFor();
    const uiProject=(await call("records/projects?search=Multi%20Outlet%20UI%20Project",admin)).data[0];
    assert.equal(uiProject.outletCount,2);
    assert.deepEqual(new Set(uiProject.outletNames),new Set(["Multi UI Outlet A","Multi UI Outlet B"]));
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
    for(const tab of ["Outlet Overview","Recce Measurements","Linked Project","Activity History"]){
      await page.getByRole("button",{name:tab,exact:true}).click();
      await page.getByRole("button",{name:tab,exact:true}).waitFor();
    }
    await page.getByRole("button",{name:"Recce Measurements",exact:true}).click();
    await page.getByText(/Grand total · 180/).waitFor();
    const excel = page.waitForEvent("download");
    await page.getByText("Excel", { exact: true }).click();
    const xlsx = require("fs").readFileSync(await (await excel).path());
    assert(require("../../frontend/node_modules/fflate").unzipSync(xlsx)["xl/sheet.xml"]);
    for (const [token, title] of [[office, "Office Overview"], [godown, "Godown Overview"], [emp, "My Overview"]]) {
      await page.evaluate((token) => localStorage.setItem("limelight_token", token), token);
      await go("/erp");
      await page.getByText(title, { exact: true }).first().waitFor();
      await page.waitForLoadState("networkidle");
      assert.equal(await page.locator(".module-error").count(), 0);
    }
    assert.deepEqual(errors, []);
    const account = (await call("site/admins", admin))[0];
    await call("site/admins", admin, { ...account, status: "inactive" });
    await call("site/versions", web, null, "GET", 403);
    console.log(
      "Mobile home, portals, slide import, publish, ERP login, Recce refresh and print PDF, project modal, console OK",
    );
  }
  process.env.MEDIA_STORAGE="s3";
  for(const valid of [false,true]){
    const payload=new FormData();
    for(const [k,v] of Object.entries({customer:"Attachment",mobile:"1234567890",service:"Print",material:"Flex"}))payload.set(k,v);
    payload.set("file",new Blob([valid?"%PDF-1.4\n%%EOF":"invalid"],{type:"application/pdf"}),"brief.pdf");
    const response=await fetch(base+"/api/site/enquiries",{method:"POST",body:payload});
    assert.equal(response.status,valid?201:400);
  }
  const attachments=await m.model("WebsiteEnquiry").find({customer:"Attachment"});
  assert.equal(attachments.length,1);
  assert.equal(attachments[0].material,"Flex");
  assert.equal(attachments[0].attachmentKind,"pdf");
  assert.match(attachments[0].image,/^s3:limelight\/enquiries\//);
  await call("site/enquiries", web, null, "GET", 403);
  assert.equal(signed.length,0);
  const attachmentRows = await call("site/enquiries",admin);
  assert.equal(attachmentRows.find(row=>row.customer==="Attachment").image,"https://signed.invalid/attachment");
  assert.deepEqual(signed,[attachments[0].image.slice(3)]);
  const workPath="work-images/"+converted.order;
  for(const [path,key] of [[workPath,"images"],["field/"+outletA+"/photos","file"]]){
    const body=new FormData();
    body.append(key,new Blob([commands[0].input.Body],{type:"image/png"}),"test.png");
    if(key==="images")body.set("category","before");
    const response=await fetch(base+"/api/"+path,{method:"POST",headers:{Authorization:"Bearer "+admin},body});
    assert.equal(response.status,201);
  }
  const count=signed.length;
  await call(workPath,web,null,"GET",403);
  await call("field?site="+outletA,web,null,"GET",403);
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
