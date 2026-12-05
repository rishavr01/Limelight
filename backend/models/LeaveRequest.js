const mongoose = require("mongoose");

const leaveRequestSchema = new mongoose.Schema({
  employee: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  leaveType: { type: String, enum: ["annual", "sick", "personal", "unpaid", "other"], required: true },
  reason: { type: String, trim: true, required: true, maxlength: 2000 },
  status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending", index: true },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  reviewNote: { type: String, trim: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true });

leaveRequestSchema.pre("validate", function () {
  if (this.endDate && this.startDate && this.endDate < this.startDate) this.invalidate("endDate", "End date must be on or after start date");
});
module.exports = mongoose.model("LeaveRequest", leaveRequestSchema);
