const mongoose = require("mongoose");
const { randomBytes } = require("crypto");

const purchaseSchema = new mongoose.Schema({
  purchaseNumber: { type: String, unique: true, default: () => `PO-${new Date().getFullYear()}-${randomBytes(4).toString("hex").toUpperCase()}` },
  supplier: { type: mongoose.Schema.Types.ObjectId, ref: "Supplier", required: true },
  items: [{ item: { type: mongoose.Schema.Types.ObjectId, ref: "InventoryItem", required: true }, quantity: { type: Number, min: 0.001, required: true }, unitCost: { type: Number, min: 0, required: true }, lineTotal: { type: Number, min: 0, default: 0 } }],
  totalAmount: { type: Number, min: 0, default: 0 },
  invoiceReference: { type: String, trim: true },
  orderDate: { type: Date, default: Date.now },
  dueDate: Date,
  status: { type: String, enum: ["draft", "ordered", "received", "cancelled"], default: "draft", index: true },
  receivedAt: Date,
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true });

purchaseSchema.pre("validate", function () {
  this.totalAmount = Number(this.items.reduce((sum, line) => {
    line.lineTotal = Number((line.quantity * line.unitCost).toFixed(2));
    return sum + line.lineTotal;
  }, 0).toFixed(2));
  if (!this.items.length) this.invalidate("items", "Add at least one purchase item");
});

module.exports = mongoose.model("Purchase", purchaseSchema);
