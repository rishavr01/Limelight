const express = require("express");
const multer = require("multer");
const cloudinary = require("cloudinary").v2;
const WorkImage = require("../models/WorkImage");
const WorkOrder = require("../models/WorkOrder");
const AuditLog = require("../models/AuditLog");
const User = require("../models/User");
const notifyUsers = require("../utils/notifyUsers");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 10 },
  fileFilter: (req, file, callback) => {
    if (!/^image\/(jpeg|png|webp)$/.test(file.mimetype)) {
      const error = new Error("Only JPG, PNG, or WebP images are allowed");
      error.status = 400;
      return callback(error);
    }
    callback(null, true);
  }
});

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

const storage = require("../utils/storage");
const removeFile = id => storage.isS3(id) ? storage.remove(id,"work-orders") : cloudinary.uploader.destroy(id);
const present = images => Promise.all(images.map(async image =>
  storage.isS3(image.publicId)
    ? {...image.toObject(), url:await storage.sign(image.publicId,"work-orders")}
    : image
));

const uploadBuffer = (buffer) => new Promise((resolve, reject) => {
  const stream = cloudinary.uploader.upload_stream({ folder: "limelight/work-orders", resource_type: "image" }, (error, result) => error ? reject(error) : resolve(result));
  stream.end(buffer);
});

router.use(protect);

router.get("/:workOrderId", async (req, res, next) => {
  try {
    const workOrder = await WorkOrder.findById(req.params.workOrderId).select("assignedEmployees createdBy");
    if (!workOrder) return res.status(404).json({ success: false, message: "Work order not found" });
    const isAssigned = workOrder.assignedEmployees.some((employee) => String(employee) === String(req.user._id));
    if (!["super_admin", "office_admin"].includes(req.user.role) && !isAssigned) return res.status(403).json({ success: false, message: "You do not have permission to view these images" });
    const images = await WorkImage.find({ workOrder: workOrder._id }).populate("uploadedBy", "name role").sort({ createdAt: -1 });
    res.json({ success: true, data: await present(images) });
  } catch (error) { next(error); }
});

router.post("/:workOrderId", upload.array("images", 10), async (req, res, next) => {
  const uploaded = [];
  let savedImageIds = [];
  try {
    if (!storage.enabled() && (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET)) return res.status(503).json({ success: false, message: "Image storage is not configured" });
    const { category, outlet } = req.body;
    if (!["before", "during", "after", "final_installation", "verification"].includes(category)) return res.status(400).json({ success: false, message: "Choose a valid image category" });
    if (!req.files?.length) return res.status(400).json({ success: false, message: "Select at least one image" });
    const workOrder = await WorkOrder.findById(req.params.workOrderId);
    if (!workOrder) return res.status(404).json({ success: false, message: "Work order not found" });
    const isAssigned = workOrder.assignedEmployees.some((employee) => String(employee) === String(req.user._id));
    if(outlet&&!workOrder.outlet?.equals(outlet)&&!await require('../models/Outlet').exists({_id:outlet,workOrder:workOrder.id}))return res.sendStatus(400)
    if (!["super_admin", "office_admin"].includes(req.user.role) && !isAssigned) return res.status(403).json({ success: false, message: "You do not have permission to upload to this work order" });

    for (const file of req.files) {
      const ext = storage.imageExtension(file);
      const cloudFile = storage.enabled() ? await storage.put(file,"work-orders",ext) : await uploadBuffer(file.buffer);
      uploaded.push(cloudFile);
    }
    const records = await WorkImage.insertMany(uploaded.map((file, index) => ({
      workOrder: workOrder._id,
      outlet: outlet || workOrder.outlet,
      category,
      url: file.secure_url,
      publicId: file.public_id,
      originalName: req.files[index].originalname,
      bytes: file.bytes,
      uploadedBy: req.user._id
    })));
    savedImageIds = records.map((record) => record._id);
    const response = await present(records);
    workOrder.activity.push({ actor: req.user._id, action: "images_uploaded", note: `${records.length} ${category} image(s) uploaded` });
    await workOrder.save();
    await AuditLog.create({ user: req.user._id, userName: req.user.name, action: "UPLOAD", module: "work-images", recordId: String(workOrder._id), details: `${records.length} work image(s) uploaded`, ipAddress: req.ip });
    const reviewers = await User.find({ role: { $in: ["super_admin", "office_admin"] }, status: "active" }).select("_id").lean();
    await notifyUsers([...workOrder.assignedEmployees, ...reviewers.map((reviewer) => reviewer._id)], { title: "Work photos uploaded", message: `${records.length} ${category.replaceAll("_", " ")} photo(s) uploaded for ${workOrder.projectName}`, type: "work", link: "/work-orders", io: req.app.get("io") });
    res.status(201).json({ success: true, data: response });
  } catch (error) {
    if (savedImageIds.length) await WorkImage.deleteMany({ _id: { $in: savedImageIds } }).catch(() => null);
    await Promise.all(uploaded.map((file) => removeFile(file.public_id).catch(() => null)));
    next(error);
  }
});

router.delete("/:workOrderId/:imageId", async (req, res, next) => {
  try {
    const image = await WorkImage.findOne({ _id: req.params.imageId, workOrder: req.params.workOrderId });
    if (!image) return res.status(404).json({ success: false, message: "Image not found" });
    if(["employee","godown_admin"].includes(req.user.role)&&!await WorkOrder.exists({_id:image.workOrder,assignedEmployees:req.user.id}))return res.sendStatus(403)
    const isOwner = String(image.uploadedBy) === String(req.user._id);
    if (!isOwner && req.user.role !== "super_admin" && req.user.role !== "office_admin") return res.status(403).json({ success: false, message: "You do not have permission to delete this image" });
    await removeFile(image.publicId);
    await image.deleteOne();
    await AuditLog.create({ user: req.user._id, userName: req.user.name, action: "DELETE", module: "work-images", recordId: String(image._id), details: "Deleted work image", ipAddress: req.ip });
    res.json({ success: true, message: "Image deleted" });
  } catch (error) { next(error); }
});

module.exports = router;
