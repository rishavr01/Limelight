
const jwt = require("jsonwebtoken");
const User = require("../models/User");

exports.protect = async (req, res, next) => {
  try {
    let token;

    if (
      req.headers.authorization &&
      req.headers.authorization.startsWith("Bearer ")
    ) {
      token = req.headers.authorization.split(" ")[1];
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Please login to access this resource"
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.id);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User no longer exists"
      });
    }

    if (user.status && user.status !== "active") {
      return res.status(403).json({
        success: false,
        message: "Your account is inactive"
      });
    }

    if (user.passwordChangedAt && (decoded.issuedMs ?? decoded.iat*1000) < user.passwordChangedAt.getTime()) {
      return res.status(401).json({ success: false, message: "Password changed; please sign in again" });
    }

    const isSiteRoute = req.originalUrl.startsWith("/api/site");
    const isAuthRoute = req.originalUrl.startsWith("/api/auth");
    if (!isSiteRoute && !isAuthRoute && decoded.portal === "website") {
      return res.status(403).json({
        success: false,
        message: "Use the correct sign-in portal"
      });
    }

    if((decoded.portal === "website" || user.role==="website_admin") && !isSiteRoute && !(isAuthRoute&&["/me","/change-password"].includes(req.path)))return res.sendStatus(403)
    req.portal = decoded.portal;
    req.user = user;

    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired authentication token"
    });
  }
};
