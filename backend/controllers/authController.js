
const User = require("../models/User");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const loginAttempts = new Map();
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 5;
const workspaceChallenges = new Map();

// Generate JWT token
const generateToken = (user, portal = "erp") => {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is missing in .env");
  }

  return jwt.sign(
    {
      id: user._id,
      issuedMs: Date.now(),
      role: user.role,
      portal
    },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
  );
};

// USER LOGIN
const login = async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required"
      });
    }

    const attemptKey = `${req.ip}:${String(email).toLowerCase().trim()}`;
    const currentAttempt = loginAttempts.get(attemptKey);
    if (currentAttempt && currentAttempt.startedAt + ATTEMPT_WINDOW_MS > Date.now() && currentAttempt.count >= MAX_LOGIN_ATTEMPTS) {
      return res.status(429).json({ success: false, message: "Too many login attempts. Try again in 15 minutes." });
    }

    const user = await User.findOne({
      email: email.toLowerCase().trim()
    }).select("+password");

    if (!user) {
      await bcrypt.compare(String(password), "$2a$12$C6UzMDM.H6dfI/f/IKcEe.5.0Nn0bKQ9FQ2/3dUu0qVeO4Jr2b6xK").catch(() => false);
      incrementLoginAttempts(attemptKey);
      return res.status(401).json({
        success: false,
        message: "Invalid email or password"
      });
    }

    if (user.status !== "active") {
      incrementLoginAttempts(attemptKey);
      return res.status(401).json({
        success: false,
        message: "Invalid email or password"
      });
    }

    const isMatch = await user.comparePassword(password);

    if (!isMatch) {
      incrementLoginAttempts(attemptKey);
      return res.status(401).json({
        success: false,
        message: "Invalid email or password"
      });
    }

    const workspaces = authorizedWorkspaces(user);
    if (!workspaces.length) return res.status(403).json({ success: false, message: "Access denied" });
    const requested = req.body.workspace === "website" || req.body.website === true ? "website" : req.body.workspace === "erp" ? "erp" : null;
    if (requested && !workspaces.includes(requested)) return res.status(403).json({ success: false, message: "Access denied" });
    if (requested && workspaces.length > 1) return issueWorkspaceSession(user, requested, res, attemptKey);
    if (workspaces.length > 1) {
      const challenge = require("crypto").randomBytes(32).toString("hex");
      workspaceChallenges.set(challenge, { userId: String(user._id), expiresAt: Date.now() + 2 * 60 * 1000, workspaces });
      return res.status(200).json({ success: true, selectionRequired: true, challenge, workspaces: ["erp", "website"] });
    }
    return issueWorkspaceSession(user, workspaces[0], res, attemptKey);
  } catch (error) {
    console.error("Login Error:", error);
    return res.status(500).json({ success: false, message: "Server error during login" });
  }
};

const selectWorkspace = async (req, res) => {
  res.set("Cache-Control", "no-store");
  const { challenge, workspace } = req.body || {};
  const pending = workspaceChallenges.get(challenge);
  if (!pending || pending.expiresAt <= Date.now()) {
    workspaceChallenges.delete(challenge);
    return res.status(401).json({ success: false, message: "Selection expired. Sign in again." });
  }
  workspaceChallenges.delete(challenge);
  if (!pending.workspaces.includes(workspace)) return res.status(403).json({ success: false, message: "Access denied" });
  const user = await User.findById(pending.userId);
  if (!user || user.status !== "active") return res.status(401).json({ success: false, message: "Access denied" });
  const workspaces = authorizedWorkspaces(user);
  if (!workspaces.includes(workspace)) return res.status(403).json({ success: false, message: "Access denied" });
  return issueWorkspaceSession(user, workspace, res, null);
};

const authorizedWorkspaces = (user) => {
  const workspaces = [];
  if (["super_admin", "office_admin", "godown_admin", "employee"].includes(user.role)) workspaces.push("erp");
  if (["website_admin", "super_admin"].includes(user.role) && (user.role === "super_admin" || (user.websitePermissions || []).some((p) => ["content", "publish", "media", "enquiries"].includes(p)))) workspaces.push("website");
  return workspaces;
};

const issueWorkspaceSession = async (user, portal, res, attemptKey) => {
    if (portal === "website") await require('../models/AuditLog').create({user:user.id,userName:user.name,module:"website",action:"SIGN_IN"});
    user.lastLogin = new Date();
    await user.save();
    if (attemptKey) loginAttempts.delete(attemptKey);

    const token = generateToken(user, portal);

    return res.status(200).json({
      success: true,
      message: "Login successful",
      portal,
      token,
      user: {
        id: user._id,
        employeeId: user.employeeId,
        name: user.name,
        email: user.email,
        role: user.role,websitePermissions:user.websitePermissions,
        department: user.department,
        designation: user.designation,
        profileImage: user.profileImage,
        isFirstLogin: user.isFirstLogin
      }
    });
};

function incrementLoginAttempts(key) {
  const attempt = loginAttempts.get(key);
  if (!attempt || attempt.startedAt + ATTEMPT_WINDOW_MS <= Date.now()) loginAttempts.set(key, { count: 1, startedAt: Date.now() });
  else attempt.count += 1;
  if (loginAttempts.size > 5000) {
    for (const [attemptKey, value] of loginAttempts) if (value.startedAt + ATTEMPT_WINDOW_MS <= Date.now()) loginAttempts.delete(attemptKey);
  }
}

// GET LOGGED-IN USER PROFILE
const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select("-password");

    if (!user || user.status !== "active") {
      return res.status(404).json({
        success: false,
        message: "Active user not found"
      });
    }

    return res.status(200).json({
      success: true,
      user
    });
  } catch (error) {
    console.error("Get Profile Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch user profile"
    });
  }
};

// CREATE FIRST SUPER ADMIN
// This endpoint will be connected through a protected route later.
const createInitialAdmin = async (req, res) => {
  try {
    const setupKey = req.headers["x-setup-key"];

    if (
      !process.env.INITIAL_ADMIN_SETUP_KEY ||
      setupKey !== process.env.INITIAL_ADMIN_SETUP_KEY
    ) {
      return res.status(403).json({
        success: false,
        message: "Invalid setup authorization"
      });
    }

    const existingAdmin = await User.findOne({
      role: "super_admin"
    });

    if (existingAdmin) {
      return res.status(409).json({
        success: false,
        message: "Super Admin already exists"
      });
    }

    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: "Name, email and password are required"
      });
    }

    if (password.length < 12) {
      return res.status(400).json({
        success: false,
        message: "Password must contain at least 12 characters"
      });
    }

    const normalizedEmail = email.toLowerCase().trim();

    const existingUser = await User.findOne({
      email: normalizedEmail
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "This email is already registered"
      });
    }

    const admin = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password,
      role: "super_admin",
      status: "active",
      isFirstLogin: true
    });

    return res.status(201).json({
      success: true,
      message: "Initial Super Admin created successfully",
      user: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role
      }
    });
  } catch (error) {
    console.error("Initial Admin Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create initial Super Admin"
    });
  }
};

module.exports = {
  login,
  selectWorkspace,
  getMe,
  createInitialAdmin
};
