import React, { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck, RefreshCw } from "lucide-react";
import { io } from "socket.io-client";
import { useNavigate } from "react-router-dom";
import { erpApi as api } from "../../services/api";
import { useAuth } from "../../context/session";
import "./ModulePage.css";

export default function Notifications() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { const response = await api.get("/notifications", { params: { limit: 100 } }); setRows(response.data.data || []); setUnread(response.data.unread || 0); }
    catch (err) { setError(err.response?.data?.message || "Could not load notifications"); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { const timer=setTimeout(load,0);return ()=>clearTimeout(timer); }, [load]);
  useEffect(() => {
    const token = localStorage.getItem("limelight_token");
    if (!token) return undefined;
    const origin = api.defaults.baseURL.replace(/\/api\/?$/, "");
    const socket = io(origin || window.location.origin, { auth: { token }, transports: ["websocket", "polling"] });
    socket.on("notification:new", (notification) => {
      if (String(notification.user) !== String(user?.id || user?._id)) return;
      setRows((current) => [notification, ...current.filter((item) => item._id !== notification._id)].slice(0, 100));
      setUnread((count) => count + 1);
    });
    return () => socket.disconnect();
  }, [user?.id, user?._id]);
  const markRead = async (item) => {
    if (item.readAt) { if (item.link) navigate(item.link); return; }
    try { await api.patch(`/notifications/${item._id}/read`); setRows((current) => current.map((row) => row._id === item._id ? { ...row, readAt: new Date().toISOString() } : row)); setUnread((count) => Math.max(0, count - 1)); if (item.link) navigate(item.link); }
    catch (err) { setError(err.response?.data?.message || "Could not update notification"); }
  };
  const markAllRead = async () => {
    try { await api.post("/notifications/read-all"); setRows((current) => current.map((row) => ({ ...row, readAt: row.readAt || new Date().toISOString() }))); setUnread(0); }
    catch (err) { setError(err.response?.data?.message || "Could not update notifications"); }
  };
  return <section className="module-page"><header className="module-heading"><div><span className="module-eyebrow">LIMELIGHT ERP / ALERTS</span><h2>Notifications</h2><p>{unread} unread notification{unread === 1 ? "" : "s"}</p></div><div className="module-actions"><button className="module-button module-button-secondary" onClick={load} disabled={loading}><RefreshCw size={16} /> Refresh</button><button className="module-button module-button-secondary" onClick={markAllRead} disabled={!unread}><CheckCheck size={16} /> Mark all read</button></div></header>{error && <div className="module-error">{error}</div>}<div className="notification-list">{loading ? <div className="module-empty">Loading notifications...</div> : rows.length ? rows.map((item) => <button className={`notification-item ${item.readAt ? "is-read" : "is-unread"}`} key={item._id} onClick={() => markRead(item)}><span className="notification-icon"><Bell size={17} /></span><span className="notification-copy"><strong>{item.title}</strong><span>{item.message}</span><small>{new Date(item.createdAt).toLocaleString("en-IN")}</small></span>{!item.readAt && <i aria-label="Unread" />}</button>) : <div className="module-empty notification-empty">You’re all caught up.</div>}</div></section>;
}
