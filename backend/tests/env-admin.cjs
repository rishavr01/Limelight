// Regression tests for environment-based ERP administrator lifecycle:
// - initialization, idempotency (no duplicates), password rotation
// - website-only accounts are rejected and never seeded
// - dashboard stats 200 for ERP token, forged portal claim 403, role-bound login
const assert = require("node:assert/strict");
process.env.JWT_SECRET = "verify-secret";
const { MongoMemoryServer } = require("mongodb-memory-server-core");
const m = require("mongoose");
const { initializeEnvironmentAdmins } = require("../utils/initAdmins");
const User = require("../models/User");
const jwt = require("jsonwebtoken");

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
    // --- A legacy website-only account exists but must never be seeded or auto-promoted
    await m.connection.db.collection("users").insertOne({
      name: "Legacy Web Admin",
      email: "web@legacy.test",
      password: await require("bcryptjs").hash("OldPass12345!", 4),
      role: "website_admin",
      websitePermissions: ["content"],
      status: "active",
      isFirstLogin: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    process.env.ERP_ADMIN_EMAIL = "erp@legacy.test";
    process.env.ERP_ADMIN_PASSWORD = "ErpPass12345!";
    delete process.env.WEBSITE_ADMIN_EMAIL;
    delete process.env.WEBSITE_ADMIN_PASSWORD;

    const init = await initializeEnvironmentAdmins();
    assert.equal(init.erp.created, true, "ERP super admin created");
    assert.equal(init.erp.rotated, false, "ERP not rotated on first run");
    assert.equal(init.website, undefined, "no website admin initialized");

    // Idempotent repeat: no duplicates, no rotation.
    const init2 = await initializeEnvironmentAdmins();
    assert.equal(init2.erp.created, false, "erp not re-created");
    assert.equal(init2.erp.rotated, false, "erp not rotated on repeat");
    assert.equal(await User.countDocuments({ role: "super_admin" }), 1, "no duplicate super admins");

    // Rotation of the ERP admin on a later startup.
    process.env.ERP_ADMIN_PASSWORD = "ErpPass67890!";
    const init3 = await initializeEnvironmentAdmins();
    assert.equal(init3.erp.rotated, true, "ERP password rotated on startup");
    const erp = await User.findOne({ email: "erp@legacy.test" }).select("+password");
    assert.equal(await erp.comparePassword("ErpPass12345!"), false, "old ERP password invalid");
    assert.equal(await erp.comparePassword("ErpPass67890!"), true, "new ERP password valid");

    // --- API: dashboard stats 200 for ERP token; website-only and forged portal denied
    const erpSession = await login("erp@legacy.test", "ErpPass67890!");
    assert.equal(erpSession.portal, "erp");
    assert.equal((await call("records/dashboard/stats", erpSession.token)).status, 200, "dashboard stats ERP 200");
    assert.equal((await call("site/enquiries", erpSession.token)).status, 200, "ERP token on /site/enquiries allowed");

    // Website-only account cannot obtain a session at all.
    const webLogin = await call("auth/login", null, { email: "web@legacy.test", password: "OldPass12345!" }, "POST", 403);
    assert.equal(webLogin.json.token, undefined, "website-only login issues no token");

    // Forged portal claim denied.
    const forgedPortal = jwt.sign(
      { id: String(erp._id), issuedMs: Date.now(), portal: "website" },
      process.env.JWT_SECRET,
      { expiresIn: "1h" },
    );
    assert.equal((await call("records/dashboard/stats", forgedPortal)).status, 403, "modified portal claim denied");
    assert.equal((await call("site/enquiries", forgedPortal)).status, 403, "modified portal claim denied on ERP API");

    // A legacy website-portal token bound to a real website user is denied.
    const webUser = await m.model("User").findOne({ email: "web@legacy.test" });
    const legacyWeb = jwt.sign(
      { id: String(webUser._id), issuedMs: Date.now(), role: "website_admin", portal: "website" },
      process.env.JWT_SECRET,
      { expiresIn: "1h" },
    );
    assert.equal((await call("records/dashboard/stats", legacyWeb)).status, 403, "legacy website token denied from ERP API");
    assert.equal((await call("site/enquiries", legacyWeb)).status, 403, "legacy website token denied from enquiries");

    console.log("env-admin ERP lifecycle, rotation, idempotency and website rejection: OK");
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