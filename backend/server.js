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
if (process.env.TRUST_LOOPBACK_PROXY === "true") app.set("trust proxy", "loopback");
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
if (require.main === module && !serveFrontend)
  app.get("/", (req, res) => {
    res.json({
      success: true,
      message: "LIMELIGHT ERP Backend is Running",
    });
  });

app.get("/api/media/:name", require("./utils/storage").serve);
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

const {pages:publicPaths,slug,visibleSite,metadata}=require("./utils/publicSite");
const xml = (value) => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
app.get("/sitemap.xml", async (req, res, next) => {
  try {
    const page = await mongoose.model("SiteVersion").findOne({ published: true }).sort("-createdAt -_id").lean();
    const content = visibleSite(page) || {};
    if(content.withdrawn)return res.type("application/xml").send('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"/>');
    const base = String(content.seoSiteUrl || process.env.PUBLIC_SITE_URL || process.env.CLIENT_URL || "").replace(/\/$/, "");
    if (!base) return res.status(503).type("text/plain").send("Set PUBLIC_SITE_URL or CLIENT_URL to generate the sitemap.");
    const urls = page ? Object.entries(publicPaths).filter(([key]) => !content[`seo${key[0].toUpperCase()}${key.slice(1)}NoIndex`] && content[`page${key[0].toUpperCase()}${key.slice(1)}Published`] !== false).map(([key, path]) => {
      const canonical = content[`seo${key[0].toUpperCase()}${key.slice(1)}Canonical`];
      return canonical || (base + path);
    }) : [];
    const sections = (content.sections || []).filter((section) => !section.disabled);
    for (const section of sections) {
      if (/^\/pages\/[a-z0-9-]+$/.test(section.page) && !urls.includes(base+section.page)) urls.push(base+section.page);
    }
    if (page && !content.seoServicesNoIndex && content.pageServicesPublished !== false) {
      const products = sections.filter((section) => section.kind === "Product");
      const names = [...products, ...sections.filter((section) => section.kind === "Services").flatMap((section) => String(section.text || "").split("\n").filter(Boolean).map((heading) => ({ heading })))];
      const seen = new Set();
      for (const product of names) {
        const path = "/services/" + slug(product.slug || product.heading);
        if (path.endsWith("/") || seen.has(path)) continue;
        seen.add(path);
        urls.push(base + path);
      }
    }
    if (page && !content.seoPortfolioNoIndex && content.pagePortfolioPublished !== false) {
      for (const project of sections.filter((section) => section.kind === "Portfolio")) {
        const path = "/portfolio/" + slug(project.slug || project.heading);
        if (!path.endsWith("/")) urls.push(base + path);
      }
    }
    const entries = [...new Set(urls)].map((loc) => `<url><loc>${xml(loc)}</loc>${page.updatedAt ? `<lastmod>${new Date(page.updatedAt).toISOString()}</lastmod>` : ""}</url>`).join("");
    res.set("Cache-Control", "public, max-age=300").type("application/xml").send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries}</urlset>`);
  } catch (error) { next(error); }
});
app.get("/robots.txt", (req, res) => {
  const origin = String(process.env.PUBLIC_SITE_URL || process.env.CLIENT_URL || "").replace(/\/$/, "");
  const privateRoutes = ["login", "store-admin", "erp", "projects", "outlets", "recce", "work-orders", "enquiries", "employees", "attendance", "clients", "inventory", "suppliers", "stock-movements", "cash-flow", "purchases", "invoices", "payments", "locations", "payroll", "leave", "audit-logs", "notifications", "reports", "api"];
  const body = ["User-agent: *", "Allow: /", ...privateRoutes.map((route) => `Disallow: /${route}`), ...(origin ? [`Sitemap: ${origin}/sitemap.xml`] : [])].join("\n") + "\n";
  res.set("Cache-Control", "public, max-age=300").type("text/plain").send(body);
});

if (serveFrontend) {
  const path = require("node:path");
  const dist = path.resolve(__dirname, "../frontend/dist");
  const index = path.join(dist, "index.html");
  if (!require("node:fs").existsSync(index)) throw Error("Build frontend/dist before starting the combined service");
  app.use(require("./utils/compressedAssets")(dist));
  const files = express.static(dist, { index: false });
  const shell = require("node:fs").readFileSync(index,"utf8");
  app.get(/^(?!\/api(?:\/|$)|\/socket\.io(?:\/|$)).*/, (req, res, next) => {
    files(req, res, () => {
      if (path.extname(req.path) || !req.accepts("html")) return next();
      res.set("Cache-Control","no-cache");
      if(!Object.values(publicPaths).includes(req.path) && !/^\/(services|portfolio|pages)\//.test(req.path))
        return res.send(metadata(shell,req.path,null).html);
      mongoose.model("SiteVersion").findOne({published:true}).sort("-createdAt -_id").lean().then(page=>{
        const result=metadata(shell,req.path,visibleSite(page));
        res.status(result.status).send(result.html);
      }).catch(()=>res.send(metadata(shell,req.path,null).html));
    });
  });
}

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error("Authentication required"));
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select("role status passwordChangedAt");
    if (!user || !["super_admin", "office_admin", "godown_admin", "employee"].includes(user.role) || user.status !== "active")
      return next(new Error("Account is inactive"));
    if (decoded.portal !== "erp") return next(new Error("Use the ERP sign-in portal"));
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
  if (status >= 500) console.error("Request failed", status, req.method, req.path, error.code || error.name);
  const message =
    status === 409
      ? "A record with that unique value already exists"
      : status === 400
        ? error.message
        : status >= 500
          ? error.code === "MEDIA_STORAGE_UNAVAILABLE" ? "Media storage is not configured" : "Internal server error"
          : error.message;
  res.status(status).json({ success: false, message, ...(error.code === "MEDIA_STORAGE_UNAVAILABLE" ? { code: error.code } : {}) });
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
