const mongoose = require("mongoose");

const workImageSchema = new mongoose.Schema({
  workOrder: { type: mongoose.Schema.Types.ObjectId, ref: "WorkOrder", required: true, index: true },
  outlet: { type: mongoose.Schema.Types.ObjectId, ref: "Outlet" },
  category: { type: String, enum: ["before", "during", "after", "final_installation", "verification"], required: true },
  url: { type: String, required: true },
  publicId: { type: String, required: true },
  originalName: { type: String, trim: true },
  bytes: { type: Number, min: 0 },
  uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true });

module.exports = mongoose.model("WorkImage", workImageSchema);
