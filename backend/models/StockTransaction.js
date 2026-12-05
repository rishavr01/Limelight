const mongoose = require("mongoose");

const stockTransactionSchema = new mongoose.Schema({
  item: { type: mongoose.Schema.Types.ObjectId, ref: "InventoryItem", required: true, index: true },
  kind: { type: String, enum: ["inward", "outward", "return", "adjustment"], required: true },
  quantity: { type: Number, required: true, min: 0.001 },
  workOrder: { type: mongoose.Schema.Types.ObjectId, ref: "WorkOrder" },
  purchase: { type: mongoose.Schema.Types.ObjectId, ref: "Purchase" },
  note: { type: String, trim: true, maxlength: 1000 },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true });

module.exports = mongoose.model("StockTransaction", stockTransactionSchema);
