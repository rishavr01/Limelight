import React, { useCallback, useEffect, useState } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import { erpApi as api } from "../../services/api";
import "./ModulePage.css";

export default function AuditLogs() {
  const [rows, setRows] = useState([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async (nextPage = 1,signal) => {
    if(!signal){setLoading(true);setError("")}
    try { const response = await api.get("/records/audit-logs", { signal,params: { page: nextPage, limit: 50 } }); setRows(response.data.data || []); setPage(response.data.pagination?.page || 1); setPages(response.data.pagination?.pages || 1); }
    catch (err) { if(!signal?.aborted)setError(err.response?.data?.message || "Could not load audit logs"); }
    finally { if(!signal?.aborted)setLoading(false); }
  }, []);
  useEffect(() => { const controller=new AbortController(); Promise.resolve().then(()=>load(1,controller.signal));return ()=>controller.abort() }, [load]);
  return <section className="module-page"><header className="module-heading"><div><span className="module-eyebrow">SECURITY / AUDIT TRAIL</span><h2>Audit logs</h2><p>Review recent administrative and financial changes.</p></div><button className="module-button module-button-secondary" onClick={() => load(page)} disabled={loading}><RefreshCw size={16} /> Refresh</button></header>{error && <div className="module-error"><AlertCircle size={17} /> {error}</div>}<div className="module-table-wrap"><table className="module-table"><thead><tr><th>Time</th><th>User</th><th>Action</th><th>Module</th><th>Details</th><th>IP address</th></tr></thead><tbody>{loading ? <tr><td colSpan="6" className="module-empty">Loading audit history...</td></tr> : rows.length ? rows.map((row) => <tr key={row._id}><td>{new Date(row.createdAt).toLocaleString("en-IN")}</td><td>{row.user?.name || row.userName || "System"}</td><td>{row.action}</td><td>{row.module || "—"}</td><td>{row.details || "—"}</td><td>{row.ipAddress || "—"}</td></tr>) : <tr><td colSpan="6" className="module-empty">No audit events recorded yet.</td></tr>}</tbody></table></div><footer className="module-pagination"><span>Page {page} of {Math.max(pages, 1)}</span><div><button disabled={loading || page <= 1} onClick={() => load(page - 1)}>Previous</button><button disabled={loading || page >= pages} onClick={() => load(page + 1)}>Next</button></div></footer></section>;
}
