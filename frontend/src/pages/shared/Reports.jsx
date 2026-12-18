import React, { useMemo, useState } from "react";
import { Download, Printer, RefreshCw } from "lucide-react";
import { useAuth } from "../../context/session";
import { erpApi as api } from "../../services/api";
import "./ModulePage.css";

const reportOptions = {
  super_admin: [["attendance", "Attendance"], ["work-orders", "Work orders"], ["inventory", "Inventory"], ["cash-flow", "Cash flow"], ["payroll", "Payroll"], ["invoices", "Invoices"]],
  office_admin: [["attendance", "Attendance"], ["work-orders", "Work orders"], ["payroll", "Payroll"], ["invoices", "Invoices"]],
  godown_admin: [["attendance", "Attendance"], ["inventory", "Inventory"], ["cash-flow", "Cash flow"]],
  employee: [["attendance", "My attendance"], ["work-orders", "My work"], ["payroll", "My payroll"]]
};

const csvCell = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;

export default function Reports() {
  const { user } = useAuth();
  const [kind, setKind] = useState("attendance");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const options = reportOptions[user?.role] || reportOptions.employee;
  const columns = useMemo(() => rows.length ? Object.keys(rows[0]) : [], [rows]);
  const load = async (event) => {
    event?.preventDefault(); setLoading(true); setError("");
    try { const response = await api.get("/reports", { params: { kind, from: from || undefined, to: to || undefined } }); setRows(response.data.data || []); setSummary(response.data.summary || {}); }
    catch (err) { setError(err.response?.data?.message || "Could not load this report"); }
    finally { setLoading(false); }
  };
  const downloadCsv = () => {
    const content = [columns.map(csvCell).join(","), ...rows.map((row) => columns.map((column) => csvCell(row[column])).join(","))].join("\r\n");
    const blob = new Blob(["\uFEFF", content], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob); const anchor = document.createElement("a"); anchor.href = url; anchor.download = `limelight-${kind}-${new Date().toISOString().slice(0, 10)}.csv`; anchor.click(); URL.revokeObjectURL(url);
  };
  return <section className="module-page"><header className="module-heading"><div><span className="module-eyebrow">LIMELIGHT ERP / ANALYTICS</span><h2>Reports</h2><p>Filter operational records and export the results.</p></div><div className="module-actions"><button className="module-button module-button-secondary" onClick={() => window.print()} disabled={!rows.length}><Printer size={16} /> Print / PDF</button><button className="module-button module-button-secondary" onClick={downloadCsv} disabled={!rows.length}><Download size={16} /> Excel CSV</button></div></header>
    <form className="report-filters" onSubmit={load}><label>Report<select value={kind} onChange={(event) => setKind(event.target.value)}>{options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>From<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label><label>To<input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label><button className="module-button module-button-primary" disabled={loading}><RefreshCw size={16} /> {loading ? "Loading..." : "Generate"}</button></form>
    {error && <div className="module-error">{error}</div>}{Object.keys(summary).length > 0 && <div className="report-summary">{Object.entries(summary).map(([name, value]) => <article key={name}><span>{name.replaceAll(/([A-Z])/g, " $1")}</span><strong>{name.toLowerCase().includes("value") || name.toLowerCase().includes("income") || name.toLowerCase().includes("expense") || name.toLowerCase().includes("collected") || name.toLowerCase().includes("outstanding") || name.toLowerCase().includes("invoiced") ? `₹${Number(value).toLocaleString("en-IN")}` : Number(value).toLocaleString("en-IN")}</strong></article>)}</div>}
    <div className="module-table-wrap"><table className="module-table"><thead><tr>{columns.map((column) => <th key={column}>{column.replaceAll(/([A-Z])/g, " $1")}</th>)}</tr></thead><tbody>{loading ? <tr><td colSpan={Math.max(columns.length, 1)} className="module-empty">Loading report...</td></tr> : rows.length ? rows.map((row, index) => <tr key={`${index}-${row._id || row.invoiceNumber || row.workOrderNo || "record"}`}>{columns.map((column) => <td key={column}>{row[column] instanceof Object && row[column] !== null ? JSON.stringify(row[column]) : row[column] == null ? "—" : String(row[column])}</td>)}</tr>) : <tr><td colSpan={Math.max(columns.length, 1)} className="module-empty">Choose a report and generate it to view results.</td></tr>}</tbody></table></div>
    <p className="report-count">Showing {rows.length} records{rows.length === 5000 ? " (maximum; narrow the date range for more precise results)" : ""}.</p>
  </section>;
}
