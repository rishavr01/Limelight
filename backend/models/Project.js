const mongoose = require("mongoose");
const id = mongoose.Schema.Types.ObjectId;
module.exports = mongoose.model(
  "Project",
  new mongoose.Schema(
    {
      name: { type: String, required: true, trim: true, maxlength: 180 },
      client: { type: id, ref: "Client", required: true, index: true },
      locations: [{ type: id, ref: "Location" }],
      outlets: [{ type: id, ref: "Outlet" }],
      createdBy: { type: id, ref: "User" },
      enquiry: { type: id, unique: true, sparse: true },
    },
    { timestamps: true },
  ),
);
