import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, Plus, RefreshCw, Search, X } from "lucide-react";
import api from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import "./ModulePage.css";

const moduleConfig = {
  employees: { title: "Employees", resource: "employees", fields: [
    ["name", "Full name", "text", true], ["email", "Email", "email", true], ["password", "Initial password (12+ characters)", "password", true, "create"], ["phone", "Mobile number", "tel"], ["role", "Role", "select", true, "always", ["employee", "office_admin", "godown_admin"]], ["department", "Department", "text"], ["designation", "Designation", "text"], ["employeeId", "Employee ID", "text"], ["salaryType", "Salary type", "select", false, "always", ["monthly", "daily", "commission"]], ["salary", "Monthly salary", "number"], ["status", "Account status", "select", false, "always", ["active", "inactive"]]
  ], columns: [["employeeId", "ID"], ["name", "Name"], ["email", "Email"], ["role", "Role"], ["department", "Department"], ["status", "Status"]] },
  attendance: { title: "Attendance", resource: "attendance", fields: [
    ["employee", "Employee", "reference", true, "admin", "employees"], ["date", "Date", "date", true], ["checkIn", "Check in", "datetime-local"], ["checkOut", "Check out", "datetime-local"], ["status", "Status", "select", false, "always", ["present", "absent", "half_day", "leave", "holiday", "weekly_off"]], ["remarks", "Remarks", "text"]
  ], columns: [["employee", "Employee"], ["date", "Date"], ["checkIn", "Check in"], ["checkOut", "Check out"], ["workingMinutes", "Hours (min)"], ["status", "Status"]] },
  clients: { title: "Corporate clients", resource: "clients", fields: [
    ["companyName", "Company name", "text", true], ["contactPerson", "Contact person", "text"], ["phone", "Mobile number", "tel"], ["email", "Email", "email"], ["gstNumber", "GST number", "text"], ["billingAddress", "Billing address", "textarea"], ["state", "State", "text"], ["city", "City", "text"], ["status", "Status", "select", false, "always", ["active", "inactive"]]
  ], columns: [["clientId", "Client ID"], ["companyName", "Company"], ["contactPerson", "Contact"], ["phone", "Phone"], ["city", "City"], ["status", "Status"]] },
  "work-orders": { title: "Work orders", resource: "work-orders", fields: [
    ["projectName", "Project name", "text", true], ["client", "Corporate client", "reference", true, "always", "clients"], ["category", "Work category", "text", true], ["description", "Instructions", "textarea"], ["state", "State", "text"], ["city", "City", "text"], ["assignedEmployees", "Assign employee", "reference", false, "always", "employees"], ["budget", "Estimated budget", "number"], ["priority", "Priority", "select", false, "always", ["low", "normal", "high", "urgent"]], ["status", "Status", "select", false, "always", ["new", "assigned", "pending", "in_progress", "on_hold", "completed", "under_verification", "approved", "rejected", "cancelled"]], ["deadline", "Deadline", "date"]
  ], columns: [["workOrderNo", "Work order"], ["projectName", "Project"], ["client", "Client"], ["city", "City"], ["deadline", "Deadline"], ["status", "Status"], ["imageAction", "Photos"]] },
  inventory: { title: "Inventory", resource: "inventory", fields: [
    ["sku", "SKU", "text", true], ["name", "Product name", "text", true], ["category", "Category", "text", true], ["quantity", "Opening stock", "number"], ["unit", "Unit", "text", true], ["purchasePrice", "Purchase price", "number"], ["minimumStock", "Minimum stock", "number"], ["location", "Godown location", "text"]
  ], columns: [["sku", "SKU"], ["name", "Product"], ["category", "Category"], ["quantity", "Available"], ["unit", "Unit"], ["minimumStock", "Minimum"], ["location", "Location"]] },
  "stock-transactions": { title: "Stock movements", resource: "stock-transactions", fields: [
    ["item", "Inventory item", "reference", true, "always", "inventory"], ["workOrder", "Work order", "reference", false, "always", "work-orders"], ["kind", "Movement", "select", true, "always", ["inward", "outward", "return"]], ["quantity", "Quantity", "number", true], ["note", "Note", "text"]
  ], columns: [["item", "Item"], ["kind", "Movement"], ["quantity", "Quantity"], ["workOrder", "Work order"], ["note", "Note"], ["createdAt", "Date"]] },
  suppliers: { title: "Suppliers", resource: "suppliers", fields: [
    ["name", "Supplier name", "text", true], ["contactPerson", "Contact person", "text"], ["phone", "Phone", "tel"], ["email", "Email", "email"], ["address", "Address", "textarea"], ["status", "Status", "select", false, "always", ["active", "inactive"]]
  ], columns: [["name", "Supplier"], ["contactPerson", "Contact"], ["phone", "Phone"], ["email", "Email"], ["status", "Status"]] },
  "cash-transactions": { title: "Cash flow", resource: "cash-transactions", fields: [
    ["direction", "Transaction type", "select", true, "always", ["income", "expense", "transfer"]], ["category", "Category", "text", true], ["amount", "Amount", "number", true], ["method", "Payment method", "select", true, "always", ["cash", "upi", "bank", "other"]], ["date", "Date", "date", true], ["description", "Description", "textarea"], ["referenceNumber", "Reference number", "text"]
  ], columns: [["date", "Date"], ["direction", "Type"], ["category", "Category"], ["amount", "Amount"], ["method", "Method"], ["referenceNumber", "Reference"]] }
  ,invoices: { title: "Invoices", resource: "invoices", fields: [
    ["client", "Corporate client", "reference", true, "always", "clients"], ["workOrder", "Work order", "reference", false, "always", "work-orders"], ["description", "Service description", "text", true], ["quantity", "Quantity", "number", true], ["rate", "Rate", "number", true], ["taxPercent", "GST %", "number"], ["dueDate", "Due date", "date"]
  ], columns: [["invoiceNumber", "Invoice"], ["client", "Client"], ["description", "Description"], ["totalAmount", "Total"], ["paidAmount", "Paid"], ["outstandingAmount", "Outstanding"], ["status", "Status"]] },
  payments: { title: "Payments", resource: "payments", fields: [
    ["invoice", "Invoice", "reference", true, "always", "invoices"], ["amount", "Amount", "number", true], ["method", "Payment method", "select", true, "always", ["cash", "upi", "bank", "other"]], ["date", "Date", "date", true], ["referenceNumber", "Reference number", "text"], ["note", "Note", "text"]
  ], columns: [["invoice", "Invoice"], ["amount", "Amount"], ["method", "Method"], ["date", "Date"], ["referenceNumber", "Reference"]] },
  locations: { title: "Locations", resource: "locations", fields: [
    ["kind", "Location type", "select", true, "always", ["state", "city", "area"]], ["name", "Name", "text", true], ["parent", "Parent location", "reference", false, "always", "locations"]
  ], columns: [["name", "Name"], ["kind", "Type"], ["parent", "Parent location"], ["status", "Status"]] },
  outlets: { title: "Outlets", resource: "outlets", fields: [
    ["name", "Outlet name", "text", true], ["client", "Corporate client", "reference", true, "always", "clients"], ["state", "State", "text"], ["city", "City", "text"], ["area", "Area", "text"], ["address", "Address", "textarea"], ["contactPerson", "Contact person", "text"], ["phone", "Phone", "tel"], ["workOrder", "Work order", "reference", false, "always", "work-orders"], ["category", "Work category", "text"], ["amount", "Work amount", "number"]
  ], columns: [["outletId", "Outlet ID"], ["name", "Outlet"], ["client", "Client"], ["state", "State"], ["city", "City"], ["workStatus", "Work status"], ["billingStatus", "Billing status"]] },
  payroll: { title: "Payroll", resource: "payroll", fields: [
    ["employee", "Employee", "reference", true, "always", "employees"], ["payPeriod", "Pay period (YYYY-MM)", "month", true], ["monthlySalary", "Monthly salary", "number"], ["dailyWage", "Daily wage", "number"], ["daysWorked", "Days worked", "number"], ["commission", "Commission", "number"], ["overtimeHours", "Overtime hours", "number"], ["overtimeRate", "Overtime rate", "number"], ["advance", "Advance", "number"], ["deductions", "Deductions", "number"]
  ], columns: [["employee", "Employee"], ["payPeriod", "Period"], ["grossPay", "Gross"], ["advance", "Advance"], ["deductions", "Deductions"], ["netPay", "Net pay"], ["status", "Status"]] },
  "leave-requests": { title: "Leave requests", resource: "leave-requests", fields: [
    ["employee", "Employee", "reference", true, "admin", "employees"], ["startDate", "Start date", "date", true], ["endDate", "End date", "date", true], ["leaveType", "Leave type", "select", true, "always", ["annual", "sick", "personal", "unpaid", "other"]], ["reason", "Reason", "textarea", true]
  ], columns: [["employee", "Employee"], ["startDate", "Start"], ["endDate", "End"], ["leaveType", "Type"], ["reason", "Reason"], ["status", "Status"]] },
  purchases: { title: "Purchase orders", resource: "purchases", fields: [
    ["supplier", "Supplier", "reference", true, "always", "suppliers"], ["item", "Inventory item", "reference", true, "always", "inventory"], ["quantity", "Quantity", "number", true], ["unitCost", "Unit cost", "number", true], ["invoiceReference", "Supplier invoice reference", "text"], ["orderDate", "Order date", "date"], ["dueDate", "Due date", "date"]
  ], columns: [["purchaseNumber", "Purchase order"], ["supplier", "Supplier"], ["items", "Items"], ["totalAmount", "Total"], ["status", "Status"]] }
};

