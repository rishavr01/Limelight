const mongoose = require("mongoose");

const inventoryItemSchema = new mongoose.Schema({
  sku: { type: String, required: true, unique: true, trim: true, uppercase: true },
  name: { type: String, required: true, trim: true, maxlength: 180 },
  category: { type: String, required: true, trim: true },
  quantity: { type: Number, min: 0, default: 0 },
  unit: { type: String, required: true, trim: true },
  purchasePrice: { type: Number, min: 0, default: 0 },
  minimumStock: { type: Number, min: 0, default: 0 },
  supplier: { type: mongoose.Schema.Types.ObjectId, ref: "Supplier" },
  location: { type: String, trim: true },
  status: { type: String, enum: ["active", "inactive"], default: "active" },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
}, { timestamps: true });

inventoryItemSchema.index({ name: "text", sku: "text", category: "text" });
module.exports = mongoose.model("InventoryItem", inventoryItemSchema);
