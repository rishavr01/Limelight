const mongoose = require("mongoose");
const { randomBytes } = require("crypto");

const invoiceSchema = new mongoose.Schema({
outlet:{type:mongoose.Schema.Types.ObjectId,ref:"Outlet"},snapshot:mongoose.Schema.Types.Mixed,
  invoiceNumber: { type: String, unique: true, trim: true, default: () => `INV-${new Date().getFullYear()}-${randomBytes(4).toString("hex").toUpperCase()}` },
  client: { type: mongoose.Schema.Types.ObjectId, ref: "Client", required: true, index: true },
  workOrder: { type: mongoose.Schema.Types.ObjectId, ref: "WorkOrder" },
  description: { type: String, required: true, trim: true },
  quantity: { type: Number, required: true, min: 0.001, default: 1 },
  rate: { type: Number, required: true, min: 0 },
  subtotal: { type: Number, min: 0, default: 0 },
  taxPercent: { type: Number, min: 0, max: 100, default: 0 },
  taxAmount: { type: Number, min: 0, default: 0 },
  totalAmount: { type: Number, min: 0, default: 0 },
  paidAmount: { type: Number, min: 0, default: 0 },
  outstandingAmount: { type: Number, min: 0, default: 0 },
  issueDate: { type: Date, default: Date.now },
  dueDate: Date,
  status: { type: String, enum: ["draft", "unpaid", "partially_paid", "paid", "overdue", "cancelled"], default: "draft", index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true });

invoiceSchema.pre("validate", function () {
  this.subtotal = Number((this.quantity * this.rate).toFixed(2));
  this.taxAmount = Number((this.subtotal * this.taxPercent / 100).toFixed(2));
  this.totalAmount = Number((this.subtotal + this.taxAmount).toFixed(2));
  this.outstandingAmount = Math.max(0, Number((this.totalAmount - this.paidAmount).toFixed(2)));
});

module.exports = mongoose.model("Invoice", invoiceSchema);