const writeRoles = {
  employees: ["super_admin", "office_admin"], attendance: ["super_admin", "office_admin", "godown_admin", "employee"],
  clients: ["super_admin", "office_admin"], "work-orders": ["super_admin", "office_admin"],
  inventory: ["super_admin", "godown_admin"], "stock-transactions": ["super_admin", "godown_admin"],
  suppliers: ["super_admin", "godown_admin"], "cash-transactions": ["super_admin", "godown_admin"],
  invoices: ["super_admin", "office_admin"], payments: ["super_admin", "office_admin"],
  locations: ["super_admin", "office_admin"], outlets: ["super_admin", "office_admin"],
  payroll: ["super_admin", "office_admin"], "leave-requests": ["super_admin", "office_admin", "employee"], purchases: ["super_admin", "godown_admin"]
};

const dateValue = (value, type) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return type === "datetime-local" ? date.toLocaleString("en-IN") : date.toLocaleDateString("en-IN");
};
const labelValue = (row, key) => {
  let value = row[key];
  if (key === "employee" || key === "client" || key === "item" || key === "workOrder") value = value?.name || value?.companyName || value?.projectName || value?.workOrderNo || value?.sku;
  if (key === "assignedEmployees" && Array.isArray(value)) value = value.map((employee) => employee.name || employee.employeeId || employee).join(", ");
  if (key === "items" && Array.isArray(value)) value = value.map((line) => `${line.item?.name || line.item?.sku || "Item"} × ${line.quantity}`).join(", ");
  if (key === "checkIn" || key === "checkOut" || key === "date" || key === "deadline" || key === "createdAt") return dateValue(value, key.includes("check") ? "datetime-local" : "date");
  if (key === "workingMinutes") return value == null ? "—" : `${(Number(value) / 60).toFixed(1)} h`;
  if (typeof value === "number" && ["amount", "budget", "salary", "purchasePrice", "totalAmount", "paidAmount", "outstandingAmount", "rate"].includes(key)) return `₹${value.toLocaleString("en-IN")}`;
  return value == null || value === "" ? "—" : String(value).replaceAll("_", " ");
};

