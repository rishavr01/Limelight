const mongoose = require("mongoose");
const { randomBytes } = require("crypto");

const outletSchema = new mongoose.Schema({
  outletId: { type: String, unique: true, sparse: true, default: () => `OUT-${randomBytes(4).toString("hex").toUpperCase()}` },
  name: { type: String, required: true, trim: true, maxlength: 180 },
  client: { type: mongoose.Schema.Types.ObjectId, ref: "Client", required: true, index: true },
  state: { type: String, trim: true },
  city: { type: String, trim: true },
  area: { type: String, trim: true },
  address: { type: String, trim: true, maxlength: 1500 },
  contactPerson: { type: String, trim: true },
  phone: { type: String, trim: true },
  workOrder: { type: mongoose.Schema.Types.ObjectId, ref: "WorkOrder" },
  assignedEmployee: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  category: { type: String, trim: true },
  installationDate: Date,
  completionDate: Date,
  amount: { type: Number, min: 0, default: 0 },
  workStatus: { type: String, enum: ["pending", "in_progress", "completed", "verified", "rejected"], default: "pending" },
  billingStatus: { type: String, enum: ["bill_pending", "released", "partially_settled", "settled"], default: "bill_pending" },
  status: { type: String, enum: ["active", "inactive"], default: "active" },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
}, { timestamps: true });

outletSchema.index({ name: "text", outletId: "text", city: "text", area: "text" });
module.exports = mongoose.model("Outlet", outletSchema);
