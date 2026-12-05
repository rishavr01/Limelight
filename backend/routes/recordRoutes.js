
const express = require("express");
const router = express.Router();

const { protect } = require("../middleware/authMiddleware");
const controller = require("../controllers/erpController");

router.use(protect);

router.get("/dashboard/stats", controller.dashboardStats);
router.get("/audit-logs", controller.auditLogs);
router.post("/attendance/:recordId/checkout", controller.checkOut);
router.post("/invoices/:recordId/release", controller.releaseInvoice);
router.post("/purchases/:recordId/place", controller.placePurchase);
router.post("/purchases/:recordId/receive", controller.receivePurchase);
router.post("/payroll/:recordId/approve", controller.approveSalary);
router.post("/payroll/:recordId/pay", controller.paySalary);
router.post("/leave-requests/:recordId/review", controller.reviewLeave);
router.get("/:resource", controller.list);
router.post("/:resource", controller.create);
router.put("/:resource/:recordId", controller.update);
router.delete("/:resource/:recordId", controller.remove);

module.exports = router;
