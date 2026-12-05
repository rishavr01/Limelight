const mongoose = require("mongoose");

const salaryRecordSchema = new mongoose.Schema({
  employee: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  payPeriod: { type: String, required: true, match: /^\d{4}-(0[1-9]|1[0-2])$/ },
  monthlySalary: { type: Number, min: 0, default: 0 },
  dailyWage: { type: Number, min: 0, default: 0 },
  daysWorked: { type: Number, min: 0, default: 0 },
  commission: { type: Number, min: 0, default: 0 },
  overtimeHours: { type: Number, min: 0, default: 0 },
  overtimeRate: { type: Number, min: 0, default: 0 },
  advance: { type: Number, min: 0, default: 0 },
  deductions: { type: Number, min: 0, default: 0 },
  grossPay: { type: Number, min: 0, default: 0 },
  netPay: { type: Number, default: 0 },
  status: { type: String, enum: ["draft", "approved", "paid"], default: "draft", index: true },
  paymentDate: Date,
  paymentMethod: { type: String, enum: ["cash", "upi", "bank", "other"] },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true });

salaryRecordSchema.index({ employee: 1, payPeriod: 1 }, { unique: true });
salaryRecordSchema.pre("validate", function () {
  this.grossPay = Number((this.monthlySalary + this.dailyWage * this.daysWorked + this.commission + this.overtimeHours * this.overtimeRate).toFixed(2));
  this.netPay = Number((this.grossPay - this.advance - this.deductions).toFixed(2));
  if (this.netPay < 0) this.invalidate("netPay", "Deductions and advances cannot exceed gross pay");
});

module.exports = mongoose.model("SalaryRecord", salaryRecordSchema);
