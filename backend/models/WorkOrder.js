const mongoose = require("mongoose");
const { randomBytes } = require("crypto");

const workOrderSchema = new mongoose.Schema({
  workOrderNo: { type: String, unique: true, trim: true, default: () => `WO-${new Date().getFullYear()}-${randomBytes(4).toString("hex").toUpperCase()}` },
project:{type:mongoose.Schema.Types.ObjectId,ref:"Project"},location:{type:mongoose.Schema.Types.ObjectId,ref:"Location"},outlet:{type:mongoose.Schema.Types.ObjectId,ref:"Outlet"},
  projectName: { type: String, required: true, trim: true, maxlength: 180 },
  client: { type: mongoose.Schema.Types.ObjectId, ref: "Client", required: true, index: true },
  category: { type: String, required: true, trim: true },
  description: { type: String, trim: true, maxlength: 5000 },
  state: { type: String, trim: true },
  city: { type: String, trim: true },
  outlets: [{ name: String, address: String, contactPerson: String, phone: String }],
  assignedEmployees: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  materials: [{ inventoryItem: { type: mongoose.Schema.Types.ObjectId, ref: "InventoryItem" }, quantity: { type: Number, min: 0 } }],
  budget: { type: Number, min: 0, default: 0 },
  priority: { type: String, enum: ["low", "normal", "high", "urgent"], default: "normal" },
  status: { type: String, enum: ["new", "assigned", "pending", "in_progress", "on_hold", "completed", "under_verification", "approved", "rejected", "cancelled"], default: "new", index: true },
  startDate: Date,
  deadline: Date,
  completedAt: Date,
  activity: [{ actor: { type: mongoose.Schema.Types.ObjectId, ref: "User" }, action: String, note: String, at: { type: Date, default: Date.now } }],
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true });

workOrderSchema.index({ projectName: "text", workOrderNo: "text", city: "text" });
module.exports = mongoose.model("WorkOrder", workOrderSchema);
