
import React, { useEffect, useState } from "react";
import {
  Users, Building2, ClipboardList, Package,
  Truck, Wallet, CreditCard, RefreshCw, AlertCircle,
  CalendarCheck, FileText, MapPinned, Store, Banknote, Boxes, ShoppingCart
} from "lucide-react";
import { erpApi as api } from "../../services/api";
import "./Dashboard.css";

const dashboardConfig = {
  super_admin: {
    title: "Business Overview",
    subtitle: "Complete overview of your business operations.",
    modules: [
      ["Employees", "employees", Users],
      ["Projects","projects",Building2],["Website enquiries","enquiries",FileText],
      ["Clients", "clients", Building2],
      ["Work Orders", "work-orders", ClipboardList],
      ["Inventory", "inventory", Package],
      ["Suppliers", "suppliers", Truck],
      ["Purchases", "purchases", ShoppingCart],
      ["Stock Movements", "stock-transactions", Boxes],
      ["Cash Flow", "cash-transactions", Banknote],
      ["Invoices", "invoices", FileText],
      ["Payroll", "payroll", Wallet],
      ["Payments", "payments", CreditCard],
      ["Locations", "locations", MapPinned],
      ["Outlets", "outlets", Store],
    ],
  },
  office_admin: {
    title: "Office Overview",
    subtitle: "Monitor office operations and project activities.",
    modules: [
      ["Employees", "employees", Users],
      ["Projects","projects",Building2],["Website enquiries","enquiries",FileText],
      ["Clients", "clients", Building2],
      ["Work Orders", "work-orders", ClipboardList],
      ["Payroll", "payroll", Wallet],
      ["Attendance", "attendance", CalendarCheck],
      ["Invoices", "invoices", FileText],
      ["Payments", "payments", CreditCard],
    ],
  },
  godown_admin: {
    title: "Godown Overview",
    subtitle: "Monitor stock, suppliers and purchase operations.",
    modules: [
      ["Godown Employees", "employees", Users],
      ["Attendance", "attendance", CalendarCheck],
      ["Inventory", "inventory", Package],
      ["Suppliers", "suppliers", Truck],
      ["Purchases", "purchases", ShoppingCart],
      ["Stock Movements", "stock-transactions", Boxes],
      ["Cash Flow", "cash-transactions", Banknote],
    ],
  },
  employee: {
    title: "My Overview",
    subtitle: "Review your attendance, assigned jobs and pay records.",
    modules: [
      ["Assigned Work", "work-orders", ClipboardList],
      ["Attendance", "attendance", CalendarCheck],
      ["Payroll", "payroll", Wallet],
      ["Leave Requests", "leave-requests", FileText],
    ],
  },
};

export default function Dashboard({ mode = "super_admin" }) {
  const [stats, setStats] = useState([]);
  const [recentOrders, setRecentOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const config = dashboardConfig[mode] || dashboardConfig.super_admin;

  const loadDashboard = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("/records/dashboard/stats");
      const result = response.data.data || {};

      setStats(result.counts || []);
      setRecentOrders(result.recentWorkOrders || []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to load dashboard data. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer=setTimeout(loadDashboard,0);return ()=>clearTimeout(timer);
  }, []);

  const getCount = (module) => {
    const item = stats.find((stat) => stat.module === module);
    return item ? item.total : 0;
  };

  return (
    <div className="dashboard-page">
      <div className="dashboard-heading">
        <div>
          <span className="dashboard-eyebrow">LIMELIGHT ERP / OVERVIEW</span>
          <h2>{config.title}</h2>
          <p>{config.subtitle}</p>
        </div>

        <button
          className="dashboard-refresh"
          onClick={loadDashboard}
          disabled={loading}
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="dashboard-error">
          <AlertCircle size={18} />
          <span>{error}</span>
          <button onClick={loadDashboard}>Retry</button>
        </div>
      )}

      <div className="dashboard-stats-grid">
        {[...config.modules,...stats.filter(s=>s.label).map(s=>[s.label,s.module,MapPinned])].map(([label, module, Icon]) => (
          <a href={"/"+(module==="leave-requests"?"leave":module==="stock-transactions"?"stock-movements":module==="cash-transactions"?"cash-flow":module)} className="dashboard-stat-card" key={module}>
            <div className="dashboard-stat-top">
              <span>{label}</span>
              <div className="dashboard-stat-icon">
                <Icon size={20} />
              </div>
            </div>

            <strong className="dashboard-stat-value">
              {loading ? "—" : getCount(module).toLocaleString("en-IN")}
            </strong>

            <span className="dashboard-stat-caption">
              Total {label.toLowerCase()} records
            </span>
          </a>
        ))}
      </div>

      <section className="dashboard-section">
        <div className="dashboard-section-heading">
          <div>
            <h3>Recent Work Orders</h3>
            <p>Latest work orders recorded in the system</p>
          </div>
        </div>

        {loading ? (
          <div className="dashboard-empty">Loading work orders...</div>
        ) : recentOrders.length === 0 ? (
          <div className="dashboard-empty">
            No work orders have been created yet.
          </div>
        ) : (
          <div className="dashboard-table-wrap">
            <table className="dashboard-table">
              <thead>
                <tr>
                  <th>Work Order</th>
                  <th>Status</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {recentOrders.map((order) => (
                  <tr key={order._id}>
                    <td>
                      <strong>{order.projectName} · {order.outlet?.name||order.workOrderNo}</strong>
                    </td>
                    <td>
                      <span className={`dashboard-status ${order.status}`}>
                        {order.status || "active"}
                      </span>
                    </td>
                    <td>
                      {order.createdAt
                        ? new Date(order.createdAt).toLocaleDateString("en-IN")
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
