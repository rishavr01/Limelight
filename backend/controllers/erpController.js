const User = require("../models/User");
const Client = require("../models/Client");
const Attendance = require("../models/Attendance");
const WorkOrder = require("../models/WorkOrder");
const InventoryItem = require("../models/InventoryItem");
const StockTransaction = require("../models/StockTransaction");
const Supplier = require("../models/Supplier");
const CashTransaction = require("../models/CashTransaction");
const Invoice = require("../models/Invoice");
const Payment = require("../models/Payment");
const Location = require("../models/Location");
const Outlet = require("../models/Outlet");
const SalaryRecord = require("../models/SalaryRecord");
const LeaveRequest = require("../models/LeaveRequest");
const notifyUsers = require("../utils/notifyUsers");
const WorkImage = require("../models/WorkImage");
const Purchase = require("../models/Purchase");
const AuditLog = require("../models/AuditLog");

const Project=require('../models/Project')
const {validate}=require('../utils/relationships')
const resources = {
 projects:{model:Project,searchable:["name"],editable:["name","client","locations","outlets"],read:["super_admin","office_admin"],write:["super_admin","office_admin"]},
  employees: { model: User, searchable: ["name", "email", "employeeId", "department"], editable: ["name", "email", "phone", "role", "department", "designation", "address", "joiningDate", "salaryType", "salary", "assignedAdmin", "status", "employeeId"], read: ["super_admin", "office_admin", "godown_admin"], write: ["super_admin", "office_admin"] },
  attendance: { model: Attendance, searchable: ["remarks"], editable: ["date", "checkIn", "checkOut", "status", "remarks"], read: ["super_admin", "office_admin", "godown_admin", "employee"], write: ["super_admin", "office_admin", "godown_admin", "employee"] },
  clients: { model: Client, searchable: ["companyName", "clientId", "contactPerson", "email"], editable: ["companyName", "clientId", "contactPerson", "phone", "email", "gstNumber", "billingAddress", "state", "city", "status"], read: ["super_admin", "office_admin"], write: ["super_admin", "office_admin"] },
  "work-orders": { model: WorkOrder, searchable: ["projectName", "workOrderNo", "city", "state"], editable: ["project","location","outlet","projectName", "client", "category", "description", "state", "city", "outlets", "assignedEmployees", "materials", "budget", "priority", "status", "startDate", "deadline"], read: ["super_admin", "office_admin", "godown_admin", "employee"], write: ["super_admin", "office_admin"] },
  inventory: { model: InventoryItem, searchable: ["name", "sku", "category", "location"], editable: ["sku", "name", "category", "quantity", "unit", "purchasePrice", "minimumStock", "supplier", "location", "status"], read: ["super_admin", "godown_admin"], write: ["super_admin", "godown_admin"] },
  "stock-transactions": { model: StockTransaction, searchable: ["note"], editable: ["item", "kind", "quantity", "workOrder", "note"], read: ["super_admin", "godown_admin"], write: ["super_admin", "godown_admin"] },
  suppliers: { model: Supplier, searchable: ["name", "contactPerson", "email"], editable: ["name", "contactPerson", "phone", "email", "address", "status"], read: ["super_admin", "godown_admin"], write: ["super_admin", "godown_admin"] },
  "cash-transactions": { model: CashTransaction, searchable: ["category", "description", "referenceNumber"], editable: ["direction", "category", "amount", "method", "date", "description", "referenceNumber", "workOrder"], read: ["super_admin", "godown_admin"], write: ["super_admin", "godown_admin"] },
  invoices: { model: Invoice, searchable: ["invoiceNumber", "description"], editable: ["outlet","client", "workOrder", "description", "quantity", "rate", "taxPercent", "issueDate", "dueDate"], read: ["super_admin", "office_admin"], write: ["super_admin", "office_admin"] },
  payments: { model: Payment, searchable: ["referenceNumber", "note"], editable: ["invoice", "amount", "method", "date", "referenceNumber", "note"], read: ["super_admin", "office_admin"], write: ["super_admin", "office_admin"] },
  locations: { model: Location, searchable: ["name"], editable: ["name", "kind", "parent", "status"], read: ["super_admin", "office_admin"], write: ["super_admin", "office_admin"] },
  outlets: { model: Outlet, searchable: ["name", "outletId", "city", "area"], editable: ["code","district","pin","maps","remarks","project","location","name", "client", "state", "city", "area", "address", "contactPerson", "phone", "workOrder", "assignedEmployee", "category", "installationDate", "completionDate", "amount", "workStatus", "billingStatus", "status"], read: ["super_admin", "office_admin"], write: ["super_admin", "office_admin"] },
  payroll: { model: SalaryRecord, searchable: ["payPeriod"], editable: ["employee", "payPeriod", "monthlySalary", "dailyWage", "daysWorked", "commission", "overtimeHours", "overtimeRate", "advance", "deductions"], read: ["super_admin", "office_admin", "employee"], write: ["super_admin", "office_admin"] },
  "leave-requests": { model: LeaveRequest, searchable: ["reason", "leaveType"], editable: ["startDate", "endDate", "leaveType", "reason"], read: ["super_admin", "office_admin", "employee"], write: ["super_admin", "office_admin", "employee"] },
  purchases: { model: Purchase, searchable: ["purchaseNumber", "invoiceReference"], editable: ["supplier", "items", "invoiceReference", "orderDate", "dueDate"], read: ["super_admin", "godown_admin"], write: ["super_admin", "godown_admin"] }
};
const workOrderTransitions = {
  new: ["assigned", "pending", "cancelled"],
  assigned: ["pending", "in_progress", "on_hold", "cancelled"],
  pending: ["assigned", "in_progress", "on_hold", "cancelled"],
  in_progress: ["on_hold", "completed", "under_verification"],
  on_hold: ["in_progress", "cancelled"],
  completed: ["under_verification"],
  under_verification: ["approved", "rejected"],
  rejected: ["assigned", "in_progress", "cancelled"],
  approved: []
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

async function lastSuperAdminGuard(userId, newRole, newStatus) {
  const user = await User.findById(userId);
  if (!user || user.role !== "super_admin") return;
  if (newRole && newRole !== "super_admin") {
    const remaining = await User.countDocuments({ role: "super_admin", status: "active", _id: { $ne: userId } });
    if (remaining === 0) throw Object.assign(Error("Cannot remove the last active Super Admin"), { status: 403 });
  }
  if (newStatus === "inactive") {
    const remaining = await User.countDocuments({ role: "super_admin", status: "active", _id: { $ne: userId } });
    if (remaining === 0) throw Object.assign(Error("Cannot deactivate the last active Super Admin"), { status: 403 });
  }
}
const id = (user) => user._id || user.id;
const can = (resource, role, action) => resources[resource]?.[action]?.includes(role);

async function audit(req, action, resource, recordId, details) {
  await AuditLog.create({ user: id(req.user), userName: req.user.name, action, module: resource, recordId: String(recordId), details, ipAddress: req.ip });
}

function scope(resource, req) {
  if (req.user.role === "office_admin" && resource === "employees") return { assignedAdmin: id(req.user) };
  if (req.user.role === "employee" && resource === "payroll") return { employee: id(req.user) };
  if (req.user.role === "employee" && resource === "leave-requests") return { employee: id(req.user) };
  if (req.user.role !== "employee") return {};
  if (resource === "employees") return { _id: id(req.user) };
  if (resource === "attendance") return { employee: id(req.user) };
  if (resource === "work-orders") return { assignedEmployees: id(req.user) };
  return { _id: null };
}

async function scopeFilter(resource, req) {
  const filter = { ...scope(resource, req) };
  if(resource==="employees")filter.role={$ne:"website_admin"}
  if(resource==="work-orders"&&req.user.role==="godown_admin")filter.assignedEmployees=id(req.user)
  if (req.user.role === "godown_admin" && resource === "employees") Object.assign(filter, { role: "employee", department: "godown" });
  if (req.user.role === "godown_admin" && resource === "attendance") {
    const employees = await User.find({ role: "employee", department: "godown" }).select("_id").lean();
    filter.employee = { $in: employees.map((employee) => employee._id) };
  }
  if (req.user.role === "office_admin" && ["attendance", "payroll", "leave-requests"].includes(resource)) {
    const assigned = await User.find({ assignedAdmin: id(req.user) }).select("_id").lean();
    filter.employee = { $in: assigned.map((employee) => employee._id) };
  }
  if (req.user.role === "office_admin" && resource === "work-orders") filter.createdBy = id(req.user);
  return filter;
}

const orderGroup=group=>group==="completed"?{$in:["approved","completed"]}:{$nin:["approved","completed","cancelled","rejected"]}
exports.list = async (req, res, next) => {
  try {
    const { resource } = req.params;
    const config = resources[resource];
    if (!config) return res.status(404).json({ success: false, message: "Unknown ERP resource" });
    if (!can(resource, req.user.role, "read")) return res.status(403).json({ success: false, message: "You do not have permission to view this resource" });
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
    const filter = await scopeFilter(resource, req);
    if (req.query.status) filter.status = String(req.query.status);
    if(resource==="work-orders"&&req.query.group)filter.status=orderGroup(req.query.group)
    if (req.query.search) {
      const expression = new RegExp(escapeRegex(String(req.query.search).slice(0, 100)), "i");
      filter.$or = config.searchable.map((field) => ({ [field]: expression }));
      if (["attendance", "payroll", "leave-requests"].includes(resource)) {
        const employees = await User.find({ role: "employee", $or: [{ name: expression }, { employeeId: expression }] }).distinct("_id");
        filter.$or.push({ employee: { $in: employees } });
      }
      if (resource === "stock-transactions") {
        const items = await InventoryItem.find({ $or: [{ name: expression }, { sku: expression }] }).distinct("_id");
        filter.$or.push({ item: { $in: items } });
      }
    }
    if(resource==="projects"&&req.query.search)filter.$or.push({_id:{$in:await Outlet.find({name:filter.$or[0].name}).distinct("project")}})
    if(resource==="work-orders"&&req.query.search) filter.$or.push({"outlets.name":filter.$or[0].projectName},{outlet:{$in:await Outlet.find({name:filter.$or[0].projectName}).distinct("_id")}})
    if (req.query.from || req.query.to) {
      const field = resource === "attendance" || resource === "cash-transactions" ? "date" : "createdAt";
      filter[field] = {};
      if (req.query.from) {
        const from = new Date(req.query.from);
        if (Number.isNaN(from.getTime())) return res.status(400).json({ success: false, message: "Invalid from date" });
        filter[field].$gte = from;
      }
      if (req.query.to) {
        const to = new Date(req.query.to);
        if (Number.isNaN(to.getTime())) return res.status(400).json({ success: false, message: "Invalid to date" });
        to.setUTCHours(23, 59, 59, 999);
        filter[field].$lte = to;
      }
    }
    let query = config.model.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit);
    if(resource==="work-orders"&&["employee","godown_admin"].includes(req.user.role))query=query.select("-budget")
    if (resource === "employees" && req.user.role === "godown_admin") query = query.select("name employeeId department designation phone status profileImage");
    if (resource === "work-orders") query = query.populate("project","name").populate("location","name").populate("client", "companyName clientId").populate("assignedEmployees", "name employeeId");
    if(resource==="projects")query=query.populate("client","companyName").populate("locations","name").populate("outlets","name outletId project recceStatus measurements")
    if(resource==="work-orders")query=query.populate("outlet","name outletId")
    if(resource==="outlets")query=query.populate("project","name").populate("location","name")
    if (resource === "inventory") query = query.populate("supplier", "name");
    if (resource === "attendance") query = query.populate("employee", "name employeeId department");
    if (resource === "stock-transactions") query = query.populate("item", "name sku unit").populate("workOrder", "workOrderNo projectName");
    if (resource === "cash-transactions") query = query.populate("workOrder", "workOrderNo projectName");
    if (resource === "invoices") query = query.populate("client", "companyName clientId").populate("workOrder", "workOrderNo projectName");
    if (resource === "payments") query = query.populate("invoice", "invoiceNumber totalAmount outstandingAmount");
    if (resource === "purchases") query = query.populate("supplier", "name").populate("items.item", "name sku unit");
    if (resource === "outlets") query = query.populate("client", "companyName").populate("workOrder", "workOrderNo projectName").populate("assignedEmployee", "name employeeId");
    if (resource === "locations") query = query.populate("parent", "name kind");
    if (resource === "payroll" || resource === "leave-requests") query = query.populate("employee", "name employeeId department");
    const [data, total] = await Promise.all([query, config.model.countDocuments(filter)]);
    if(resource==="projects"||resource==="work-orders"){
      const {area}=await import("../utils/area.mjs");
      const key=resource==="projects"?"project":"workOrder"
      const linked=await Outlet.find({[key]:{$in:data.map(row=>row._id)}}).select("name "+key+" recceStatus measurements").lean()
      data.forEach((row,i)=>{
        const outlets=linked.filter(o=>row._id.equals(o[key]));
        const names=outlets.map(o=>o.name)
        data[i]={...row.toObject(),outletNames:names,outletCount:outlets.length,recceByOutlet:outlets.map(o=>({name:o.name,status:o.recceStatus||"draft",total:area(o.measurements||[])})),totalMeasuredSqFt:outlets.reduce((n,o)=>n+Number(area(o.measurements||[])),0)}
      })
    }
    res.json({ success: true, data, pagination: { total, page, limit, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
};

exports.create = async (req, res, next) => {
  try {
    const { resource } = req.params;
    const config = resources[resource];
    if (!config) return res.status(404).json({ success: false, message: "Unknown ERP resource" });
    if (!can(resource, req.user.role, "write")) return res.status(403).json({ success: false, message: "You do not have permission to create this resource" });
    if(resource==="employees"&&req.body.role==="website_admin")return res.sendStatus(403)
    const input = Object.fromEntries(config.editable.filter((key) => req.body[key] !== undefined).map((key) => [key, req.body[key]]));
    if (resource === "employees") {
      if (!req.body.password || String(req.body.password).length < 12) return res.status(400).json({ success: false, message: "A password of at least 12 characters is required" });
      input.password = req.body.password;
      if (req.user.role === "office_admin") {
        if (input.role && input.role !== "employee") return res.status(403).json({ success: false, message: "Office admins can create employee accounts only" });
        input.role = "employee";
        input.assignedAdmin = id(req.user);
      }
      if (req.user.role !== "super_admin" && input.role === "super_admin") return res.status(403).json({ success: false, message: "Only a superadmin can create another superadmin" });
      if (!input.role) input.role = "employee";
    }
    if (resource === "attendance" && req.user.role === "employee") {
      input.employee = id(req.user);
      if (!input.checkIn && !input.checkOut) input.checkIn = new Date();
    } else if (resource === "attendance") {
      input.employee = req.body.employee;
      if (!input.employee) return res.status(400).json({ success: false, message: "Employee is required" });
      const employeeQuery = { _id: input.employee, role: "employee", status: "active" };
      if (req.user.role === "godown_admin") employeeQuery.department = "godown";
      if (req.user.role === "office_admin") employeeQuery.assignedAdmin = id(req.user);
      if (!await User.exists(employeeQuery)) return res.status(403).json({ success: false, message: "This employee is outside your assigned scope" });
    }
    if (resource === "leave-requests" && req.user.role === "employee") input.employee = id(req.user);
    if (resource === "leave-requests" && req.user.role !== "employee") {
      input.employee = req.body.employee;
      if (!input.employee) return res.status(400).json({ success: false, message: "Employee is required" });
    }
    if (resource === "payroll") {
      input.employee = req.body.employee;
      if (!input.employee || !await User.exists({ _id: input.employee, role: "employee", status: "active" })) return res.status(400).json({ success: false, message: "Select an active employee" });
    }
    if (["attendance", "payroll", "leave-requests"].includes(resource) && req.user.role === "office_admin") {
      const employee = await User.findOne({ _id: input.employee, assignedAdmin: id(req.user) }).select("_id");
      if (!employee) return res.status(403).json({ success: false, message: "This employee is outside your assigned scope" });
    }
    if (["outlets", "invoices"].includes(resource) && input.client && !await Client.exists({ _id: input.client, status: "active" })) return res.status(400).json({ success: false, message: "Select an active client" });
    if (resource === "purchases") {
      const [supplier, item] = await Promise.all([Supplier.exists({ _id: req.body.supplier, status: "active" }), InventoryItem.exists({ _id: req.body.item, status: "active" })]);
      if (!supplier || !item) return res.status(400).json({ success: false, message: "Select an active supplier and inventory item" });
      input.items = [{ item: req.body.item, quantity: Number(req.body.quantity), unitCost: Number(req.body.unitCost) }];
    }
    if (resource === "work-orders" && !await Client.exists({ _id: input.client, status: "active" })) return res.status(400).json({ success: false, message: "Select an active client" });
    if (resource === "work-orders") {
      if (input.status && input.status !== "new") return res.status(400).json({ success: false, message: "New work orders must start in the new status" });
      if (req.user.role === "office_admin" && ["approved", "rejected", "cancelled"].includes(input.status)) return res.status(403).json({ success: false, message: "Only a superadmin can approve, reject or cancel a work order" });
      input.createdBy = id(req.user);
      input.activity = [{ actor: id(req.user), action: "created", note: "Work order created" }];
      if (input.assignedEmployees && !Array.isArray(input.assignedEmployees)) input.assignedEmployees = [input.assignedEmployees];
      if (input.assignedEmployees?.length) {
        const criteria = { _id: { $in: input.assignedEmployees }, role: req.user.role==="super_admin"?{$in:["employee","godown_admin"]}:"employee", status: "active" };
        if (req.user.role === "office_admin") criteria.assignedAdmin = id(req.user);
        const assigned = await User.countDocuments(criteria);
        if (assigned !== input.assignedEmployees.length) return res.status(400).json({ success: false, message: "Assignments must reference active employees in your scope" });
      }
    }
    if (["clients", "inventory", "suppliers", "invoices", "locations", "outlets", "payroll", "leave-requests", "purchases"].includes(resource)) input.createdBy = id(req.user);
    if (resource === "stock-transactions") return exports.createStockMovement(req, res, next);
    if (resource === "payments") return exports.createPayment(req, res, next);
    if (resource === "employees") {
      const normalizedEmail = String(input.email || "").trim().toLowerCase();
      if (!normalizedEmail || !input.name) return res.status(400).json({ success: false, message: "Name and email are required" });
      input.email = normalizedEmail;
    }
    if(resource==="outlets")input.history=[{by:req.user.name,at:new Date(),action:"Outlet created"}]
    if(resource==="projects")input.createdBy=id(req.user)
    if(resource==="projects"&&input.outlets){
      const outletIds=[...new Set(input.outlets.map(String))];
      if(outletIds.length!==input.outlets.length||await Outlet.countDocuments({_id:{$in:outletIds},client:input.client})!==outletIds.length)return res.status(400).json({success:false,message:"Select outlets belonging to this client"});
      input.outlets=outletIds;
    }
    await validate(resource,input,null,req.user)
    const record = await config.model.create(input);
    if(resource==="projects"&&record.outlets?.length)await Outlet.updateMany({_id:{$in:record.outlets}},{$set:{project:record._id}});
    if (resource === "inventory" && Number(record.quantity) > 0) {
      await StockTransaction.create({ item: record._id, kind: "inward", quantity: record.quantity, note: "Opening stock", createdBy: id(req.user) });
    }
    if (resource === "work-orders" || resource === "invoices") await record.populate("client", "companyName clientId");
    if (resource === "purchases") await record.populate([{path:"supplier",select:"name"},{path:"items.item",select:"name sku unit"}]);
    await audit(req, "CREATE", resource, id(record), `Created ${resource} record`);
    if (resource === "work-orders" && record.assignedEmployees.length) await notifyUsers(record.assignedEmployees, { title: "Work assigned", message: `${record.projectName} was assigned to you`, type: "work", link: "/work-orders", io: req.app.get("io") });
    const safeRecord = record.toObject();
    delete safeRecord.password;
    if(resource==="work-orders"&&req.user.role==="employee")delete safeRecord.budget;
    res.status(201).json({ success: true, data: safeRecord });
  } catch (error) { next(error); }
};

exports.update = async (req, res, next) => {
  try {
    const { resource, recordId } = req.params;
    const config = resources[resource];
    if (!config) return res.status(404).json({ success: false, message: "Unknown ERP resource" });
    const employeeWorkUpdate = resource === "work-orders" && req.user.role === "employee";
    if (!can(resource, req.user.role, "write") && !employeeWorkUpdate) return res.status(403).json({ success: false, message: "You do not have permission to update this resource" });
    if (resource === "stock-transactions") return res.status(400).json({ success: false, message: "Stock movements are immutable; create a correcting movement instead" });
    const recordScope = await scopeFilter(resource, req);
    const record = await config.model.findOne({ _id: recordId, ...recordScope });
    if (!record) return res.status(404).json({ success: false, message: "Record not found" });
    if (employeeWorkUpdate && Object.keys(req.body).some((key) => key !== "status")) return res.status(403).json({ success: false, message: "Employees can only update their assigned work status" });
    if (resource === "invoices" && record.status !== "draft") return res.status(409).json({ success: false, message: "Only draft invoices can be edited" });
    if (resource === "payroll" && record.status !== "draft") return res.status(409).json({ success: false, message: "Only draft payroll records can be edited" });
    if (resource === "leave-requests" && record.status !== "pending") return res.status(409).json({ success: false, message: "Reviewed leave requests cannot be edited" });
    if (resource === "purchases" && record.status !== "draft") return res.status(409).json({ success: false, message: "Only draft purchase orders can be edited" });
    if (resource === "inventory" && req.body.quantity !== undefined) return res.status(400).json({ success: false, message: "Use a stock movement to change inventory quantity" });
    if(resource==="employees"&&req.body.role==="website_admin")return res.sendStatus(403)
    const changes = Object.fromEntries(config.editable.filter((key) => req.body[key] !== undefined).map((key) => [key, req.body[key]]));
    if(resource==="projects"&&changes.outlets){
      const outletIds=[...new Set(changes.outlets.map(String))];
      if(outletIds.length!==changes.outlets.length||await Outlet.countDocuments({_id:{$in:outletIds},client:changes.client||record.client})!==outletIds.length)return res.status(400).json({success:false,message:"Select outlets belonging to this client"});
      changes.outlets=outletIds;
    }
    if (resource === "employees" && req.user.role !== "super_admin") delete changes.assignedAdmin;
    if (resource === "employees" && changes.role && req.user.role === "office_admin" && changes.role !== "employee") return res.status(403).json({ success: false, message: "Office admins can only manage employee accounts" });
    if (resource === "employees" && changes.role === "super_admin" && req.user.role !== "super_admin") return res.status(403).json({ success: false, message: "Only a superadmin can assign the superadmin role" });
    if (["attendance", "payroll", "leave-requests"].includes(resource) && req.user.role === "office_admin" && changes.employee) {
      const assignedEmployee = await User.findOne({ _id: changes.employee, assignedAdmin: id(req.user) }).select("_id");
      if (!assignedEmployee) return res.status(403).json({ success: false, message: "This employee is outside your assigned scope" });
    }
    if (resource === "work-orders" && changes.status && changes.status !== record.status) {
      if (employeeWorkUpdate && !["in_progress", "on_hold", "completed", "under_verification"].includes(changes.status)) return res.status(403).json({ success: false, message: "Employees cannot approve, reject or reassign work" });
      if (!workOrderTransitions[record.status]?.includes(changes.status)) return res.status(409).json({ success: false, message: `Cannot change a ${record.status} work order to ${changes.status}` });
      if (employeeWorkUpdate && ["completed", "under_verification"].includes(changes.status) && !await WorkImage.exists({ workOrder: record._id, category: { $in: ["after", "final_installation"] } })) return res.status(409).json({ success: false, message: "Upload an after-work or final installation photo before submitting the work" });
      record.activity.push({ actor: id(req.user), action: changes.status, note: `Status changed to ${changes.status}` });
      if (changes.status === "completed") record.completedAt = new Date();
    }
    if (resource === "work-orders" && changes.assignedEmployees) {
      if (!Array.isArray(changes.assignedEmployees)) changes.assignedEmployees = [changes.assignedEmployees];
      const criteria = { _id: { $in: changes.assignedEmployees }, role: req.user.role==="super_admin"?{$in:["employee","godown_admin"]}:"employee", status: "active" };
      if (req.user.role === "office_admin") criteria.assignedAdmin = id(req.user);
      const assigned = await User.countDocuments(criteria);
      if (assigned !== changes.assignedEmployees.length) return res.status(400).json({ success: false, message: "Assignments must reference active employees in your scope" });
      record.activity.push({ actor: id(req.user), action: "assignment_updated", note: "Employee assignment list updated" });
    }
    if (resource === "work-orders" && changes.status !== record.status && ["approved", "rejected", "cancelled"].includes(changes.status) && req.user.role === "office_admin") return res.status(403).json({ success: false, message: "Only a superadmin can approve, reject or cancel a work order" });
    if(!employeeWorkUpdate)await validate(resource,changes,record,req.user)
    if(resource==="outlets")record.history.push({by:req.user.name,at:new Date(),action:"Outlet updated"})
    if (resource === "employees") await lastSuperAdminGuard(recordId, changes.role, changes.status);
    record.set(changes);
    await record.save();
    if(resource==="projects"&&changes.outlets){
      await Outlet.updateMany({project:record._id,_id:{$nin:changes.outlets}},{$set:{project:null}});
      await Outlet.updateMany({_id:{$in:changes.outlets}},{$set:{project:record._id}});
    }
    if(resource==="work-orders"&&record.outlet&&changes.status){
      const outlet=await Outlet.findById(record.outlet)
      const orders=await WorkOrder.find({outlet:record.outlet,status:{$ne:"cancelled"}}).select("status")
      if(outlet&&orders.length){
        const complete=orders.every(o=>["approved","completed"].includes(o.status))
        const workStatus=complete?(orders.every(o=>o.status==="approved")?"verified":"completed"):orders.some(o=>["completed","under_verification","approved","in_progress"].includes(o.status))?"in_progress":"pending"
        await Outlet.updateOne({_id:outlet.id},{$set:{workStatus,...(complete&&!outlet.completionDate?{completionDate:new Date()}:{})},$push:{history:{action:record.workOrderNo+" · "+changes.status,at:new Date(),by:req.user.name}}})
      }
    }
    await audit(req, "UPDATE", resource, id(record), `Updated ${resource} record`);
    if (resource === "work-orders" && changes.assignedEmployees) await notifyUsers(record.assignedEmployees, { title: "Work assignment updated", message: `Assignments for ${record.projectName} were updated`, type: "work", link: "/work-orders", io: req.app.get("io") });
    if (resource === "work-orders" && changes.status === "under_verification") {
      const reviewers = await User.find({ role: { $in: ["super_admin", "office_admin"] }, status: "active" }).select("_id").lean();
      await notifyUsers(reviewers.map((reviewer) => reviewer._id), { title: "Verification needed", message: `${record.projectName} is ready for review`, type: "work", link: "/work-orders", io: req.app.get("io") });
    }
    if (resource === "work-orders" && changes.status === "approved") await notifyUsers(record.assignedEmployees, { title: "Work approved", message: `${record.projectName} was approved`, type: "work", link: "/work-orders", io: req.app.get("io") });
    const safeRecord = record.toObject();
    delete safeRecord.password;
    if(resource==="work-orders"&&req.user.role==="employee")delete safeRecord.budget;
    res.json({ success: true, data: safeRecord });
  } catch (error) { next(error); }
};

exports.checkOut = async (req, res, next) => {
  try {
    if (req.user.role !== "employee") return res.status(403).json({ success: false, message: "Checkout is available to employees only" });
    const checkOutAt = new Date();
    const record = await Attendance.findOneAndUpdate({ _id: req.params.recordId, employee: id(req.user), checkOut: null, checkIn: { $ne: null } }, { $set: { checkOut: checkOutAt } }, { returnDocument: "after" });
    if (!record) {
      const existing = await Attendance.findOne({ _id: req.params.recordId, employee: id(req.user) });
      if (!existing) return res.status(404).json({ success: false, message: "Attendance record not found" });
      return res.status(409).json({ success: false, message: existing.checkOut ? "You have already checked out" : "Check in before checking out" });
    }
    record.workingMinutes = Math.max(0, Math.round((checkOutAt - record.checkIn) / 60000));
    record.overtimeMinutes = Math.max(0, record.workingMinutes - 480);
    await record.save();
    await audit(req, "CHECK_OUT", "attendance", record._id, "Employee checked out");
    res.json({ success: true, data: record });
  } catch (error) { next(error); }
};

exports.createPayment = async (req, res, next) => {
  try {
    const { invoice: invoiceId, amount, method, date, referenceNumber, note } = req.body;
    const value = Number(amount);
    if (!invoiceId || !Number.isFinite(value) || value <= 0 || !["cash", "upi", "bank", "other"].includes(method)) return res.status(400).json({ success: false, message: "Invoice, positive amount and valid payment method are required" });
    const invoice = await Invoice.findOneAndUpdate({ _id: invoiceId, outstandingAmount: { $gte: value }, status: { $nin: ["draft", "cancelled"] } }, { $inc: { paidAmount: value, outstandingAmount: -value } }, { returnDocument: "after" });
    if (!invoice) return res.status(409).json({ success: false, message: "Invoice not found or payment exceeds its outstanding balance" });
    const previousStatus = invoice.paidAmount - value <= 0 ? "unpaid" : "partially_paid";
    invoice.status = invoice.outstandingAmount <= 0 ? "paid" : "partially_paid";
    await invoice.save();
    let payment;
    let cashRecord;
    try {
      payment = await Payment.create({ invoice: invoiceId, amount: value, method, date, referenceNumber, note, createdBy: id(req.user) });
      cashRecord = await CashTransaction.create({ direction: "income", category: "Client payment", amount: value, method, date: date || new Date(), description: note || `Payment for ${invoice.invoiceNumber}`, referenceNumber, createdBy: id(req.user) });
      await audit(req, "PAYMENT_RECEIVED", "payments", payment._id, `Recorded ${value} ${method} payment for ${invoice.invoiceNumber}`);
      const financeAdmins = await User.find({ role: { $in: ["super_admin", "office_admin"] }, status: "active" }).select("_id").lean();
      await notifyUsers(financeAdmins.map((admin) => admin._id), { title: "Payment received", message: `Payment of ${value} recorded for ${invoice.invoiceNumber}`, type: "billing", link: "/payments", io: req.app.get("io") });
    } catch (error) {
      if (payment) await Payment.deleteOne({ _id: payment._id });
      if (cashRecord) await CashTransaction.deleteOne({ _id: cashRecord._id });
      await Invoice.updateOne({ _id: invoiceId }, { $inc: { paidAmount: -value, outstandingAmount: value }, $set: { status: previousStatus } });
      throw error;
    }
    res.status(201).json({ success: true, data: { payment, invoice } });
  } catch (error) { next(error); }
};

exports.releaseInvoice = async (req, res, next) => {
  try {
    if (!can("invoices", req.user.role, "write")) return res.status(403).json({ success: false, message: "You do not have permission to release invoices" });
    const invoice = await Invoice.findOneAndUpdate({ _id: req.params.recordId, status: "draft" }, { $set: { status: "unpaid" } }, { returnDocument: "after" });
    if (!invoice) {
      if (!await Invoice.exists({ _id: req.params.recordId })) return res.status(404).json({ success: false, message: "Invoice not found" });
      return res.status(409).json({ success: false, message: "Only draft invoices can be released" });
    }
    await audit(req, "INVOICE_RELEASED", "invoices", invoice._id, `Released ${invoice.invoiceNumber}`);
    if (invoice.workOrder) {
      const workOrder = await WorkOrder.findById(invoice.workOrder).select("assignedEmployees");
      if (workOrder) await notifyUsers(workOrder.assignedEmployees, { title: "Bill released", message: `Invoice ${invoice.invoiceNumber} was released`, type: "billing", link: "/invoices", io: req.app.get("io") });
    }
    res.json({ success: true, data: invoice });
  } catch (error) { next(error); }
};

exports.placePurchase = async (req, res, next) => {
  try {
    if (!can("purchases", req.user.role, "write")) return res.status(403).json({ success: false, message: "You do not have permission to place purchase orders" });
    const purchase = await Purchase.findOneAndUpdate({ _id: req.params.recordId, status: "draft" }, { $set: { status: "ordered" } }, { returnDocument: "after" });
    if (!purchase) {
      if (!await Purchase.exists({ _id: req.params.recordId })) return res.status(404).json({ success: false, message: "Purchase order not found" });
      return res.status(409).json({ success: false, message: "Only draft purchase orders can be placed" });
    }
    await audit(req, "PURCHASE_ORDERED", "purchases", purchase._id, `Placed ${purchase.purchaseNumber}`);
    res.json({ success: true, data: purchase });
  } catch (error) { next(error); }
};

exports.receivePurchase = async (req, res, next) => {
  try {
    if (!can("purchases", req.user.role, "write")) return res.status(403).json({ success: false, message: "You do not have permission to receive purchase orders" });
    const purchase = await Purchase.findOneAndUpdate({ _id: req.params.recordId, status: "ordered" }, { $set: { status: "received", receivedAt: new Date() } }, { returnDocument: "after" });
    if (!purchase) {
      if (!await Purchase.exists({ _id: req.params.recordId })) return res.status(404).json({ success: false, message: "Purchase order not found" });
      return res.status(409).json({ success: false, message: "Only ordered purchases can be received" });
    }
    const adjusted = [];
    const movements = [];
    try {
      for (const line of purchase.items) {
        const item = await InventoryItem.findOneAndUpdate({ _id: line.item, status: "active" }, { $inc: { quantity: line.quantity } }, { returnDocument: "after", runValidators: true });
        if (!item) throw new Error("An inventory item on this purchase is no longer active");
        adjusted.push({ item: item._id, quantity: line.quantity });
        const movement = await StockTransaction.create({ item: item._id, kind: "inward", quantity: line.quantity, purchase: purchase._id, note: `Received ${purchase.purchaseNumber}`, createdBy: id(req.user) });
        movements.push(movement._id);
      }
      await audit(req, "PURCHASE_RECEIVED", "purchases", purchase._id, `Received ${purchase.purchaseNumber}`);
    } catch (error) {
      if (movements.length) await StockTransaction.deleteMany({ _id: { $in: movements } });
      await Promise.all(adjusted.map((entry) => InventoryItem.updateOne({ _id: entry.item }, { $inc: { quantity: -entry.quantity } })));
      await Purchase.updateOne({ _id: purchase._id, status: "received" }, { $set: { status: "ordered" }, $unset: { receivedAt: 1 } });
      throw error;
    }
    res.json({ success: true, data: purchase });
  } catch (error) { next(error); }
};

exports.approveSalary = async (req, res, next) => {
  try {
    if (!can("payroll", req.user.role, "write")) return res.status(403).json({ success: false, message: "You do not have permission to approve payroll" });
    const record = await SalaryRecord.findOneAndUpdate({ _id: req.params.recordId, status: "draft" }, { $set: { status: "approved" } }, { returnDocument: "after" });
    if (!record) {
      if (!await SalaryRecord.exists({ _id: req.params.recordId })) return res.status(404).json({ success: false, message: "Salary record not found" });
      return res.status(409).json({ success: false, message: "Only draft salary records can be approved" });
    }
    await audit(req, "PAYROLL_APPROVED", "payroll", record._id, `Approved ${record.payPeriod} salary for ${record.employee}`);
    res.json({ success: true, data: record });
  } catch (error) { next(error); }
};

exports.paySalary = async (req, res, next) => {
  try {
    if (!can("payroll", req.user.role, "write")) return res.status(403).json({ success: false, message: "You do not have permission to pay payroll" });
    const method = req.body.method;
    if (!["cash", "upi", "bank", "other"].includes(method)) return res.status(400).json({ success: false, message: "Choose a valid payment method" });
    const paymentDate = req.body.date ? new Date(req.body.date) : new Date();
    const record = await SalaryRecord.findOneAndUpdate({ _id: req.params.recordId, status: "approved" }, { $set: { status: "paid", paymentMethod: method, paymentDate } }, { returnDocument: "after" });
    if (!record) {
      if (!await SalaryRecord.exists({ _id: req.params.recordId })) return res.status(404).json({ success: false, message: "Salary record not found" });
      return res.status(409).json({ success: false, message: "Approve this salary record before payment, or it has already been paid" });
    }
    let cashRecord;
    try {
      cashRecord = await CashTransaction.create({ direction: "expense", category: "Employee payment", amount: record.netPay, method, date: record.paymentDate, description: `Payroll ${record.payPeriod} for employee ${record.employee}`, createdBy: id(req.user) });
      await audit(req, "PAYROLL_PAID", "payroll", record._id, `Paid ${record.netPay} for ${record.payPeriod}`);
      await notifyUsers([record.employee], { title: "Salary paid", message: `Your ${record.payPeriod} salary was paid`, type: "system", link: "/payroll", io: req.app.get("io") });
    } catch (error) {
      if (cashRecord) await CashTransaction.deleteOne({ _id: cashRecord._id });
      await SalaryRecord.updateOne({ _id: record._id, status: "paid" }, { $set: { status: "approved" }, $unset: { paymentMethod: 1, paymentDate: 1 } });
      throw error;
    }
    res.json({ success: true, data: record });
  } catch (error) { next(error); }
};

exports.reviewLeave = async (req, res, next) => {
  try {
    if (!can("leave-requests", req.user.role, "write") || req.user.role === "employee") return res.status(403).json({ success: false, message: "You do not have permission to review leave requests" });
    const { status, reviewNote } = req.body;
    if (!["approved", "rejected"].includes(status)) return res.status(400).json({ success: false, message: "Choose approved or rejected" });
    const request = await LeaveRequest.findById(req.params.recordId);
    if (!request) return res.status(404).json({ success: false, message: "Leave request not found" });
    if (req.user.role === "office_admin" && !await User.exists({ _id: request.employee, assignedAdmin: id(req.user) })) return res.status(403).json({ success: false, message: "This employee is outside your assigned scope" });
    if (request.status !== "pending") return res.status(409).json({ success: false, message: "This request has already been reviewed" });
    const updated = await LeaveRequest.findOneAndUpdate({ _id: request._id, status: "pending" }, { $set: { status, reviewNote, reviewedBy: id(req.user) } }, { returnDocument: "after" });
    if (!updated) return res.status(409).json({ success: false, message: "This request has already been reviewed" });
    await audit(req, `LEAVE_${status.toUpperCase()}`, "leave-requests", updated._id, reviewNote || `Request ${status}`);
    await notifyUsers([updated.employee], { title: `Leave ${status}`, message: `Your leave request was ${status}`, type: "leave", link: "/leave", io: req.app.get("io") });
    res.json({ success: true, data: updated });
  } catch (error) { next(error); }
};

exports.remove = async (req, res, next) => {
  try {
    const { resource, recordId } = req.params;
    const config = resources[resource];
    if (!config) return res.status(404).json({ success: false, message: "Unknown ERP resource" });
    if (!can(resource, req.user.role, "write") || req.user.role === "employee") return res.status(403).json({ success: false, message: "You do not have permission to deactivate this resource" });
    const recordScope = await scopeFilter(resource, req);
    const record = await config.model.findOne({ _id: recordId, ...recordScope });
    if (!record) return res.status(404).json({ success: false, message: "Record not found" });
    if (["employees", "clients", "inventory", "suppliers"].includes(resource)) {
      if (resource === "employees") await lastSuperAdminGuard(recordId, record.role, "inactive");
      record.status = "inactive";
      await record.save();
    } else return res.status(409).json({ success: false, message: "This record type cannot be deleted; update its status or create a reversal" });
    await audit(req, "DEACTIVATE", resource, recordId, `Deactivated ${resource} record`);
    res.json({ success: true, message: "Record deactivated", data: record });
  } catch (error) { next(error); }
};

exports.createStockMovement = async (req, res, next) => {
  try {
    const { item: itemId, kind, quantity, workOrder, note } = req.body;
    const amount = Number(quantity);
    if (!itemId || !["inward", "outward", "return", "adjustment"].includes(kind) || !Number.isFinite(amount) || amount <= 0) return res.status(400).json({ success: false, message: "A valid item, movement kind and positive quantity are required" });
    if (workOrder && !await WorkOrder.exists({ _id: workOrder })) return res.status(400).json({ success: false, message: "Work order not found" });
    const delta = kind === "inward" || kind === "return" || (kind === "adjustment" && req.body.adjustmentDirection === "inward") ? amount : -amount;
    const query = { _id: itemId };
    if (delta < 0) query.quantity = { $gte: amount };
    const item = await InventoryItem.findOneAndUpdate(query, { $inc: { quantity: delta } }, { returnDocument: "after", runValidators: true });
    if (!item) return res.status(409).json({ success: false, message: "Inventory item not found or stock would become negative" });
    let movement;
    try {
      movement = await StockTransaction.create({ item: itemId, kind, quantity: amount, workOrder, note, createdBy: id(req.user) });
      await audit(req, "STOCK_MOVEMENT", "inventory", movement._id, `${kind} ${amount} ${item.unit} of ${item.name}`);
      if (workOrder) await WorkOrder.updateOne({ _id: workOrder }, { $push: { activity: { actor: id(req.user), action: `material_${kind}`, note: `${amount} ${item.unit} of ${item.name}` } } });
      if (item.quantity <= item.minimumStock) {
        const godownAdmins = await User.find({ role: "godown_admin", status: "active" }).select("_id").lean();
        await notifyUsers(godownAdmins.map((admin) => admin._id), { title: "Low stock alert", message: `${item.name} is at ${item.quantity} ${item.unit}`, type: "inventory", link: "/inventory", io: req.app.get("io") });
      }
      return res.status(201).json({ success: true, data: { movement, item } });
    } catch (error) {
      if (movement) await StockTransaction.deleteOne({ _id: movement._id });
      await InventoryItem.updateOne({ _id: itemId }, { $inc: { quantity: -delta } });
      throw error;
    }
  } catch (error) { next(error); }
};

exports.dashboardStats = async (req, res, next) => {
  try {
    const role = req.user.role;
    const baseModules = role === "godown_admin" ? ["employees", "attendance", "inventory", "suppliers", "purchases", "stock-transactions", "cash-transactions"] : role === "employee" ? ["work-orders", "attendance", "payroll", "leave-requests"] : role === "office_admin" ? ["employees", "attendance", "clients", "work-orders", "invoices", "payments", "payroll", "leave-requests", "locations", "outlets"] : ["employees", "attendance", "clients", "work-orders", "inventory", "suppliers", "purchases", "stock-transactions", "cash-transactions", "invoices", "payments", "payroll", "leave-requests", "locations", "outlets"];
    const counts = await Promise.all(baseModules.map(async (module) => {
      const config = resources[module];
      const filter = await scopeFilter(module, req);
      const total = await config.model.countDocuments(filter);
      return { module, total };
    }));
    if(["super_admin","office_admin"].includes(role)){
      const leads=require("mongoose").model("WebsiteEnquiry")
      const sites=await Outlet.find().select("workStatus recceStatus measurements").lean()
      const {area}=await import("../utils/area.mjs")
      const recce=sites.filter(s=>["approved","submitted"].includes(s.recceStatus)).length
      const installed=sites.filter(s=>["completed","verified"].includes(s.workStatus)).length
      const add=(module,total,label)=>counts.push({module,total,label})
      add("projects",await Project.countDocuments())
      add("enquiries",await leads.countDocuments())
      add("enquiries?status=New",await leads.countDocuments({status:"New"}),"New enquiries")
      for(const [label,n] of Object.entries({"Completed Recce":recce,"Pending Recce":sites.length-recce,"Completed installation":installed,"Pending installation":sites.length-installed}))add("recce?group="+encodeURIComponent(label),n,label)
      add("recce",area(sites.flatMap(s=>s.measurements||[])),"Measured sq ft")
      for(const group of ["active","completed"])add("work-orders?group="+group,await WorkOrder.countDocuments({...await scopeFilter("work-orders",req),status:orderGroup(group)}),group+" work orders")
    }
    let recentWorkOrders = [];
    if (role !== "godown_admin") recentWorkOrders = await WorkOrder.find(await scopeFilter("work-orders", req)).sort({ createdAt: -1 }).limit(5).populate("outlet","name").populate("client", "companyName");
    if(role==="employee")recentWorkOrders=recentWorkOrders.map(w=>{const obj=w.toObject();delete obj.budget;return obj})
    res.json({ success: true, data: { counts, recentWorkOrders } });
  } catch (error) { next(error); }
};

exports.auditLogs = async (req, res, next) => {
  try {
    if (req.user.role !== "super_admin") return res.status(403).json({ success: false, message: "Only a superadmin can view audit logs" });
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 100);
    const [data, total] = await Promise.all([AuditLog.find().populate("user", "name email role").sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit), AuditLog.countDocuments()]);
    res.json({ success: true, data, pagination: { total, page, limit, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
};
