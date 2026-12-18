// Tests permission repair on an EXISTING website admin with missing permissions,
// including the case where the password rotates in the same startup.
const assert = require("node:assert/strict");
process.env.JWT_SECRET = "verify-secret";
const m = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server-core");
const { initializeEnvironmentAdmins } = require("../utils/initAdmins");
const User = require("../models/User");

async function test() {
  const db = await MongoMemoryServer.create();
  await m.connect(db.getUri());

  // Pre-existing website admin with MISSING permissions and an old password
  await User.create({
    name: "Legacy Web Admin",
    email: "web@legacy.test",
    password: "OldPass12345!",
    role: "website_admin",
    websitePermissions: ["content"], // missing publish, media, enquiries
    status: "active",
    isFirstLogin: false,
  });

  process.env.WEBSITE_ADMIN_EMAIL = "web@legacy.test";
  process.env.WEBSITE_ADMIN_PASSWORD = "NewPass12345!"; // triggers rotation
  process.env.ERP_ADMIN_EMAIL = "erp@legacy.test";
  process.env.ERP_ADMIN_PASSWORD = "ErpPass12345!";

  const init = await initializeEnvironmentAdmins();
  assert.equal(init.website.created, false, "existing website admin not re-created");
  assert.equal(init.website.rotated, true, "password rotated");

  const web = await User.findOne({ email: "web@legacy.test" }).select("+password");
  assert.deepEqual([...web.websitePermissions].sort(), ["content","enquiries","media","publish"], "permissions granted to all");
  assert.equal(await web.comparePassword("OldPass12345!"), false, "old password invalid");
  assert.equal(await web.comparePassword("NewPass12345!"), true, "new password valid");

  // Idempotent: second startup with same (new) password should not rotate or re-grant
  const init2 = await initializeEnvironmentAdmins();
  assert.equal(init2.website.rotated, false, "not rotated on repeat");
  assert.equal(init2.website.permissionsGranted, undefined, "no re-grant needed on repeat");

  console.log("Existing website admin permission repair + rotation OK");
  await m.disconnect();
  process.exit(0);
}

test().catch((e) => { console.error(e); process.exitCode = 1; });
