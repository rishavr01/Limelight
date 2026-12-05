const mongoose = require("mongoose");

const attendanceSchema = new mongoose.Schema({
  employee: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  date: { type: Date, required: true, index: true },
  checkIn: Date,
  checkOut: Date,
  workingMinutes: { type: Number, min: 0, default: 0 },
  overtimeMinutes: { type: Number, min: 0, default: 0 },
  status: { type: String, enum: ["present", "absent", "half_day", "leave", "holiday", "weekly_off"], default: "present" },
  remarks: { type: String, trim: true, maxlength: 1000 },
  correctedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
}, { timestamps: true });

attendanceSchema.index({ employee: 1, date: 1 }, { unique: true });
attendanceSchema.pre("save", function () {
  if (this.checkIn && this.checkOut) {
    this.workingMinutes = Math.max(0, Math.round((this.checkOut - this.checkIn) / 60000));
    this.overtimeMinutes = Math.max(0, this.workingMinutes - 480);
  }
});
module.exports = mongoose.model("Attendance", attendanceSchema);
