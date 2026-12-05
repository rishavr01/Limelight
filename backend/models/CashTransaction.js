const mongoose = require("mongoose");

const cashTransactionSchema = new mongoose.Schema({
  direction: { type: String, enum: ["income", "expense", "transfer"], required: true },
  category: { type: String, required: true, trim: true },
  amount: { type: Number, required: true, min: 0.01 },
  method: { type: String, enum: ["cash", "upi", "bank", "other"], required: true },
  date: { type: Date, required: true, default: Date.now, index: true },
  description: { type: String, trim: true, maxlength: 1500 },
  referenceNumber: { type: String, trim: true },
  workOrder: { type: mongoose.Schema.Types.ObjectId, ref: "WorkOrder" },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true });

module.exports = mongoose.model("CashTransaction", cashTransactionSchema);
