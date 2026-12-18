if (require.main === module) require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const User = require("./models/User");
const { initializeEnvironmentAdmins } = require("./utils/initAdmins");

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    methods: ["GET", "POST", "PUT", "DELETE"],
  },
});

app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true,
  }),
);

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

const serveFrontend = process.env.SERVE_FRONTEND === "true";
if (serveFrontend) {
  const path = require("node:path");
  const dist = path.resolve(__dirname, "../frontend/dist");
  const index = path.join(dist, "index.html");
  if (!require("node:fs").existsSync(index)) throw Error("Build frontend/dist before starting the combined service");
  const files = express.static(dist, { index: false });
  app.get(/^(?!\/api(?:\/|$)|\/socket\.io(?:\/|$)).*/, (req, res, next) => {
    files(req, res, () => {
      if (path.extname(req.path) || !req.accepts("html")) return next();
      res.set("Cache-Control", "no-cache").sendFile(index);
    });
  });
}
if (require.main === module && !serveFrontend)
  app.get("/", (req, res) => {
    res.json({
      success: true,
      message: "LIMELIGHT ERP Backend is Running",
    });
  });

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    database: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
  });
});

app.use("/api/field", require("./routes/field"));
app.use("/api/site", require("./routes/site"));
app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/work-images", require("./routes/workImageRoutes"));
app.use("/api/notifications", require("./routes/notificationRoutes"));
app.use("/api/reports", require("./routes/reportRoutes"));
app.use("/api/records", require("./routes/recordRoutes"));

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error("Authentication required"));
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select("role status passwordChangedAt");
    if (!user || user.role === "website_admin" || user.status !== "active")
      return next(new Error("Account is inactive"));
    if (decoded.portal && decoded.portal !== "erp") return next(new Error("Use the ERP sign-in portal"));
    if (user.passwordChangedAt && (decoded.issuedMs ?? decoded.iat * 1000) < user.passwordChangedAt.getTime())
      return next(new Error("Session expired"));
    socket.data.userId = String(user._id);
    next();
  } catch (error) {
    next(new Error("Invalid authentication"));
  }
});

io.on("connection", (socket) => {
  socket.join(`user:${socket.data.userId}`);
  console.log("ERP client connected:", socket.id);

  socket.on("disconnect", () => {
    console.log("ERP client disconnected:", socket.id);
  });
});

app.set("io", io);

app.use((req, res, next) => {
  if (app.locals.preview && !req.path.startsWith("/api/")) return app.locals.preview(req, res, next);
  next();
});
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

app.use((error, req, res, next) => {
  const status =
    error.code === 11000
      ? 409
      : error.code === "LIMIT_FILE_SIZE"
        ? 413
        : error.name === "MulterError"
          ? 400
          : error.name === "ValidationError" || error.name === "CastError"
            ? 400
            : error.status || 500;
  if (status >= 500) console.error("ERP request failed", error.name);
  const message =
    status === 409
      ? "A record with that unique value already exists"
      : status === 400
        ? error.message
        : status >= 500
          ? "Internal server error"
          : error.message;
  res.status(status).json({ success: false, message });
});

const PORT = process.env.PORT || 5000;

module.exports = { app, server, io };
if (require.main === module)
  mongoose
    .connect(process.env.MONGO_URI)
    .then(async () => {
      console.log("MongoDB Connected Successfully");
      try {
        const admins = await initializeEnvironmentAdmins();
        if (admins.erp.created) console.log("ERP Super Admin initialized from environment");
        if (admins.erp.rotated) console.log("ERP Super Admin password rotated from environment");
        if (admins.website.created) console.log("Website Admin initialized from environment");
        if (admins.website.rotated) console.log("Website Admin password rotated from environment");
      } catch (error) {
        console.error("Administrator initialization failed:", error.message);
        process.exit(1);
      }
      server.listen(PORT, () => {
        console.log(`LIMELIGHT ERP Server running on port ${PORT}`);
      });
    })
    .catch((error) => {
      console.error("MongoDB Connection Failed:", error.message);
      process.exit(1);
    });
