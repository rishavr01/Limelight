const router = require("express").Router();
const Outlet = require("../models/Outlet"),
  Work = require("../models/WorkOrder"),
  Project = require("../models/Project");
const { run, audit, photo, upload, privateUrl } = require("../utils/agency");
const { check } = require("../utils/relationships");
const mongoose = require("mongoose");
const Quote = mongoose.model(
  "Quotation",
  new mongoose.Schema(
    {
      outlet: mongoose.Schema.Types.ObjectId,
      client: String,
      name: String,
      project: String,
      lines: [mongoose.Schema.Types.Mixed],
      area: String,
      total: String,
      createdBy: mongoose.Schema.Types.ObjectId,
    },
    { timestamps: true },
  ),
);
const managers = require("../middleware/authorize")("office_admin", "super_admin");
router.use(
  require("../middleware/authMiddleware").protect,
  require("../middleware/authorize")("office_admin", "super_admin", "employee"),
);
const scope = (req) =>
  req.user.role === "employee" ? { assignedEmployee: req.user._id, status: "active" } : {};
const target = (req) => ({ ...scope(req), _id: req.params.id });
router.get(
  "/",
  run(async (req, res) => {
    const { area } = await import("../utils/area.mjs");
    const { site, project } = req.query;
    const criteria = scope(req);
    if (site) {
      check(mongoose.isObjectIdOrHexString(site), "Invalid outlet");
      criteria._id = site;
    }
    if (project) {
      check(mongoose.isObjectIdOrHexString(project), "Invalid project");
      criteria.project = project;
    }
    const sites = await Outlet.find(criteria)
      .select("-amount -billingStatus" + (site || req.query.summary !== "1" ? "" : " -history -photos"))
      .populate("client", "companyName")
      .populate("project location assignedEmployee", "name")
      .lean();
    if (site && !sites.length) return res.sendStatus(404);
    const orders =
      !site && req.query.summary === "1"
        ? []
        : await Work.find({
            ...(req.user.role === "employee"
              ? { assignedEmployees: req.user._id }
              : req.user.role === "office_admin"
                ? { createdBy: req.user._id }
                : {}),
            $or: [
              { outlet: { $in: sites.map((s) => s._id) } },
              { _id: { $in: sites.map((s) => s.workOrder).filter(Boolean) } },
            ],
          })
            .select("workOrderNo projectName status outlet")
            .lean();
    for (const s of sites) {
      s.total = area(s.measurements || []);
      if (s.photos) s.photos = await Promise.all(s.photos.map(id => privateUrl(id, "image", "recce")));
      s.orders = orders.filter((o) => o.outlet?.equals(s._id) || o._id.equals(s.workOrder));
    }
    if (req.user.role === "employee") for (const s of sites) delete s.workOrder;
    const projects = await Project.find(
      req.user.role === "employee" || site
        ? { _id: { $in: sites.map((s) => s.project?._id).filter(Boolean) } }
        : project
          ? { _id: project }
          : {},
    )
      .populate("client", "companyName")
      .lean();
    const groups = new Map();
    for (const s of sites) {
      const key = String(s.project?._id);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(...(s.measurements || []));
    }
    for (const p of projects) p.total = area(groups.get(String(p._id)) || []);
    res.json({ sites, projects });
  }),
);
router.put(
  "/:id",
  run(async (req, res) => {
    const { area } = await import("../utils/area.mjs");
    const site = await Outlet.findOne(target(req));
    if (!site) return res.sendStatus(404);
    const { rows, status, revision } = req.body;
    check(
      Array.isArray(rows) &&
        rows.length <= 500 &&
        ["draft", "submitted", "approved"].includes(status) &&
        (rows.length || status === "draft"),
      "Invalid submission",
    );
    if (req.user.role === "employee" && (status === "approved" || site.recceStatus !== "draft"))
      return res.sendStatus(403);
    const history = [];
    const seen = new Set();
    const measurements = rows.map((row) => {
      let total;
      try {
        total = area([row]);
      } catch (e) {
        check(false, e.message);
      }
      check(row && typeof row === "object" && !Array.isArray(row), "Invalid row");
      const previous = row._id && site.measurements.id(row._id);
      if (row._id) {
        check(previous && !seen.has(String(previous._id)), "Invalid measurement");
        seen.add(String(previous._id));
      }
      const line = { total, quantity: Number(row.quantity || 1) };
      for (const k of [
        "width",
        "height",
        "widthInches",
        "heightInches",
        "name",
        "date",
        "branding",
        "remarks",
      ]) {
        line[k] = String(row[k] ?? "").trim();
        check(line[k].length <= 1000, "Measurement field too long");
      }
      const changed = !previous || Object.keys(line).some((k) => previous[k] !== line[k]);
      if (changed)
        history.push(
          (previous ? "Edited " : "Added ") + (line.name || "measurement") + " · " + total + " sq ft",
        );
      return { ...line, _id: previous?._id, employee: changed ? req.user.name : previous.employee };
    });
    for (const old of site.measurements)
      if (!seen.has(String(old._id)))
        history.push("Deleted " + (old.name || "measurement") + " · " + old.total + " sq ft");
    history.push("Recce " + status);
    check(Number.isSafeInteger(revision) && revision >= 0, "Invalid revision");
    const result = await Outlet.updateOne(
      { ...target(req), revision: revision || { $in: [null, 0] } },
      {
        $set: { measurements, recceStatus: status },
        $inc: { revision: 1 },
        $push: {
          history: { $each: history.map((action) => ({ action, by: req.user.name, at: new Date() })) },
        },
      },
      { runValidators: true },
    );
    if (!result.modifiedCount)
      return res.status(409).json({ message: "Site changed. Reload and review before saving." });
    await audit(req, "RECCE", "outlets", site.id, history.join(" / "));
    res.json({ total: area(measurements) });
  }),
);
router.post(
  "/:id/photos",
  upload,
  run(async (req, res) => {
    if (!(await Outlet.exists(target(req)))) return res.sendStatus(404);
    const image = await photo(req.file, "recce", true);
    await Outlet.updateOne(target(req), {
      $push: {
        photos: image.public_id,
        history: { action: "Site photo", by: req.user.name, at: new Date() },
      },
    });
    res.sendStatus(201);
  }),
);
router.get(
  "/:id/quotes",
  managers,
  run(async (req, res) => res.json(await Quote.find({ outlet: req.params.id }).sort("-createdAt"))),
);
router.post(
  "/:id/quotes",
  managers,
  run(async (req, res) => {
    const { area } = await import("../utils/area.mjs");
    const s = await Outlet.findById(req.params.id)
      .populate("client", "companyName")
      .populate("project", "name");
    check(s?.measurements.length && s.revision === req.body.revision, "Reload the measured outlet");
    let cents = 0n;
    const lines = s.measurements.map((row) => {
      const rate = req.body.rates?.[row.id] || "0";
      check(/^\d{1,9}(\.\d{1,2})?$/.test(rate), "Invalid rate");
      const [whole, part = ""] = String(rate).split(".");
      const amount =
        (BigInt(area([row]).replace(".", "")) * BigInt(whole + part.padEnd(2, "0")) + 50n) / 100n;
      cents += amount;
      return { ...row.toObject(), rate, amount: money(amount) };
    });
    function money(n) {
      return String(n / 100n) + "." + String(n % 100n).padStart(2, "0");
    }
    res.json(
      await Quote.create({
        outlet: s.id,
        client: s.client.companyName,
        project: s.project?.name,
        name: s.name,
        lines,
        total: money(cents),
        area: area(s.measurements),
        createdBy: req.user.id,
      }),
    );
  }),
);
module.exports = router;
