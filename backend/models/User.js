
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const userSchema = new mongoose.Schema(
  {
    employeeId: {
      type: String,
      unique: true,
      sparse: true,
      trim: true
    },

    name: {
      type: String,
      required: true,
      trim: true
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },

    phone: {
      type: String,
      trim: true
    },

    password: {
      type: String,
      required: true,
      minlength: 8,
      select: false
    },

    websitePermissions:[{type:String,enum:["content","publish","media","enquiries"]}],
    role: {
      type: String,
      enum: [
        "website_admin",
        "super_admin",
        "office_admin",
        "godown_admin",
        "employee"
      ],
      default: "employee",
      required: true
    },

    department: {
      type: String,
      trim: true
    },

    designation: {
      type: String,
      trim: true
    },

    profileImage: {
      type: String,
      default: ""
    },

    address: {
      type: String,
      trim: true
    },

    joiningDate: {
      type: Date
    },

    salaryType: {
      type: String,
      enum: ["monthly", "daily", "commission"],
      default: "monthly"
    },

    salary: {
      type: Number,
      default: 0,
      min: 0
    },

    assignedAdmin: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    status: {
      type: String,
      enum: ["active", "inactive", "suspended"],
      default: "active"
    },

    isFirstLogin: {
      type: Boolean,
      default: true
    },

    lastLogin: {
      type: Date,
      default: null
    },

    passwordChangedAt: { type: Date, default: null },
    dailyWage: { type: Number, default: 0, min: 0 },
    commissionRate: { type: Number, default: 0, min: 0 },
    overtimeRate: { type: Number, default: 0, min: 0 }
  },
  {
    timestamps: true
  }
);

// Password hashing before saving
userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;

  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
});

// Password verification method
userSchema.methods.comparePassword = async function (enteredPassword) {
  return bcrypt.compare(enteredPassword, this.password);
};

userSchema.index({ role: 1 }, { unique: true, partialFilterExpression: { role: "super_admin" } });

module.exports = mongoose.model("User", userSchema);
