const router = require("express").Router(),
  m = require("mongoose");
const { run, audit, upload, privateUrl } = require("../utils/agency");
const { check } = require("../utils/relationships");
const User = require("../models/User"),
  Audit = require("../models/AuditLog"),
  Client = require("../models/Client"),
  Project = require("../models/Project"),
  Work = require("../models/WorkOrder"),
  Outlet = require("../models/Outlet");
const model = (name, fields) => m.model(name, new m.Schema(fields, { timestamps: true }));
const ref = m.Schema.Types.ObjectId;

// ERP enquiries. These records are the ERP's enquiry pipeline (Recce, quotations,
// conversion to projects/work orders/outlets). The public website submission
// endpoint and the website CMS publishing/media/admin endpoints were removed.
const Lead = model("WebsiteEnquiry", {
  submissionId: { type: String, unique: true, sparse: true, select: false },
  customer: String,
  company: String,
  mobile: String,
  email: String,
  service: String,
  state: String,
  city: String,
  location: String,
  outlet: String,
  material: String,
  width: String,
  height: String,
  quantity: String,
  description: String,
  expected: String,
  budget: String,
  area: String,
  image: String,
  attachmentKind: String,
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

const isERP = (req) => req.portal === "erp" && ["super_admin", "office_admin"].includes(req.user.role);
const allow = (permission) => (req, res, next) =>
  isERP(req) ? next() : res.sendStatus(403);

router.use(require("../middleware/authMiddleware").protect);

// ERP enquiry list (includes estimates/notes/assignment; ERP-only visibility).
router.get(
  "/enquiries",
  allow("enquiries"),
  run(async (req, res) => {
    const rows = await Lead.find()
      .sort("-createdAt")
      .lean();
    res.json(await Promise.all(rows.map(async r => ({ ...r, image: r.image && await privateUrl(r.image, r.attachmentKind, "enquiries") }))));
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
    const updated = await Lead.findOneAndUpdate(
      { _id: req.params.id, project: null, status: { $ne: "Converted" } },
      changes,
    );
    check(updated, "Status locked");
    await audit(req, "STATUS", "erp", updated.id, status);
    res.sendStatus(204);
  }),
);

router.post(
  "/enquiries/:id/estimate",
  allow("enquiries"),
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
    await audit(req, "QUOTE", "erp", lead.id);
    res.sendStatus(201);
  }),
);

router.post(
  "/enquiries/:id/convert",
  allow("enquiries"),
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
        { returnDocument: "after" },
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
    await audit(req, "CONVERT", "erp", lead.id, String(project));
    res.json({ project });
  }),
);

// ERP media library (used by enquiry attachments / ERP media operations).
const Media = model("SiteMedia", {
  kind: String,
  name: String,
  alt: String,
  caption: String,
  folder: String,
  url: String,
  publicId: String,
  archived: Boolean,
});

const storage = require("../utils/storage");

router.get(
  "/media",
  allow("media"),
  run(async (req, res) =>
    res.json(
      await Promise.all(
        (await Media.find({ archived: { $ne: true } }).sort("-createdAt")).map(async (row) => ({
          ...row.toObject(),
          url: row.url && privateUrl(row.publicId, row.kind, "erp"),
        })),
      ),
    ),
  ),
);

router.post(
  "/media",
  allow("media"),
  upload,
  run(async (req, res) => {
    if (req.body.folder === "Models") {
      try {
        (await import("../utils/geometry.mjs")).readModel(req.file.buffer);
      } catch {
        check(false, "Use a static GLB with a single untextured mesh and up to 60,000 triangles");
      }
    }
    const image = await (req.app.locals.previewAsset || require("../utils/agency").publicAsset)(req.file, req.body.folder);
    const row = await Media.create({
      kind: image.kind,
      name: req.file.originalname,
      folder: String(req.body.folder || "Homepage"),
      alt: String(req.body.alt || ""),
      url: image.secure_url,
      publicId: image.public_id,
    });
    await audit(req, "UPLOAD", "erp", row.id);
    res.json(row);
  }),
);

router.put(
  "/media/:id",
  allow("media"),
  run(async (req, res) => {
    const { name, alt, folder, archived, caption } = req.body;
    const media = await Media.findById(req.params.id);
    if (!media || media.archived) return res.sendStatus(404);
    check(archived === undefined || typeof archived === "boolean", "Invalid media status");
    if (archived && !media.archived) {
      if (req.app.locals.removePreviewAsset) await req.app.locals.removePreviewAsset(media.publicId);
      else if (storage.isS3(media.publicId)) await storage.remove(media.publicId, "website");
      else {
        const result = await require("cloudinary").v2.uploader.destroy(media.publicId, {
          resource_type: media.kind === "model" ? "raw" : media.kind === "video" ? "video" : "image",
          invalidate: true,
        });
        check(["ok", "not found"].includes(result.result), "Storage deletion failed");
      }
    }
    if (caption !== undefined) check(typeof caption === "string" && caption.length <= 500, "Maximum caption length is 500");
    media.set({
      caption: caption ?? media.caption,
      name: name ?? media.name,
      alt: alt ?? media.alt,
      folder: folder ?? media.folder,
      archived: !!archived,
    });
    await media.save();
    await audit(req, archived ? "ARCHIVE" : "EDIT_MEDIA", "erp", media.id);
    res.sendStatus(204);
  }),
);

module.exports = router;