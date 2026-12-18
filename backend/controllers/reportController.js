const User = require("../models/User");
const Attendance = require("../models/Attendance");
const WorkOrder = require("../models/WorkOrder");
const Outlet=require("../models/Outlet");
const InventoryItem = require("../models/InventoryItem");
const CashTransaction = require("../models/CashTransaction");
const SalaryRecord = require("../models/SalaryRecord");
const Invoice = require("../models/Invoice");

const roleAccess = {
  attendance: ["super_admin", "office_admin", "godown_admin", "employee"],
  "work-orders": ["super_admin", "office_admin", "employee"],
  inventory: ["super_admin", "godown_admin"],
  "cash-flow": ["super_admin", "godown_admin"],
  payroll: ["super_admin", "office_admin", "employee"],
  invoices: ["super_admin", "office_admin"]
};

module.exports = async function getReport(req, res, next) {
  try {
    const { kind } = req.query;
    if (!roleAccess[kind]) return res.status(400).json({ success: false, message: "Choose a supported report" });
    if (!roleAccess[kind].includes(req.user.role)) return res.status(403).json({ success: false, message: "You do not have permission to view this report" });
    const dateFilter = {};
    if (req.query.from) { dateFilter.$gte = new Date(req.query.from); if (Number.isNaN(dateFilter.$gte.getTime())) return res.status(400).json({ success: false, message: "Invalid start date" }); }
    if (req.query.to) { dateFilter.$lte = new Date(req.query.to); if (Number.isNaN(dateFilter.$lte.getTime())) return res.status(400).json({ success: false, message: "Invalid end date" }); dateFilter.$lte.setUTCHours(23, 59, 59, 999); }
    const dateConstraint = Object.keys(dateFilter).length ? dateFilter : null;
    let rows = [];
    let summary = {};
    if (kind === "attendance") {
      const filter = dateConstraint ? { date: dateConstraint } : {};
      if (req.user.role === "employee") filter.employee = req.user._id;
      if (req.user.role === "office_admin") {
        const assigned = await User.find({ assignedAdmin: req.user._id }).distinct("_id");
        filter.employee = { $in: assigned };
      }
      if (req.user.role === "godown_admin") {
        const employees = await User.find({ role: "employee", department: "godown" }).distinct("_id");
        filter.employee = { $in: employees };
      }
      const records = await Attendance.find(filter).populate("employee", "name employeeId department").sort({ date: -1 }).limit(5000).lean();
      rows = records.map((record) => ({ employeeId: record.employee?.employeeId || "", employee: record.employee?.name || "", department: record.employee?.department || "", date: record.date, checkIn: record.checkIn || "", checkOut: record.checkOut || "", workingHours: Number((record.workingMinutes / 60).toFixed(2)), overtimeHours: Number((record.overtimeMinutes / 60).toFixed(2)), status: record.status }));
    } else if (kind === "work-orders") {
      const filter = {};
      if (req.user.role === "employee") filter.assignedEmployees = req.user._id;
      if (req.user.role === "office_admin") filter.createdBy = req.user._id;
      if (dateConstraint) filter.createdAt = dateConstraint;
      const records = await WorkOrder.find(filter).populate("outlet","name").populate("client", "companyName").sort({ createdAt: -1 }).limit(5000).lean();
      const byOrder=new Map()
      for(const site of await Outlet.find({workOrder:{$in:records.map(r=>r._id)}}).select("name workOrder").lean()){
       const key=String(site.workOrder)
       if(!byOrder.has(key))byOrder.set(key,[])
       byOrder.get(key).push(site.name)
      }
      rows = records.map((record) => ({ outlet:[...new Set([record.outlet?.name,...(record.outlets||[]).map(o=>o.name),...(byOrder.get(String(record._id))||[])].filter(Boolean))].join(", "),workOrderNo: record.workOrderNo, project: record.projectName, client: record.client?.companyName || "", state: record.state || "", city: record.city || "", category: record.category, status: record.status, budget:req.user.role==="employee"?undefined:record.budget, deadline: record.deadline || "", createdAt: record.createdAt }));
    } else if (kind === "inventory") {
      const records = await InventoryItem.find({}).sort({ name: 1 }).limit(5000).lean();
      rows = records.map((record) => ({ sku: record.sku, product: record.name, category: record.category, quantity: record.quantity, unit: record.unit, unitCost: record.purchasePrice, stockValue: Number((record.quantity * record.purchasePrice).toFixed(2)), lowStock: record.quantity <= record.minimumStock, location: record.location || "" }));
      summary = { stockValue: Number(rows.reduce((sum, row) => sum + row.stockValue, 0).toFixed(2)), lowStockItems: rows.filter((row) => row.lowStock).length };
    } else if (kind === "cash-flow") {
      const records = await CashTransaction.find(dateConstraint ? { date: dateConstraint } : {}).sort({ date: -1 }).limit(5000).lean();
      rows = records.map((record) => ({ date: record.date, direction: record.direction, category: record.category, amount: record.amount, method: record.method, reference: record.referenceNumber || "", description: record.description || "" }));
      summary = { income: Number(rows.filter((row) => row.direction === "income").reduce((sum, row) => sum + row.amount, 0).toFixed(2)), expenses: Number(rows.filter((row) => row.direction === "expense").reduce((sum, row) => sum + row.amount, 0).toFixed(2)), transfers: Number(rows.filter((row) => row.direction === "transfer").reduce((sum, row) => sum + row.amount, 0).toFixed(2)) };
    } else if (kind === "payroll") {
      const filter = dateConstraint ? { createdAt: dateConstraint } : {};
      if (req.user.role === "employee") filter.employee = req.user._id;
      if (req.user.role === "office_admin") filter.employee = { $in: await User.find({ assignedAdmin: req.user._id }).distinct("_id") };
      const records = await SalaryRecord.find(filter).populate("employee", "name employeeId").sort({ payPeriod: -1 }).limit(5000).lean();
      rows = records.map((record) => ({ employeeId: record.employee?.employeeId || "", employee: record.employee?.name || "", payPeriod: record.payPeriod, grossPay: record.grossPay, advance: record.advance, deductions: record.deductions, netPay: record.netPay, status: record.status, paymentDate: record.paymentDate || "" }));
    } else if (kind === "invoices") {
      const records = await Invoice.find(dateConstraint ? { createdAt: dateConstraint } : {}).populate("client", "companyName").sort({ createdAt: -1 }).limit(5000).lean();
      rows = records.map((record) => ({ outlet:record.snapshot?.name||"",invoiceNumber: record.invoiceNumber, client: record.client?.companyName || "", description: record.description, issueDate: record.issueDate, dueDate: record.dueDate || "", subtotal: record.subtotal, taxAmount: record.taxAmount, total: record.totalAmount, paid: record.paidAmount, outstanding: record.outstandingAmount, status: record.status }));
      summary = { invoiced: Number(rows.reduce((sum, row) => sum + row.total, 0).toFixed(2)), collected: Number(rows.reduce((sum, row) => sum + row.paid, 0).toFixed(2)), outstanding: Number(rows.reduce((sum, row) => sum + row.outstanding, 0).toFixed(2)) };
    }
    res.json({ success: true, data: rows, summary, limit: 5000 });
  } catch (error) { next(error); }
};
