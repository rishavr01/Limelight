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
  withdrawn: Boolean,
  content: m.Schema.Types.Mixed,
  author: String,
});
const Release = model("PortfolioRelease",{project:{type:ref,unique:true},approvedBy:ref,heading:String,text:String});
const Media = model("SiteMedia", {
  kind: String,
  name: String,
  alt: String,
  caption:String,
  folder: String,
  url: String,
  publicId: String,
  archived: Boolean,
});
const fields =
  "customer company mobile email service state city location outlet material width height quantity description expected budget".split(
    " ",
  );
const {pages:seoPages,visibleSite}=require("../utils/publicSite");
const design = require("../utils/design.json");
const storage = require("../utils/storage");
const introMedia = ["introLogo","introPhoto","introBillboardImage","introBackgroundImage","introVideo","introMobileImage","introModel","introVideoPoster"];
const additionalMedia = [...Array.from({length:8},(_,i)=>"sample"+i),"model","mobileImage","beforeImage","extraImage","extraImage2","extraVideo"];
const seoFields = ["Title", "Description", "OgTitle", "OgDescription", "Canonical", "Image", "NoIndex", "Published"];
const Lead = model("WebsiteEnquiry", {
  submissionId: { type: String, unique: true, sparse: true, select: false },
  ...Object.fromEntries(fields.map((f) => [f, String])),
  area: String,
  image: String,
  attachmentKind:String,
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
  (permission === "enquiries" && isERP(req)) ||
  (req.user.role === "website_admin" && (req.user.websitePermissions || []).includes(permission))
    ? next()
    : res.sendStatus(403);
router.get(
  "/",
  run(async (req, res) => {
    const page = await Page.findOne({ published: true }).sort("-createdAt -_id");
    res.set("Cache-Control","no-store").json(visibleSite(page));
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
    check(!input.budget || /^\d{1,12}(\.\d{1,2})?$/.test(input.budget), "Enter a valid budget in rupees");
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
    if (req.file){
      input.attachmentKind=req.file.mimetype==="application/pdf"?"pdf":"image";
      if(input.attachmentKind==="pdf")check(req.file.buffer.subarray(0,5).toString()==="%PDF-","Select a PDF");
      const asset=req.app.locals.privateAttachment ? await req.app.locals.privateAttachment(req.file) :
        input.attachmentKind==="pdf" ? await require("../utils/agency").privatePdf(req.file) : await photo(req.file,"enquiries",true);
      input.image=asset.public_id;
    }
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
router.post("/releases/:id",run(async(req,res)=>{
  if (!isERP(req))return res.sendStatus(403);
  const {heading,text,approved}=req.body;
  check(approved===true && typeof heading==="string" && heading.trim() && heading.length<=160 &&
    typeof text==="string" && text.trim() && text.length<=2000,"Approve a title and description");
  check(m.isObjectIdOrHexString(req.params.id) && await Project.exists({_id:req.params.id}),"Unknown project");
  const release=await Release.findOneAndUpdate({project:req.params.id},
    {$set:{heading:heading.trim(),text:text.trim(),approvedBy:req.user._id}},{upsert:true,returnDocument: "after"});
  await audit(req,"APPROVE","portfolio",release.id);
  res.sendStatus(201);
}));
router.get("/releases",allow("content"),run(async(req,res)=>{
  res.json(await Release.find().sort("-updatedAt").select("heading text -_id").lean());
}));
router.get(
  "/enquiries",
  allow("enquiries"),
  run(async (req, res) => {
    const rows = await Lead.find()
      .sort("-createdAt")
      .select(isERP(req) ? "" : "-estimates -notes -assigned -project -order -client -followUp -recceDate")
      .lean();
    res.json(await Promise.all(rows.map(async r => ({ ...r, image: r.image && await privateUrl(r.image,r.attachmentKind,"enquiries") }))));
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
    await audit(req, "CONVERT", "website", lead.id, String(project));
    res.json({ project });
  }),
);
router.get("/overview", allow("content"), run(async (req,res) => {
  const live = await Page.findOne({published:true}).sort("-createdAt -_id").lean();
  const enquiries = req.user.role==="super_admin" || req.user.websitePermissions.includes("enquiries")
    ? await Lead.find().sort("-createdAt").limit(4).select("service status createdAt").lean() : undefined;
  const media = await Media.aggregate([
    {$match:{archived:{$ne:true}}},{$group:{_id:"$kind",count:{$sum:1}}}
  ]);
  res.json({live,enquiries,media});
}));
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
    const { content, published, baseVersion, withdrawn=false } = req.body;
    check(typeof withdrawn==="boolean" && (!withdrawn || published===true),"Invalid publication state");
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
    if (content.seoSiteUrl)
      check(/^https:\/\/[a-z0-9.-]+(?::\d+)?\/?$/i.test(content.seoSiteUrl), "SEO site URL must be an HTTPS origin");
    check(["pearl-titanium","warm-champagne","navy-copper","maroon-cream","obsidian-lime","custom",undefined].includes(content.theme), "Invalid theme preset");
    check(["none","lift","lift-shine","press",undefined].includes(content.buttonAnimation), "Invalid button animation");
    check(["press","none",undefined].includes(content.buttonMobileMotion), "Invalid mobile button motion");
    for(const [key,min,max] of [["buttonAnimationDuration",100,700],["buttonAnimationIntensity",0,1.5],["buttonElevation",0,12],["buttonShadow",0,40]])if(content[key]!=null)check(Number.isFinite(Number(content[key]))&&Number(content[key])>=min&&Number(content[key])<=max,"Invalid button animation setting");
    for(const key of ["buttonShine","buttonRipple","buttonMagnetic","buttonArrow"])if(content[key]!=null)check(typeof content[key]==="boolean","Invalid button setting");
    for(const key of ["background","color","deep","ink","gold"])if(content[key])check(/^#[a-fA-F0-9]{6}$/.test(content[key]),"Choose a six-digit theme colour");
    for(const key of ["deep","ink","gold"])if(content[key])check(/^#[a-fA-F0-9]{6}$/.test(content[key]),"Choose a six-digit colour");
    if (content.phone) check(/^\+?[\d ()-]{7,22}$/.test(content.phone), "Enter a valid public phone number");
    check(["none", "rise", "fade", "slide", "scale", "reveal", "parallax", "staggered", "light-3d"].includes(content.effect || "rise"), "Invalid site animation preset");
    check(["split", "compact"].includes(content.headerLayout || "split"), "Invalid header layout");
    check(["left", "center", "right"].includes(content.headerLogoPosition || "left"), "Invalid logo position");
    if (content.animationsEnabled != null) check(typeof content.animationsEnabled === "boolean", "Invalid animation setting");
    check(["none", "fade", "rise"].includes(content.pageTransition || "fade"), "Invalid page transition");
    check(["none", "fade", "float", "rotate", "pulse"].includes(content.logoAnimation || "none"), "Invalid logo animation");
    check(["global", "none", "fade", "float", "pulse"].includes(content.mobileLogoAnimation || "global"), "Invalid mobile logo animation");
    for (const key of ["logoAlign", "mobileLogoAlign", "heroLogoAlign", "footerLogoAlign"])
      check(["left", "center", "right"].includes(content[key] || "left"), "Invalid logo alignment");
    for (const section of content.sections)
      check(
        typeof section?.kind === "string" &&
          typeof section.text === "string" &&
          typeof section.heading === "string",
        "Invalid section text",
      );
    for(const section of content.sections.filter(row=>row.kind==="Hero")){
      if(section.environmentDuration!=null)check(Number.isFinite(Number(section.environmentDuration))&&Number(section.environmentDuration)>=40&&Number(section.environmentDuration)<=600,"Invalid environment duration");
      if(section.environmentSpeed!=null)check(Number.isFinite(Number(section.environmentSpeed))&&Number(section.environmentSpeed)>=.25&&Number(section.environmentSpeed)<=3,"Invalid environment speed");
      if(section.creativeDuration!=null)check(Number.isFinite(Number(section.creativeDuration))&&Number(section.creativeDuration)>=8000&&Number(section.creativeDuration)<=120000,"Invalid creative duration");
    }
    for(const section of content.sections){
      for(const key of ["imageOpacity","imageBrightness"])if(section[key]!=null)check(Number.isFinite(Number(section[key]))&&Number(section[key])>=0&&Number(section[key])<=150,"Invalid image adjustment");
      if(section.imageZoom!=null)check(Number.isFinite(Number(section.imageZoom))&&Number(section.imageZoom)>=100&&Number(section.imageZoom)<=180,"Invalid image crop zoom");
      for(const key of ["imageWidth","imageHeight"])if(section[key])check(/^\d{1,4}$/.test(String(section[key]))&&Number(section[key])<=3000,"Invalid image dimension");
      if(section.imageFit!=null)check(["cover","contain","fill"].includes(section.imageFit),"Invalid image fit");
      if(section.imagePosition!=null)check(["center","top","bottom","left","right"].includes(section.imagePosition),"Invalid image position");
    }
    const slugs = new Set();
    for (const section of content.sections.filter((row) => ["Product", "Portfolio"].includes(row.kind))) {
      if (!section.slug) continue;
      check(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(section.slug) && section.slug.length <= 100, "Use a lowercase URL slug with letters, numbers and hyphens");
      const key = section.kind + ":" + section.slug;
      check(!slugs.has(key), "Each service or project needs a unique URL slug");
      slugs.add(key);
    }
    for (const obj of [content, ...content.sections]) {
      for (const key of ["boardText","materials","applications","process","features","overview","questions","challenge","solution","recce","fabrication","installation","completedWork","cities","capabilities","regionMap","artworkLabel","formatName","credit","stageRows","historyText","expertise"])
        if (obj[key]!=null) check(typeof obj[key]==="string" && obj[key].length<=16000,"Invalid "+key);
      for (const key of ["screenVideo","hideFloating","useBudget","staticHeader"])
        if(obj[key]!=null) check(typeof obj[key]==="boolean","Invalid "+key);
      for (const [key,min,max] of [["rotation",-65,65],["scale",0.4,1.6],["position",-50,50]])
        if(obj[key]!=null && obj[key]!=="") check(["string","number"].includes(typeof obj[key]) && Number(obj[key])>=min && Number(obj[key])<=max,"Set "+key+" between "+min+" and "+max);
      if(obj.screenVideo && obj.backdrop) check(false,"Use video on the board or as the backdrop, not both");
      for (const [key, rule] of Object.entries(design))
        if (obj[key] != null) check(rule.values.includes(obj[key]), "Invalid "+rule.label);
      for (const key of ["desktopStill","mobileStill","backdrop","hideShowcase","guided","featured","marquee"])
        if (obj[key]!=null) check(typeof obj[key]==="boolean", "Invalid "+key);
      for (const [key,min,max] of [["heroHeight",40,120],["overlay",0,85]])
        if (obj[key]!=null && obj[key]!=="") check(/^\d+$/.test(String(obj[key])) && +obj[key]>=min && +obj[key]<=max, "Invalid "+key);
      if (obj.contactEmail) check(/^[^\s@?]+@[^\s@?]+\.[^\s@?]+$/.test(obj.contactEmail),"Invalid contact email");
      for (const key of ["step1","step2","step3","step4","step5","footerLinks","metaTitle","metaDescription"])
        if (obj[key]!=null) check(typeof obj[key]==="string" && obj[key].length<=(key==="footerLinks"?4000:300),"Invalid "+key);
      for (const line of (obj.footerLinks || "").split("\n").filter(Boolean))
        check(/^.+ (https:\/\/|\/(?![\/\\])|#)/.test(line.trim()), "Use one label and safe link per footer line");
      for (const key of ["logoHeight", "mobileLogoHeight", "heroLogoHeight", "footerLogoHeight"])
        if (obj[key] != null && obj[key] !== "") check(Number(obj[key]) >= 12 && Number(obj[key]) <= 180, "Use a logo height from 12 to 180 pixels");
      for (const key of ["logoWidth", "mobileLogoWidth", "heroLogoWidth", "footerLogoWidth"])
        if (obj[key] != null && obj[key] !== "") check(Number(obj[key]) >= 24 && Number(obj[key]) <= 600, "Use a logo width from 24 to 600 pixels");
      for (const key of ["logoGap", "mobileLogoGap", "heroLogoGap", "footerLogoGap"])
        if (obj[key] != null && obj[key] !== "") check(Number(obj[key]) >= 0 && Number(obj[key]) <= 100, "Use logo spacing from 0 to 100 pixels");
      for (const key of ["duration", "speed", "animationDuration", "logoAnimationDuration", "pageTransitionDuration"])
        if (obj[key] != null && obj[key] !== "")
          check(Number(obj[key]) > 0 && Number(obj[key]) <= 60000, "Use a duration between 1 and 60000 milliseconds");
      for (const key of ["animationDelay", "logoAnimationDelay"])
        if (obj[key] != null && obj[key] !== "") check(Number(obj[key]) >= 0 && Number(obj[key]) <= 60000, "Use an animation delay between 0 and 60000 milliseconds");
      for (const key of ["animationIntensity", "logoAnimationIntensity"])
        if (obj[key] != null && obj[key] !== "") check(Number(obj[key]) >= 0 && Number(obj[key]) <= 1.5, "Use animation intensity from 0 to 1.5");
    }
    for (const section of content.sections) {
      if (section.animation) check(["global", "none", "fade", "slide", "scale", "reveal", "parallax", "staggered", "light-3d"].includes(section.animation), "Invalid section animation preset");
      if (section.mobileAnimation) check(["global", "none", "fade", "slide", "scale"].includes(section.mobileAnimation), "Invalid mobile animation preset");
      if (section.hoverEffect) check(["none", "lift", "glow"].includes(section.hoverEffect), "Invalid hover effect");
      for (const key of ["textAnimation", "imageAnimation"])
        if (section[key]) check(["none", "fade", "rise", "reveal", "scale"].includes(section[key]), "Invalid content animation");
      for (const key of ["mobileTextAnimation", "mobileImageAnimation"])
        if (section[key]) check(["none", "fade", "rise", "scale"].includes(section[key]), "Invalid mobile content animation");
      for (const key of ["hideDesktop", "hideMobile"]) if (section[key] != null) check(typeof section[key] === "boolean", "Invalid responsive visibility setting");
    }
    for (const page of Object.keys(seoPages)) {
      for (const field of seoFields) {
        const key = `${field === "Published" ? "page" : "seo"}${page[0].toUpperCase()}${page.slice(1)}${field}`;
        const value = content[key];
        if (["NoIndex", "Published"].includes(field)) check(value == null || typeof value === "boolean", "Invalid page publishing or indexing setting");
        else if (value != null) check(typeof value === "string" && value.length <= (field.includes("Description") ? 300 : 500), "Invalid page SEO value");
        if (field === "Canonical" && value) check(/^https:\/\//i.test(value), "Canonical URL must use HTTPS");
        if (field === "Image" && value) check(await Media.exists({ url: value, archived: { $ne: true }, kind: "image" }), "Choose a social image from the media library");
      }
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
          ["whatsapp", "name", "text", "heading", "kind","place","benefits","objective","execution","completed","results","approvedClient","address","coordinates","format","dimensions","illumination","contactEmail","hours","footerLinks","metaTitle","metaDescription","href", "secondaryButton", "secondaryHref"].includes(key)
        )
          check(typeof value === "string", "Invalid text");
        check(
          ["string", "boolean", "number"].includes(typeof value) && String(value).length <= 16000,
          "Invalid content",
        );
        if ([...introMedia, ...additionalMedia, "image", "logo", "loginLogo", "mobileLogo", "heroLogo", "footerLogo", "favicon", "video", "document"].includes(key) && value)
          check(
            (storage.websiteUrl(value) || /^https:\/\/res\.cloudinary\.com\//.test(value) ||
              (req.app.locals.previewAsset && /^\/preview-assets\//.test(value))) &&
              (await Media.exists({
                url: value,
                archived: { $ne: true },
                kind: ["model","introModel"].includes(key)?"model":["extraVideo","introVideo"].includes(key) ? "video" : ["video", "document"].includes(key) ? key : "image",
              })),
            "Choose library media",
          );
        if (/^seo[A-Z].*Image$/.test(key) && value)
          check(await Media.exists({ url: value, archived: { $ne: true }, kind: "image" }), "Choose library media");
        if (["regionMap","privacy","terms","href", "secondaryHref", "maps", "social"].includes(key) && value)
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
      page = await Page.create({ parent, content, published, withdrawn, author: req.user.name });
    } catch (e) {
      if (e.code === 11000)
        return res.status(409).json({ message: "Concurrent save. Compare the latest version in History." });
      throw e;
    }
    await audit(req, page.withdrawn?"UNPUBLISH":page.published ? "PUBLISH" : "DRAFT", "website", page.id);
    res.status(201).json(page);
  }),
);
router.get(
  "/media",
  (req, res, next) => {
    if (req.portal !== "website" || req.user.role !== "website_admin") {
      return res.sendStatus(403);
    }

    const permissions = req.user.websitePermissions || [];

    if (permissions.includes("media") || permissions.includes("content")) {
      return next();
    }

    return res.sendStatus(403);
  },
  run(async (req, res) => res.json(await Media.find({ archived: { $ne: true } }).sort("-createdAt"))),
);
router.post(
  "/media",
  allow("media"),
  upload,
  run(async (req, res) => {
    if(req.body.folder==="Models"){
      try{(await import("../utils/geometry.mjs")).readModel(req.file.buffer)}
      catch{check(false,"Use a static GLB with a single untextured mesh and up to 60,000 triangles")}
    }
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
    const { name, alt, folder, archived, caption } = req.body;
    const media = await Media.findById(req.params.id);
    if (!media || media.archived) return res.sendStatus(404);
    check(archived === undefined || typeof archived === "boolean", "Invalid media status");
    if (archived)
      check(
        !(await Page.exists({
          $or: [...introMedia, ...additionalMedia.map(key=>"sections."+key), "logo", "loginLogo", "mobileLogo", "heroLogo", "footerLogo", "favicon", "sections.image", "sections.video", "sections.document", ...Object.keys(seoPages).map((page) => `seo${page[0].toUpperCase()}${page.slice(1)}Image`)].map((k) => ({
            ["content." + k]: media.url,
          })),
        })),
        "Used by a saved version",
      );
    if (archived && !media.archived) {
      if (req.app.locals.removePreviewAsset) await req.app.locals.removePreviewAsset(media.publicId);
      else if (storage.isS3(media.publicId)) await storage.remove(media.publicId,"website");
      else {
        const result = await require("cloudinary").v2.uploader.destroy(media.publicId, {
          resource_type:media.kind==="model"?"raw":media.kind === "video" ? "video" : "image",
          invalidate: true,
        });
        check(["ok", "not found"].includes(result.result), "Storage deletion failed");
      }
    }
    if(caption!==undefined)check(typeof caption==="string" && caption.length<=500,"Maximum caption length is 500");
    media.set({
      caption:caption??media.caption,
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
