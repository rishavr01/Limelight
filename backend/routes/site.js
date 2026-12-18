const router = require("express").Router(),
  m = require("mongoose");
const { rateLimit } = require("express-rate-limit");
const { run, audit, photo, upload, privateUrl, publicAsset } = require("../utils/agency");
const { check } = require("../utils/relationships");
const User = require("../models/User"),
  Audit = require("../models/AuditLog"),
  Client = require("../models/Client"),
  Project = require("../models/Project"),
  Work = require("../models/WorkOrder"),
  Outlet = require("../models/Outlet");
const model = (name, fields) => m.model(name, new m.Schema(fields, { timestamps: true }));
const ref = m.Schema.Types.ObjectId;
const Page = model("SiteVersion", {
  parent: { type: String, unique: true, sparse: true },
  published: Boolean,
  content: m.Schema.Types.Mixed,
  author: String,
});
const Media = model("SiteMedia", {
  kind: String,
  name: String,
  alt: String,
  folder: String,
  url: String,
  publicId: String,
  archived: Boolean,
});
const fields =
  "customer company mobile email service state city location outlet width height quantity description expected".split(
    " ",
  );
const Lead = model("WebsiteEnquiry", {
  submissionId: { type: String, unique: true, sparse: true, select: false },
  ...Object.fromEntries(fields.map((f) => [f, String])),
  area: String,
  image: String,
  estimates: [m.Schema.Types.Mixed],
  status: { type: String, default: "New" },
  notes: String,
  followUp: Date,
  recceDate: Date,
  assigned: ref,
  client: ref,
  project: ref,
  order: ref,
});
const isERP = (req) => req.portal !== "website" && ["super_admin", "office_admin"].includes(req.user.role);
const allow = (permission) => (req, res, next) =>
  req.user.role === "super_admin" ||
  (permission === "enquiries" && isERP(req)) ||
  (req.user.role === "website_admin" && req.user.websitePermissions.includes(permission))
    ? next()
    : res.sendStatus(403);
