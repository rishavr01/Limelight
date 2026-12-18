const User = require("../models/User");

const MIN_PASSWORD_LENGTH = 12;
const ALL_WEBSITE_PERMISSIONS = ["content", "publish", "media", "enquiries"];

function normalizeEmail(email) {
  return String(email || "").toLowerCase().trim();
}

async function ensureAdmin({ email, password, role, label, fullWebsitePermissions = false }) {
  const normalized = normalizeEmail(email);
  if (!normalized || !password) {
    return { created: false, rotated: false, skipped: "missing environment variable" };
  }
  if (String(password).length < MIN_PASSWORD_LENGTH) {
    throw Object.assign(
      new Error(`${label} password must contain at least ${MIN_PASSWORD_LENGTH} characters`),
      { status: 500 }
    );
  }

  let user = await User.findOne({ email: normalized }).select("+password");
  if (!user) {
    user = await User.create({
      name: label,
      email: normalized,
      password,
      role,
      status: "active",
      isFirstLogin: true,
      ...(fullWebsitePermissions ? { websitePermissions: [...ALL_WEBSITE_PERMISSIONS] } : {})
    });
    return { created: true, rotated: false, userId: String(user._id), email: normalized };
  }

  // Only rotate the password when the existing account already holds this admin role.
  // Never flip roles or overwrite other fields on an existing account.
  let rotated = false;
  if (user.role === role) {
    const match = await user.comparePassword(password);
    if (!match) {
      user.password = password;
      user.passwordChangedAt = new Date();
      rotated = true;
      await user.save();
    }

    // Phase 4/5: the environment-managed Website Administrator must automatically
    // receive every supported website management permission, idempotently.
    // Grant even when the password rotated in the same startup.
    if (fullWebsitePermissions) {
      const missing = ALL_WEBSITE_PERMISSIONS.filter((p) => !user.websitePermissions?.includes(p));
      if (missing.length > 0) {
        user.websitePermissions = ALL_WEBSITE_PERMISSIONS;
        await user.save();
        return {
          created: false,
          rotated,
          userId: String(user._id),
          email: normalized,
          permissionsGranted: missing
        };
      }
    }
  }

  return { created: false, rotated, userId: String(user._id), email: normalized };
}

async function initializeEnvironmentAdmins() {
  const results = {
    erp: await ensureAdmin({
      email: process.env.ERP_ADMIN_EMAIL,
      password: process.env.ERP_ADMIN_PASSWORD,
      role: "super_admin",
      label: "ERP Administrator"
    }),
    website: await ensureAdmin({
      email: process.env.WEBSITE_ADMIN_EMAIL,
      password: process.env.WEBSITE_ADMIN_PASSWORD,
      role: "website_admin",
      label: "Website Administrator",
      fullWebsitePermissions: true
    })
  };
  return results;
}

module.exports = { initializeEnvironmentAdmins, ensureAdmin, ALL_WEBSITE_PERMISSIONS };
