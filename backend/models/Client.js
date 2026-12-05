const mongoose = require("mongoose");
const { randomBytes } = require("crypto");

const clientSchema = new mongoose.Schema({
  clientId: { type: String, unique: true, sparse: true, trim: true, default: () => `CL-${randomBytes(4).toString("hex").toUpperCase()}` },
  companyName: { type: String, required: true, trim: true, maxlength: 160 },
  contactPerson: { type: String, trim: true, maxlength: 120 },
  phone: { type: String, trim: true, maxlength: 30 },
  email: { type: String, trim: true, lowercase: true, maxlength: 180 },
  gstNumber: { type: String, trim: true, uppercase: true, maxlength: 20 },
  billingAddress: { type: String, trim: true, maxlength: 1000 },
  state: { type: String, trim: true },
  city: { type: String, trim: true },
  status: { type: String, enum: ["active", "inactive"], default: "active" },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
}, { timestamps: true });

clientSchema.index({ companyName: "text", clientId: "text", contactPerson: "text" });
module.exports = mongoose.model("Client", clientSchema);
