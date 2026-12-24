// Ensures the environment admin bootstrap is ERP-only:
// - it never creates or repairs a website_admin account or website permissions
// - it initializes/rotates only the ERP super admin, idempotently
const assert = require("node:assert/strict");
process.env.JWT_SECRET = "verify-secret";
const m = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server-core");
const { initializeEnvironmentAdmins, ensureAdmin } = require("../utils/initAdmins");
const User = require("../models/User");

async function test() {
  const db = await MongoMemoryServer.create();
  await m.connect(db.getUri());

  // A legacy website-only account must not be modified or granted website permissions.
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

  process.env.WEBSITE_ADMIN_EMAIL = "web@legacy.test";
  process.env.WEBSITE_ADMIN_PASSWORD = "NewPass12345!";
  process.env.ERP_ADMIN_EMAIL = "erp@legacy.test";
  process.env.ERP_ADMIN_PASSWORD = "ErpPass12345!";

  const init = await initializeEnvironmentAdmins();
  assert.equal(init.website, undefined, "no website admin initialized");

  const web = await m.model("User").findOne({ email: "web@legacy.test" }).select("+password");
  assert.equal(web.role, "website_admin", "legacy website role untouched by bootstrap");
  assert.deepEqual([...(web.websitePermissions || [])], [], "website permissions no longer part of the ERP user model");
  assert.equal(await web.comparePassword("OldPass12345!"), true, "legacy website password not rotated");
  assert.equal(await User.countDocuments({ role: "website_admin" }), 1, "no website admin created");

  // ensureAdmin must refuse to touch a website account even if asked for an ERP role mismatch
  const ensure = await ensureAdmin({
    email: "web@legacy.test",
    password: "NewPass12345!",
    role: "super_admin",
    label: "ERP Administrator",
  });
  assert.equal(ensure.created, false, "ensureAdmin does not create a super admin from a website email");
  const after = await m.model("User").findOne({ email: "web@legacy.test" });
  assert.equal(after.role, "website_admin", "ensureAdmin does not flip a website account's role");

  // ERP admin init/rotation works and is idempotent.
  const init2 = await initializeEnvironmentAdmins();
  assert.equal(init2.erp.created, false, "ERP not re-created");
  assert.equal(init2.erp.rotated, false, "ERP not re-rotated");
  assert.equal(await User.countDocuments({ role: "super_admin" }), 1, "single ERP super admin");

  console.log("ERP-only bootstrap: no website seeding/permission repair OK");
  await m.disconnect();
  process.exit(0);
}

test().catch((e) => { console.error(e); process.exitCode = 1; });