export default function ModulePage({ module }) {
  const config = moduleConfig[module];
  const { user } = useAuth();
  const [rows, setRows] = useState([]);
  const [references, setReferences] = useState({});
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [modal, setModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [payMethods, setPayMethods] = useState({});
  const [imageOrder, setImageOrder] = useState(null);
  const [images, setImages] = useState([]);
  const [imageFiles, setImageFiles] = useState([]);
  const [imageCategory, setImageCategory] = useState("after");
  const [imageLoading, setImageLoading] = useState(false);
  const isEmployee = user?.role === "employee";
  const canCreate = (writeRoles[module] || []).includes(user?.role);
  const employeeAttendanceAction = isEmployee && module === "attendance";
  const employeeWorkAction = isEmployee && module === "work-orders";
  const purchaseActions = module === "purchases";
  const canManage = ["super_admin", "office_admin"].includes(user?.role) && ["employees", "attendance", "clients", "work-orders", "locations", "outlets", "payroll"].includes(module) || ["super_admin", "godown_admin"].includes(user?.role) && ["inventory", "suppliers", "cash-transactions"].includes(module);
  const canDeactivate = ["employees", "clients", "inventory", "suppliers"].includes(module) && ((["super_admin", "office_admin"].includes(user?.role) && module !== "inventory" && module !== "suppliers") || (["super_admin", "godown_admin"].includes(user?.role) && ["inventory", "suppliers"].includes(module)));
  const refResources = useMemo(() => [...new Set(config.fields.filter((field) => ["reference", "multireference"].includes(field[2])).map((field) => field[5]))], [config]);

  const load = useCallback(async (page = 1) => {
    setLoading(true); setError("");
    try {
      const response = await api.get(`/records/${config.resource}`, { params: { search: query, page, limit: 20 } });
      setRows(response.data.data || []);
      setPagination(response.data.pagination || { page: 1, pages: 1, total: 0 });
    } catch (err) { setError(err.response?.data?.message || "Could not load this module"); }
    finally { setLoading(false); }
  }, [config, query]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    let active = true;
    Promise.all(refResources.map(async (resource) => {
      const response = await api.get(`/records/${resource}`, { params: { limit: 100 } });
      return [resource, response.data.data || []];
    })).then((entries) => { if (active) setReferences(Object.fromEntries(entries)); }).catch(() => {});
    return () => { active = false; };
  }, [refResources]);

  const openCreate = () => { setEditingId(null); setForm({ date: new Date().toISOString().slice(0, 10), status: module === "work-orders" ? "new" : "active", role: "employee", direction: "expense", method: "cash", kind: "inward", priority: "normal" }); setError(""); setModal(true); };
  const openEdit = (row) => {
    const next = {};
    config.fields.filter(([name]) => name !== "password").forEach(([name, , type]) => {
      let value = row[name];
      if (Array.isArray(value)) value = value.map((item) => item?._id || item)[0] || "";
      else if (value && typeof value === "object") value = value._id;
      if (type === "date" && value) value = new Date(value).toISOString().slice(0, 10);
      if (type === "datetime-local" && value) { const date = new Date(value); value = new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
      next[name] = value ?? "";
    });
    if (module === "inventory") next.quantity = "";
    setEditingId(row._id); setForm(next); setError(""); setModal(true);
  };
  const handleSave = async (event) => {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    const payload = { ...form };
    config.fields.forEach(([name, , type]) => {
      if (type === "number" && (payload[name] === "" || payload[name] == null)) delete payload[name];
      else if (type === "number") payload[name] = Number(payload[name]);
      if (["select", "reference", "date", "datetime-local"].includes(type) && payload[name] === "") delete payload[name];
      if (type === "date" && payload[name]) payload[name] = new Date(`${payload[name]}T00:00:00`).toISOString();
      if (type === "datetime-local" && payload[name]) payload[name] = new Date(payload[name]).toISOString();
    });
    if (module === "employees" && user?.role !== "super_admin" && payload.role !== "employee") payload.role = "employee";
    try {
      if (editingId) await api.put(`/records/${config.resource}/${editingId}`, payload);
      else await api.post(`/records/${config.resource}`, payload);
      setModal(false); setEditingId(null); setNotice(editingId ? "Changes saved" : "Saved successfully"); await load();
    } catch (err) { setError(err.response?.data?.message || "Could not save this record"); }
    finally { setSaving(false); }
  };
  const handleCheckOut = async (recordId) => {
    setError(""); setNotice("");
    try { await api.post(`/records/attendance/${recordId}/checkout`); setNotice("Checked out successfully"); await load(pagination.page); }
    catch (err) { setError(err.response?.data?.message || "Could not check out"); }
  };
  const handleReleaseInvoice = async (recordId) => {
    setError(""); setNotice("");
    try { await api.post(`/records/invoices/${recordId}/release`); setNotice("Invoice released"); await load(pagination.page); }
    catch (err) { setError(err.response?.data?.message || "Could not release invoice"); }
  };
  const handleWorkflowAction = async (resource, recordId, action, body = {}) => {
    setError(""); setNotice("");
    try { await api.post(`/records/${resource}/${recordId}/${action}`, body); setNotice("Updated successfully"); await load(pagination.page); }
    catch (err) { setError(err.response?.data?.message || "Could not update this record"); }
  };
  const changeWorkStatus = async (row, status) => {
    setError(""); setNotice("");
    try { await api.put(`/records/work-orders/${row._id}`, { status }); setNotice("Work status updated"); await load(pagination.page); }
    catch (err) { setError(err.response?.data?.message || "Could not update work status"); }
  };
  const openImages = async (row) => {
    setImageOrder(row); setImages([]); setImageFiles([]); setImageCategory("after"); setImageLoading(true);
    try { const response = await api.get(`/work-images/${row._id}`); setImages(response.data.data || []); }
    catch (err) { setError(err.response?.data?.message || "Could not load work photos"); }
    finally { setImageLoading(false); }
  };
  const uploadImages = async (event) => {
    event.preventDefault();
    if (!imageFiles.length || !imageOrder) return;
    setImageLoading(true); setError("");
    const body = new FormData();
    body.append("category", imageCategory);
    imageFiles.forEach((file) => body.append("images", file));
    try { await api.post(`/work-images/${imageOrder._id}`, body, { headers: { "Content-Type": "multipart/form-data" } }); setImageFiles([]); const response = await api.get(`/work-images/${imageOrder._id}`); setImages(response.data.data || []); }
    catch (err) { setError(err.response?.data?.message || "Could not upload photos"); }
    finally { setImageLoading(false); }
  };
  const deleteImage = async (image) => {
    try { await api.delete(`/work-images/${imageOrder._id}/${image._id}`); setImages((items) => items.filter((item) => item._id !== image._id)); }
    catch (err) { setError(err.response?.data?.message || "Could not delete this image"); }
  };
  const handleDeactivate = async (recordId) => {
    if (!window.confirm("Deactivate this record?")) return;
    setError(""); setNotice("");
    try { await api.delete(`/records/${config.resource}/${recordId}`); setNotice("Record deactivated"); await load(pagination.page); }
    catch (err) { setError(err.response?.data?.message || "Could not deactivate this record"); }
  };
  const handleResetPassword = async (row) => {
    const password = window.prompt(`Enter a temporary password (at least 12 characters) for ${row.email}`);
    if (password === null) return;
    if (password.length < 12) { setError("Temporary password must contain at least 12 characters"); return; }
    setError(""); setNotice("");
    try { await api.patch(`/auth/users/${row._id}/password`, { password }); setNotice("Password reset; the employee must change it at next sign in"); }
    catch (err) { setError(err.response?.data?.message || "Could not reset this password"); }
  };

  if (!config) return <div className="module-page"><h2>Module unavailable</h2></div>;
  return <section className="module-page">
    <header className="module-heading"><div><span className="module-eyebrow">LIMELIGHT ERP / OPERATIONS</span><h2>{config.title}</h2><p>Manage records, search, and review recent activity.</p></div><div className="module-actions"><button className="module-button module-button-secondary" onClick={() => load()} disabled={loading}><RefreshCw size={16} /> Refresh</button>{canCreate && <button className="module-button module-button-primary" onClick={openCreate}><Plus size={17} /> Add {config.title.replace(/s$/, "")}</button>}</div></header>
    {notice && <div className="module-notice">{notice}</div>}
    {error && !modal && <div className="module-error"><AlertCircle size={17} /> {error}</div>}
    <div className="module-toolbar"><form onSubmit={(e) => { e.preventDefault(); load(); }}><Search size={17} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Search ${config.title.toLowerCase()}...`} /><button type="submit">Search</button></form><span>{pagination.total} records</span></div>
    <div className="module-table-wrap"><table className="module-table"><thead><tr>{config.columns.map(([, label]) => <th key={label}>{label}</th>)}{((employeeAttendanceAction || employeeWorkAction) || module === "invoices" || purchaseActions || ((module === "payroll" || module === "leave-requests") && !isEmployee) || canManage || canDeactivate) && <th>Action</th>}</tr></thead><tbody>
      {loading ? <tr><td colSpan={config.columns.length + (((employeeAttendanceAction || employeeWorkAction) || module === "invoices" || purchaseActions || ((module === "payroll" || module === "leave-requests") && !isEmployee) || canManage || canDeactivate) ? 1 : 0)} className="module-empty">Loading records…</td></tr> : rows.length === 0 ? <tr><td colSpan={config.columns.length + (((employeeAttendanceAction || employeeWorkAction) || module === "invoices" || purchaseActions || ((module === "payroll" || module === "leave-requests") && !isEmployee) || canManage || canDeactivate) ? 1 : 0)} className="module-empty">No records yet. Add your first record to get started.</td></tr> : rows.map((row) => <tr key={row._id}>{config.columns.map(([key]) => <td key={key}>{key === "imageAction" ? <button className="module-row-action" onClick={() => openImages(row)}>View / upload</button> : labelValue(row, key)}</td>)}{((employeeAttendanceAction || employeeWorkAction) || module === "invoices" || purchaseActions || ((module === "payroll" || module === "leave-requests") && !isEmployee) || canManage || canDeactivate) && <td><div className="module-inline-action">{employeeWorkAction && ["assigned", "pending"].includes(row.status) && <button className="module-row-action" onClick={() => changeWorkStatus(row, "in_progress")}>Start work</button>}{employeeWorkAction && row.status === "in_progress" && <><button className="module-row-action" onClick={() => changeWorkStatus(row, "under_verification")}>Submit proof</button><button className="module-row-action" onClick={() => changeWorkStatus(row, "on_hold")}>Hold</button></>}{employeeWorkAction && row.status === "on_hold" && <button className="module-row-action" onClick={() => changeWorkStatus(row, "in_progress")}>Resume</button>}{employeeWorkAction && ["completed", "under_verification"].includes(row.status) && <span>Awaiting review</span>}{isEmployee && module === "attendance" && (row.checkOut ? "Complete" : <button className="module-row-action" disabled={!row.checkIn} onClick={() => handleCheckOut(row._id)}>Check out</button>)}{purchaseActions && row.status === "draft" && <button className="module-row-action" onClick={() => handleWorkflowAction("purchases", row._id, "place")}>Place order</button>}{purchaseActions && row.status === "ordered" && <button className="module-row-action" onClick={() => handleWorkflowAction("purchases", row._id, "receive")}>Receive stock</button>}{module === "invoices" && row.status === "draft" && <button className="module-row-action" onClick={() => handleReleaseInvoice(row._id)}>Release bill</button>}{module === "payroll" && !isEmployee && row.status === "draft" && <button className="module-row-action" onClick={() => handleWorkflowAction("payroll", row._id, "approve")}>Approve</button>}{module === "payroll" && !isEmployee && row.status === "approved" && <><select aria-label="Payment method" value={payMethods[row._id] || ""} onChange={(event) => setPayMethods((items) => ({ ...items, [row._id]: event.target.value }))}><option value="">Method…</option>{["cash", "upi", "bank", "other"].map((method) => <option value={method} key={method}>{method}</option>)}</select><button className="module-row-action" disabled={!payMethods[row._id]} onClick={() => handleWorkflowAction("payroll", row._id, "pay", { method: payMethods[row._id] })}>Pay</button></>}{module === "leave-requests" && !isEmployee && row.status === "pending" && <><button className="module-row-action" onClick={() => handleWorkflowAction("leave-requests", row._id, "review", { status: "approved" })}>Approve</button><button className="module-row-action module-row-danger" onClick={() => handleWorkflowAction("leave-requests", row._id, "review", { status: "rejected" })}>Reject</button></>}{module === "employees" && user?.role === "super_admin" && <button className="module-row-action" onClick={() => handleResetPassword(row)}>Reset password</button>}{canManage && module !== "payroll" && module !== "leave-requests" && <button className="module-row-action" onClick={() => openEdit(row)}>Edit</button>}{canDeactivate && row.status !== "inactive" && <button className="module-row-action module-row-danger" onClick={() => handleDeactivate(row._id)}>Deactivate</button>}{canManage && module === "payroll" && row.status === "draft" && <button className="module-row-action" onClick={() => openEdit(row)}>Edit</button>}</div></td>}</tr>)}
    </tbody></table></div>
    <footer className="module-pagination"><span>Page {pagination.page} of {Math.max(pagination.pages, 1)}</span><div><button disabled={loading || pagination.page <= 1} onClick={() => load(pagination.page - 1)}>Previous</button><button disabled={loading || pagination.page >= pagination.pages} onClick={() => load(pagination.page + 1)}>Next</button></div></footer>
    {imageOrder && <div className="module-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setImageOrder(null); }}><section className="module-modal module-image-modal"><header><div><span className="module-eyebrow">WORK EVIDENCE</span><h3>{imageOrder.workOrderNo || imageOrder.projectName}</h3></div><button type="button" className="module-icon-button" onClick={() => setImageOrder(null)} aria-label="Close"><X size={19} /></button></header><form className="module-upload-form" onSubmit={uploadImages}><label className="module-field"><span>Image stage</span><select value={imageCategory} onChange={(event) => setImageCategory(event.target.value)}>{[["before", "Before work"], ["during", "During work"], ["after", "After work"], ["final_installation", "Final installation"], ["verification", "Verification proof"]].map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label><label className="module-field"><span>Select images (up to 10, 10 MB each)</span><input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(event) => setImageFiles(Array.from(event.target.files || []))} /></label><button className="module-button module-button-primary" disabled={imageLoading || !imageFiles.length}>{imageLoading ? "Working..." : `Upload ${imageFiles.length || ""} image${imageFiles.length === 1 ? "" : "s"}`}</button></form>{error && <div className="module-error"><AlertCircle size={17} /> {error}</div>}<div className="module-image-grid">{imageLoading && !images.length ? <p>Loading photos...</p> : images.map((image) => <article key={image._id}><a href={image.url} target="_blank" rel="noreferrer"><img src={image.url} alt={`${image.category} proof for ${imageOrder.projectName}`} /></a><div><span>{image.category.replaceAll("_", " ")}</span><small>{image.uploadedBy?.name || "Team member"} · {new Date(image.createdAt).toLocaleDateString("en-IN")}</small><button type="button" onClick={() => deleteImage(image)}>Delete</button></div></article>)}</div></section></div>}    {modal && <div className="module-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) { setModal(false); setEditingId(null); } }}><form className="module-modal" onSubmit={handleSave}><header><div><span className="module-eyebrow">{editingId ? "EDIT RECORD" : "NEW RECORD"}</span><h3>{editingId ? "Edit" : "Add"} {config.title.replace(/s$/, "")}</h3></div><button type="button" className="module-icon-button" onClick={() => { setModal(false); setEditingId(null); }} aria-label="Close"><X size={19} /></button></header><div className="module-form-grid">{config.fields.filter((field) => field[4] !== "create" || !editingId).filter((field) => field[4] !== "admin" || !isEmployee).map(([name, label, type, required, , options]) => <label className={type === "textarea" ? "module-field module-field-wide" : "module-field"} key={name}><span>{label}</span>{type === "select" ? <select required={required} value={form[name] ?? ""} onChange={(e) => setForm((old) => ({ ...old, [name]: e.target.value }))}>{!required && <option value="">Select…</option>}{options.map((option) => option === "reference" ? null : <option value={option} key={option}>{option.replaceAll("_", " ")}</option>)}</select> : type === "reference" ? <select required={required} value={form[name] ?? ""} onChange={(e) => setForm((old) => ({ ...old, [name]: e.target.value }))}><option value="">Select…</option>{(references[options] || []).map((row) => <option key={row._id} value={row._id}>{row.name || row.companyName || row.sku || row.projectName}</option>)}</select> : type === "textarea" ? <textarea required={required} rows="3" value={form[name] ?? ""} onChange={(e) => setForm((old) => ({ ...old, [name]: e.target.value }))} /> : <input type={type} required={required} min={type === "number" ? "0" : undefined} value={form[name] ?? ""} onChange={(e) => setForm((old) => ({ ...old, [name]: e.target.value }))} />}</label>)}</div>{error && <div className="module-error"><AlertCircle size={17} /> {error}</div>}<footer>{!editingId && <button type="button" className="module-button module-button-secondary" onClick={() => setModal(false)}>Cancel</button>}<button className="module-button module-button-primary" disabled={saving}>{saving ? "Saving..." : editingId ? "Save changes" : "Save record"}</button></footer></form></div>}
  </section>;
}
