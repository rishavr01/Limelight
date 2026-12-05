const mongoose = require("mongoose");

const locationSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 140 },
  kind: { type: String, enum: ["state", "city", "area"], required: true, index: true },
  parent: { type: mongoose.Schema.Types.ObjectId, ref: "Location", default: null },
  status: { type: String, enum: ["active", "inactive"], default: "active" },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
}, { timestamps: true });

locationSchema.index({ kind: 1, parent: 1, name: 1 }, { unique: true });
locationSchema.pre("validate", async function () {
  if (this.kind === "state") {
    this.parent = null;
    return;
  }
  const requiredParentKind = this.kind === "city" ? "state" : "city";
  const parent = this.parent && await mongoose.model("Location").findById(this.parent).select("kind");
  if (!parent || parent.kind !== requiredParentKind) this.invalidate("parent", `${this.kind} must belong to a ${requiredParentKind}`);
});
module.exports = mongoose.model("Location", locationSchema);
