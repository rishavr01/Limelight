const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const getReport = require("../controllers/reportController");

const router = express.Router();
router.get("/", protect, getReport);
module.exports = router;
