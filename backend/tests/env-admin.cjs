// Regression tests for environment-based administrator lifecycle:
// - initialization, idempotency (no duplicates), password rotation
// - website permission repair on EXISTING accounts (including rotation in the same startup)
// - dashboard stats 200 for ERP token, cross-portal 403, role-bound login
const assert = require("node:assert/strict");
process.env.JWT_SECRET = "verify-secret";
const { MongoMemoryServer } = require("mongodb-memory-server-core");
const m = require("mongoose");
const { initializeEnvironmentAdmins } = require("../utils/initAdmins");
const User = require("../models/User");
const jwt = require("jsonwebtoken");

const ALL_PERMISSIONS = ["content", "publish", "media", "enquiries"].sort();

async function run() {
  const db = await MongoMemoryServer.create();
  await m.connect(db.getUri());
  const { app, server: actual } = require("../server");
  const server = actual.listen(0, "127.0.0.1");
  await require("events").once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;

  async function call(url, token, body, method = body ? "POST" : "GET") {
    const res = await fetch(base + "/api/" + url, {
      method,
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + (token || "") },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    return { status: res.status, json: text.startsWith("{") ? JSON.parse(text) : text };
  }
  const login = async (email, password) => {
    const { status, json } = await call("auth/login", null, { email, password });
    assert.equal(status, 200, `login ${email}`);
    assert.ok(json.token, "login returns a session without workspace selection");
    return { token: json.token, portal: json.portal };
  };

  try {
    // --- Existing website admin with MISSING permissions + rotation in same startup ---
    await User.create({
      name: "Legacy Web Admin",
      email: "web@legacy.test",
      password: "OldPass12345!",
      role: "website_admin",
      websitePermissions: ["content"],
      status: "active",
      isFirstLogin: false,
    });

    process.env.ERP_ADMIN_EMAIL = "erp@legacy.test";
    process.env.ERP_ADMIN_PASSWORD = "ErpPass12345!";
    process.env.WEBSITE_ADMIN_EMAIL = "web@legacy.test";
    process.env.WEBSITE_ADMIN_PASSWORD = "NewPass12345!";

    const init = await initializeEnvironmentAdmins();
    assert.equal(init.website.created, false, "existing website admin not re-created");
    assert.equal(init.website.rotated, true, "password rotated on startup");
    assert.ok(init.website.permissionsGranted && init.website.permissionsGranted.length > 0, "missing permissions reported");

    const web = await User.findOne({ email: "web@legacy.test" }).select("+password");
    assert.deepEqual([...web.websitePermissions].sort(), ALL_PERMISSIONS, "permissions granted to all");
    assert.equal(await web.comparePassword("OldPass12345!"), false, "old password invalid");
    assert.equal(await web.comparePassword("NewPass12345!"), true, "new password valid");

    // Idempotent repeat: no rotation, no re-grant, no duplicates
    const init2 = await initializeEnvironmentAdmins();
    assert.equal(init2.website.rotated, false, "not rotated on repeat startup");
    assert.equal(init2.website.permissionsGranted, undefined, "no re-grant needed on repeat");
    assert.equal(init2.erp.created, false, "erp not re-created");
    const adminCount = await User.countDocuments({ role: { $in: ["super_admin", "website_admin"] } });
    assert.equal(adminCount, 2, "no duplicate admins");

    // --- API: dashboard stats 200 for ERP token; cross-portal blocked ---
    const erpSession = await login("erp@legacy.test", "ErpPass12345!");
    const webSession = await login("web@legacy.test", "NewPass12345!");
    const erpToken = erpSession.token, webToken = webSession.token;
    assert.equal(erpSession.portal, "erp");
    assert.equal(webSession.portal, "website");
    assert.equal((await call("records/dashboard/stats", erpToken)).status, 200, "dashboard stats ERP 200");
    assert.equal((await call("records/dashboard/stats", webToken)).status, 403, "website token blocked from ERP route");
    assert.equal((await call("site/admins", erpToken)).status, 403, "ERP super admin blocked from website administration");
    const forgedPortal = jwt.sign({ id: String((await User.findOne({ email: "erp@legacy.test" }))._id), issuedMs: Date.now(), portal: "website" }, process.env.JWT_SECRET, { expiresIn: "1h" });
    assert.equal((await call("site/admins", forgedPortal)).status, 403, "modified portal claim denied");
    assert.equal((await call("records/dashboard/stats", forgedPortal)).status, 403, "modified portal claim denied on ERP API");
    assert.ok((await call("site/enquiries", erpToken)).status === 200, "erp token on shared /site/enquiries allowed");
    assert.equal(
      (await call("auth/login", null, { email: "web@legacy.test", password: "NewPass12345!" })).json.portal,
      "website",
      "website-only account auto-selects authorized workspace"
    );

    console.log("env-admin lifecycle, permission repair, rotation and cross-portal: OK");
  } finally {
    await m.disconnect();
    await server.closeAllConnections();
    server.close();
    await db.stop();
  }
}

run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
