// Local-only preview. Never read dotenv or accept a database connection string.
const { MongoMemoryServer } = require("mongodb-memory-server-core");
const mongoose = require("mongoose");
const { randomUUID } = require("crypto");
const fs = require("fs"),
  path = require("path"),
  express = require("express");
async function start() {
  const port=Number(process.env.PREVIEW_PORT||4173);
  const root = fs.mkdtempSync(path.join(require("os").tmpdir(), "limelight-preview-"));
  const dist = path.resolve(__dirname, "../../frontend/dist");
  const assets = path.join(root, "media");
  fs.mkdirSync(assets);
  const db = await MongoMemoryServer.create({ instance: { ip: "127.0.0.1" } });
  for (const key of Object.keys(process.env))
    if (key.startsWith("CLOUDINARY") || key === "MONGO_URI") delete process.env[key];
  process.env.SERVE_FRONTEND = "false";
  process.env.JWT_SECRET = randomUUID();
  process.env.CLIENT_URL = "http://127.0.0.1:"+port+"";
  const { app, server } = require("../server");
  await mongoose.connect(db.getUri());
  const User = require("../models/User");
  const logins = {};
  for (const role of ["super_admin", "office_admin", "employee", "godown_admin", "website_admin"]) {
    const password = randomUUID(),
      email = role + "@preview.invalid";
    await User.create({
      name: "Preview " + role,
      email,
      password,
      role,
      isFirstLogin: false,
      websitePermissions: role === "website_admin" ? ["content", "media", "publish", "enquiries"] : [],
    });
    logins[role] = { email, password };
  }
  const credentials = path.join(root, "accounts.json");
  fs.writeFileSync(credentials, JSON.stringify(logins, null, 2), { mode: 0o600 });
  // no external API calls from a local build
  const preview = express.Router();
  preview.use((req, res, next) => {
    res.setHeader("Content-Security-Policy", "connect-src 'self' ws://127.0.0.1:"+port+"; object-src 'none'");
    next();
  });
  preview.use(
    "/preview-assets",
    express.static(assets, {
      fallthrough: false,
      setHeaders: (r) => r.setHeader("X-Content-Type-Options", "nosniff"),
    }),
  );
  preview.use(require("../utils/compressedAssets")(dist));
  preview.use(express.static(dist));
  preview.get("*", (req, res) => res.sendFile(path.join(dist, "index.html")));
  app.locals.preview = preview;
  app.locals.previewAsset = async (file,folder) => {
    const ext = folder==="Models"?"glb":{
      "image/webp": "webp",
      "image/jpeg": "jpg",
      "image/png": "png",
      "video/mp4": "mp4",
      "application/pdf": "pdf",
    }[file?.mimetype];
    if (!ext) throw Object.assign(Error("Unsupported preview file"), { status: 400 });
    const key = randomUUID() + "." + ext;
    await fs.promises.writeFile(path.join(assets, key), file.buffer);
    return {
      kind:ext==="glb"?"model":ext === "mp4" ? "video" : ext === "pdf" ? "document" : "image",
      secure_url: "/preview-assets/" + key,
      public_id: key,
    };
  };
  app.locals.removePreviewAsset = (id) => fs.promises.unlink(path.join(assets, path.basename(id)));
  server.listen(port, "127.0.0.1", () => console.log("Preview http://127.0.0.1:"+port+"", credentials));
}
start().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
