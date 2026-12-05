
const mongoose = require("mongoose");

const auditLogSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User"
    },
    userName: String,
    action: {
      type: String,
      required: true
    },
    module: String,
    recordId: String,
    details: String,
    ipAddress: String
  },
  { timestamps: true }
);

module.exports = mongoose.model("AuditLog", auditLogSchema);
