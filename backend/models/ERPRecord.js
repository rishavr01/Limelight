
const mongoose = require("mongoose");

const erpRecordSchema = new mongoose.Schema(
  {
    module: {
      type: String,
      required: true,
      enum: [
        "employees",
        "attendance",
        "clients",
        "work-orders",
        "locations",
        "inventory",
        "suppliers",
        "purchases",
        "payroll",
        "expenses",
        "payments",
        "notifications",
        "settings"
      ],
      index: true
    },
    title: { type: String, required: true, trim: true },
    data: { type: mongoose.Schema.Types.Mixed, default: {} },
    status: { type: String, default: "active", index: true },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User"
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User"
    }
  },
  { timestamps: true }
);

erpRecordSchema.index({ module: 1, createdAt: -1 });

module.exports = mongoose.model("ERPRecord", erpRecordSchema);
