const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  title: { type: String, required: true, trim: true },
  message: { type: String, required: true, trim: true },
  type: { type: String, enum: ["work", "attendance", "inventory", "billing", "leave", "system"], default: "system" },
  link: { type: String, default: "/" },
  readAt: { type: Date, default: null, index: true }
}, { timestamps: true });

notificationSchema.index({ user: 1, createdAt: -1 });
module.exports = mongoose.model("Notification", notificationSchema);