router.get(
  "/",
  run(async (req, res) => {
    const page = await Page.findOne({ published: true }).sort("-createdAt -_id");
    res.json(page ? { ...page.content, sections: page.content.sections.filter((s) => !s.disabled) } : null);
  }),
);
router.post(
  "/enquiries",
  rateLimit({ windowMs: 900000, limit: 10 }),
  upload,
  run(async (req, res) => {
    const input = {};
    for (const f of fields) {
      input[f] = String(req.body[f] ?? "").trim();
      check(input[f].length <= (f === "description" ? 3000 : 180), "Field too long");
    }
    check(
      input.customer &&
        input.service &&
        input.mobile.replace(/\D/g, "").length >= 7 &&
        /^\+?[\d ()-]{7,22}$/.test(input.mobile) &&
        (!input.email || /^\S+@\S+\.\S+$/.test(input.email)),
      "Check contact details",
    );
    check(!input.quantity || /^[1-9]\d{0,6}$/.test(input.quantity), "Invalid quantity");
    if (input.width || input.height) {
      const { area } = await import("../utils/area.mjs");
      try {
        input.area = area([input]);
      } catch {
        check(false, "Enter both dimensions in feet");
      }
    }
    if (req.body.submissionId) {
      check(/^[a-f0-9]{32}$/.test(req.body.submissionId), "Invalid request identifier");
      input.submissionId = req.body.submissionId;
      if (await Lead.exists({ submissionId: input.submissionId })) return res.sendStatus(201);
    }
    if (req.file) input.image = (await photo(req.file, "enquiries", true)).public_id;
    try {
      await Lead.create(input);
    } catch (error) {
      if (error.code === 11000 && error.keyPattern?.submissionId) return res.sendStatus(201);
      throw error;
    }
    await require("../utils/notifyUsers")(
      await User.find({ role: { $in: ["super_admin", "office_admin"] }, status: "active" }).distinct("_id"),
      {
        title: "Website enquiry",
        message: "New quotation request received",
        type: "system",
        link: "/enquiries",
        io: req.app.get("io"),
      },
    );
    res.sendStatus(201);
  }),
);
router.use(require("../middleware/authMiddleware").protect);
router.get(
  "/enquiries",
  allow("enquiries"),
  run(async (req, res) => {
    const rows = await Lead.find()
      .sort("-createdAt")
      .select(isERP(req) ? "" : "-estimates -notes -assigned -project -order -client -followUp -recceDate")
      .lean();
    res.json(rows.map((r) => ({ ...r, image: r.image && privateUrl(r.image) })));
  }),
);
router.put(
  "/enquiries/:id",
  allow("enquiries"),
  run(async (req, res) => {
    const { status, notes, assigned, followUp, recceDate } = req.body;
    check(
      [
        "New",
        "Assigned",
        "Contacted",
        "Recce Required",
        "Recce Scheduled",
        "Recce Completed",
        "Quotation Prepared",
        "Quotation Sent",
        "Approved",
        "Rejected",
        "Closed",
      ].includes(status),
      "Invalid status",
    );
    const changes = { status };
    if (isERP(req)) {
      if (assigned)
        check(
          m.isObjectIdOrHexString(assigned) &&
            (await User.exists({
              _id: assigned,
              role: "employee",
              status: "active",
              ...(req.user.role === "office_admin" ? { assignedAdmin: req.user.id } : {}),
            })),
          "Invalid assignment",
        );
      Object.assign(changes, {
        notes: String(notes || "").slice(0, 5000),
        assigned: assigned || null,
        followUp: followUp || null,
        recceDate: recceDate || null,
      });
    } else check(["New", "Contacted", "Closed"].includes(status), "ERP access required");
    const updated = await Lead.findOneAndUpdate(
      {
        _id: req.params.id,
        project: null,
        status: isERP(req) ? { $ne: "Converted" } : { $in: ["New", "Contacted", "Closed"] },
      },
      changes,
    );
    check(updated, "Status locked");
    await audit(req, "STATUS", "website", updated.id, status);
    res.sendStatus(204);
  }),
);
router.post(
  "/enquiries/:id/estimate",
  (req, res, next) => isERP(req) ? next() : res.sendStatus(403),
  run(async (req, res) => {
    const lead = await Lead.findOne({ _id: req.params.id, project: null });
    const { rate } = req.body;
    check(
      lead && lead.status !== "Converted" && /^\d{1,9}(\.\d{1,2})?$/.test(String(rate)),
      "Enter a non-negative rate",
    );
    const basis = lead.area || lead.quantity || "1";
    const hundredths = (n) => {
      const [whole, fraction = ""] = String(n).split(".");
      return BigInt(whole + fraction.padEnd(2, "0"));
    };
    const cents = (hundredths(basis) * hundredths(rate) + 50n) / 100n;
    const estimate = {
      customer: lead.customer,
      company: lead.company,
      service: lead.service,
      outlet: lead.outlet,
      width: lead.width,
      height: lead.height,
      quantity: lead.quantity || 1,
      area: lead.area,
      rate: String(rate),
      amount: String(cents / 100n) + "." + String(cents % 100n).padStart(2, "0"),
      date: new Date().toISOString().slice(0, 10),
    };
    check(
      (
        await Lead.updateOne(
          { _id: lead.id, project: null, status: lead.status },
          { $set: { status: "Quotation Prepared" }, $push: { estimates: estimate } },
        )
      ).modifiedCount,
      "Refresh the enquiry",
    );
    await audit(req, "QUOTE", "website", lead.id);
    res.sendStatus(201);
  }),
);
router.post(
  "/enquiries/:id/convert",
  (req, res, next) => isERP(req) ? next() : res.sendStatus(403),
  run(async (req, res) => {
    // Reserve stable IDs atomically so a retry can resume partial writes on standalone MongoDB.
    const createdBy = req.user._id;
    if (req.body.client)
      check(
        m.isObjectIdOrHexString(req.body.client) &&
          (await Client.exists({ _id: req.body.client, status: "active" })),
        "Invalid client",
      );
    const id = () => new m.Types.ObjectId();
    const lead =
      (await Lead.findOneAndUpdate(
        { _id: req.params.id, status: "Approved", project: null },
        { $set: { project: id(), client: req.body.client || id(), order: id() } },
        { new: true },
      )) || (await Lead.findOne({ _id: req.params.id, status: "Approved", project: { $ne: null } }));
    if (!lead) return res.status(409).json({ message: "Approval required or already converted" });
    const {
      client,
      project,
      order,
      service,
      customer,
      company,
      mobile,
      email,
      city,
      state,
      location,
      assigned,
    } = lead;
    const ensure = async (Model, _id, data) => {
      if (!(await Model.exists({ _id }))) await Model.create({ _id, createdBy, ...data });
    };
    await ensure(Client, client, {
      companyName: (company || customer).slice(0, 160),
      contactPerson: customer.slice(0, 120),
      phone: mobile,
      email,
      city,
      state,
    });
    const projectName = (service + " · " + (company || customer)).slice(0, 180);
    await ensure(Project, project, { name: projectName, client, enquiry: lead.id });
    if (lead.outlet)
      await ensure(Outlet, lead._id, {
        name: lead.outlet,
        client,
        project,
        address: location,
        city,
        state,
        assignedEmployee: assigned,
        workOrder: order,
      });
    await ensure(Work, order, {
      projectName,
      project,
      client,
      category: service,
      description: lead.description,
      city,
      state,
      outlet: lead.outlet ? lead._id : undefined,
      assignedEmployees: assigned ? [assigned] : [],
    });
    const done = await Lead.updateOne(
      { _id: lead.id, status: "Approved" },
      { $set: { status: "Converted" } },
    );
    if (!done.modifiedCount) return res.sendStatus(409);
    if (lead.outlet) await audit(req, "CREATE", "outlets", lead.id, "Created during enquiry conversion");
    await audit(req, "CONVERT", "website", lead.id, String(project));
    res.json({ project });
  }),
);
router.get(
  "/versions",
  allow("content"),
  run(async (req, res) => {
    const before = req.query.before;
    if (before) check(m.isObjectIdOrHexString(before), "Invalid cursor");
    res.json(
      await Page.find(before ? { _id: { $lt: before } } : {})
        .sort("-_id")
        .limit(20),
    );
  }),
);
router.post(
  "/versions",
  allow("content"),
  run(async (req, res) => {
    const { content, published, baseVersion } = req.body;
    const head = await Page.findOne().sort("-_id").select("_id");
    const parent = head?.id || "initial";
    if ((baseVersion ?? "initial") !== parent)
      return res
        .status(409)
        .json({ message: "Another editor saved a version. Refresh history and compare before saving." });
    if (published && req.user.role !== "super_admin" && !req.user.websitePermissions.includes("publish"))
      return res.sendStatus(403);
    check(
      content &&
        typeof published === "boolean" &&
        Array.isArray(content.sections) &&
        content.sections.length <= 300 &&
        JSON.stringify(content).length < 500000,
      "Invalid page",
    );
    check(
      typeof content.navigation === "string" && typeof content.name === "string",
      "Missing brand or navigation",
    );
    for (const section of content.sections)
      check(
        typeof section?.kind === "string" &&
          typeof section.text === "string" &&
          typeof section.heading === "string",
        "Invalid section text",
      );
    for (const obj of [content, ...content.sections]) {
      if (obj.logoHeight != null && obj.logoHeight !== "")
        check(Number(obj.logoHeight) >= 12 && Number(obj.logoHeight) <= 180, "Use a logo height from 12 to 180 pixels");
      for (const key of ["duration", "speed"])
        if (obj[key] != null && obj[key] !== "")
          check(Number(obj[key]) > 0 && Number(obj[key]) <= 60000, "Use a duration between 1 and 60000 milliseconds");
    }
    const names = new Set();
    for (const product of content.sections.filter((s) => s.kind === "Product")) {
      const key = product.heading.trim().toLowerCase();
      check(key && !names.has(key), "Each product needs a unique name");
      check(typeof product.category === "string" && product.category.trim() && product.category.trim() !== "All",
        "Enter a product category other than All");
      product.category = product.category.trim();
      names.add(key);
    }
    for (const obj of [content, ...content.sections]) {
      check(obj && typeof obj === "object" && !Array.isArray(obj), "Invalid section");
      for (const [key, value] of Object.entries(obj)) {
        if (key === "sections" && obj === content) continue;
        if (
          key.startsWith("navigation") ||
          ["whatsapp", "name", "text", "heading", "kind", "href"].includes(key)
        )
          check(typeof value === "string", "Invalid text");
        check(
          ["string", "boolean", "number"].includes(typeof value) && String(value).length <= 16000,
          "Invalid content",
        );
        if (["image", "logo", "favicon", "video", "document"].includes(key) && value)
          check(
            (/^https:\/\/res\.cloudinary\.com\//.test(value) ||
              (req.app.locals.previewAsset && /^\/preview-assets\//.test(value))) &&
              (await Media.exists({
                url: value,
                archived: { $ne: true },
                kind: ["video", "document"].includes(key) ? key : "image",
              })),
            "Choose library media",
          );
        if (["href", "maps", "social"].includes(key) && value)
          check(
            typeof value === "string" && /^(https:\/\/|\/(?![\/\\])|#)/.test(value),
            "Use HTTPS or local links",
          );
      }
    }
    check(
      !published ||
        content.sections.every((section) => !section.disabled || typeof section.disabled === "boolean"),
      "Invalid visibility",
    );
    let page;
    try {
      page = await Page.create({ parent, content, published, author: req.user.name });
    } catch (e) {
      if (e.code === 11000)
        return res.status(409).json({ message: "Concurrent save. Compare the latest version in History." });
      throw e;
    }
    await audit(req, page.published ? "PUBLISH" : "DRAFT", "website", page.id);
    res.status(201).json(page);
  }),
);
router.get(
  "/media",
  (req, res, next) => req.user.websitePermissions.includes("media") ? next() : allow("content")(req, res, next),
  run(async (req, res) => res.json(await Media.find({ archived: { $ne: true } }).sort("-createdAt"))),
);
router.post(
  "/media",
  allow("media"),
  upload,
  run(async (req, res) => {
    const image = await (req.app.locals.previewAsset || publicAsset)(req.file, req.body.folder);
    const row = await Media.create({
      kind: image.kind,
      name: req.file.originalname,
      folder: String(req.body.folder || "Homepage"),
      alt: String(req.body.alt || ""),
      url: image.secure_url,
      publicId: image.public_id,
    });
    await audit(req, "UPLOAD", "website", row.id);
    res.json(row);
  }),
);
router.put(
  "/media/:id",
  allow("media"),
  run(async (req, res) => {
    const { name, alt, folder, archived } = req.body;
    const media = await Media.findById(req.params.id);
    if (!media || media.archived) return res.sendStatus(404);
    check(archived === undefined || typeof archived === "boolean", "Invalid media status");
    if (archived)
      check(
        !(await Page.exists({
          $or: ["logo", "favicon", "sections.image", "sections.video", "sections.document"].map((k) => ({
            ["content." + k]: media.url,
          })),
        })),
        "Used by a saved version",
      );
    if (archived && !media.archived) {
      if (req.app.locals.removePreviewAsset) await req.app.locals.removePreviewAsset(media.publicId);
      else {
        const result = await require("cloudinary").v2.uploader.destroy(media.publicId, {
          resource_type: media.kind === "video" ? "video" : "image",
          invalidate: true,
        });
        check(["ok", "not found"].includes(result.result), "Storage deletion failed");
      }
    }
    media.set({
      name: name ?? media.name,
      alt: alt ?? media.alt,
      folder: folder ?? media.folder,
      archived: !!archived,
    });
    await media.save();
    await audit(req, archived ? "ARCHIVE" : "EDIT_MEDIA", "website", media.id);
    res.sendStatus(204);
  }),
);
router.get(
  "/history",
  allow("content"),
  run(async (req, res) =>
    res.json(
      await Audit.find({ module: "website" })
        .select("action userName createdAt")
        .sort("-createdAt")
        .limit(100),
    ),
  ),
);
// Website Administrators with content permission may manage website accounts.
// The handler below only ever creates/updates role "website_admin" accounts,
// so an administrator cannot elevate to a ERP super_admin (no privilege escalation).
router.use(allow("content"));
router.get(
  "/admins",
  run(async (req, res) =>
    res.json(
      await User.find({ role: "website_admin" }).select("name email status websitePermissions lastLogin"),
    ),
  ),
);
router.post(
  "/admins",
  run(async (req, res) => {
    const { name, email, status, websitePermissions, password, _id } = req.body;
    if (_id) check(m.isObjectIdOrHexString(_id), "Invalid account");
    const user = _id
      ? await User.findOne({ _id, role: "website_admin" })
      : new User({ role: "website_admin" });
    check(
      user &&
        Array.isArray(websitePermissions) &&
        ["active", "inactive"].includes(status) &&
        /^\S+@\S+\.\S+$/.test(email),
      "Invalid account",
    );
    // Editors can delegate only the permissions they hold, including on password resets.
    if (req.user.role !== "super_admin" &&
        [...user.websitePermissions, ...websitePermissions].some((key) => !req.user.websitePermissions.includes(key)))
      return res.sendStatus(403);
    check(typeof name === "string" && name.trim(), "Enter an administrator name");
    check(!websitePermissions.includes("publish") || websitePermissions.includes("content"),
      "Publishing also requires content access");
    user.set({ name, email, status, websitePermissions });
    if (password || !_id) {
      check(
        typeof password === "string" && password.length >= 12 && Buffer.byteLength(password) <= 72,
        "Use 12–72 password bytes",
      );
      user.password = password;
      if (_id) user.passwordChangedAt = new Date();
    }
    await user.save();
    await audit(req, "PERMISSIONS", "website", user.id, status + " " + websitePermissions.join(","));
    res.sendStatus(204);
  }),
);
module.exports = router;
