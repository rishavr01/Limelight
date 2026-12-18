
import React, { useState } from "react";
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard, Users, ClipboardList, Building2, MapPin,
  Package, Truck, ShieldCheck, Menu, X,
  LogOut, ChevronDown, ClipboardCheck, BriefcaseBusiness, Boxes, Banknote, FileText, CreditCard, Bell, BarChart3, ShoppingCart
} from "lucide-react";
import { useAuth } from "../context/session";
import { erpApi as api } from "../services/api";
import "./DashboardLayout.css";

const navigation = [
  {
    title: "MAIN MENU",
    items: [
      { label: "Overview", path: "/erp", icon: LayoutDashboard },
      { label: "Employees", path: "/employees", icon: Users, roles: ["super_admin", "office_admin", "godown_admin"] },
      { label: "Attendance", path: "/attendance", icon: ClipboardCheck },
      { label: "Work Orders", path: "/work-orders", icon: ClipboardList },
      {label:"Projects",path:"/projects",icon:BriefcaseBusiness,roles:["super_admin","office_admin"]},
      {label:"Recce",path:"/recce",icon:MapPin,roles:["super_admin","office_admin","employee"]},
      {label:"Website enquiries",path:"/enquiries",icon:FileText,roles:["super_admin","office_admin"]},
      {label:"Website management",path:"/store-admin",icon:LayoutDashboard,roles:["super_admin"]},
      { label: "Clients", path: "/clients", icon: Building2, roles: ["super_admin", "office_admin"] },
      { label: "Locations", path: "/locations", icon: MapPin, roles: ["super_admin", "office_admin"] },
      { label: "Outlets", path: "/outlets", icon: Building2, roles: ["super_admin", "office_admin"] },
      { label: "Invoices", path: "/invoices", icon: FileText, roles: ["super_admin", "office_admin"] },
      { label: "Payments", path: "/payments", icon: CreditCard, roles: ["super_admin", "office_admin"] },
      { label: "Payroll", path: "/payroll", icon: CreditCard, roles: ["super_admin", "office_admin", "employee"] },
      { label: "Leave", path: "/leave", icon: ClipboardCheck, roles: ["super_admin", "office_admin", "employee"] },
      { label: "Audit Logs", path: "/audit-logs", icon: ShieldCheck, roles: ["super_admin"] },
      { label: "Notifications", path: "/notifications", icon: Bell },
      { label: "Reports", path: "/reports", icon: BarChart3 },
    ],
  },
  {
    title: "OPERATIONS",
    items: [
      { label: "Inventory", path: "/inventory", icon: Package, roles: ["super_admin", "godown_admin"] },
      { label: "Stock Movements", path: "/stock-movements", icon: Boxes, roles: ["super_admin", "godown_admin"] },
      { label: "Purchases", path: "/purchases", icon: ShoppingCart, roles: ["super_admin", "godown_admin"] },
      { label: "Suppliers", path: "/suppliers", icon: Truck, roles: ["super_admin", "godown_admin"] },
      { label: "Cash Flow", path: "/cash-flow", icon: Banknote, roles: ["super_admin", "godown_admin"] },
    ],
  },
];

const pageNames = {
  "/erp": "Overview",
  "/projects":"Projects", "/enquiries":"Website enquiries", "/recce":"Recce / Site Measurement",
  "/employees": "Employees",
  "/attendance": "Attendance",
  "/work-orders": "Work Orders",
  "/clients": "Clients",
  "/stock-movements": "Stock Movements",
  "/purchases": "Purchases",
  "/cash-flow": "Cash Flow",
  "/inventory": "Inventory",
  "/suppliers": "Suppliers",
  "/invoices": "Invoices",
  "/payments": "Payments",
  "/locations": "Locations",
  "/outlets": "Outlets",
  "/payroll": "Payroll",
  "/leave": "Leave Requests",
  "/audit-logs": "Audit Logs",
  "/notifications": "Notifications",
  "/reports": "Reports",
};

export default function DashboardLayout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [passwordError, setPasswordError] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const currentPath = location.pathname.replace(/\/$/, "").toLowerCase();
  const currentPage = pageNames[currentPath] || "Overview";

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const handleChangePassword = async (event) => {
    event.preventDefault(); setPasswordError("");
    if (passwordForm.newPassword !== passwordForm.confirmPassword) { setPasswordError("New passwords do not match"); return; }
    setPasswordSaving(true);
    try {
      await api.post("/auth/change-password", { currentPassword: passwordForm.currentPassword, newPassword: passwordForm.newPassword });
      logout(); navigate("/login", { replace: true });
    } catch (error) { setPasswordError(error.response?.data?.message || "Could not change password"); }
    finally { setPasswordSaving(false); }
  };

  const displayName = user?.name || "Team Member";
  const role = (user?.role || "employee").replaceAll("_", " ");



  const currentItem = navigation.flatMap(group => group.items).find(item => item.path === currentPath);
  if (currentItem?.roles && !currentItem.roles.includes(user?.role)) return <Navigate to="/erp" replace />;

  return (
    <div className="erp-layout">
      {sidebarOpen && (
        <div
          className="sidebar-overlay"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside className={`erp-sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
        <div className="sidebar-brand">
          <div className="sidebar-brand-mark">L</div>
          <div className="sidebar-brand-text">
            <h2>LIMELIGHT</h2>
            <span>ENTERPRISE ERP</span>
          </div>
          <button
            className="sidebar-close"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X size={20} />
          </button>
        </div>

        <div className="sidebar-company">
          <div className="company-icon">
            <BriefcaseBusiness size={17} />
          </div>
          <div>
            <strong>Limelight Network</strong>
            <span>Business Workspace</span>
          </div>
        </div>

        <nav className="sidebar-navigation">
          {navigation.map((group) => {
            const visibleItems = group.items.filter((item) => !item.roles || item.roles.includes(user?.role));
            if (!visibleItems.length) return null;
            return <div className="nav-group" key={group.title}>
              <p className="nav-group-title">{group.title}</p>

              {visibleItems.map((item) => {
                const Icon = item.icon;

                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    end={item.path === "/erp"}
                    onClick={() => setSidebarOpen(false)}
                    className={({ isActive }) =>
                      `nav-link ${isActive ? "active" : ""}`
                    }
                  >
                    <Icon size={18} strokeWidth={1.8} />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>;
          })}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-security">
            <ShieldCheck size={17} />
            <div>
              <strong>Secure Workspace</strong>
              <span>Authorised access only</span>
            </div>
          </div>
          <div className="sidebar-version">LIMELIGHT ERP · Version 1.0</div>
        </div>
      </aside>

      <div className="erp-main">
        <header className="erp-header">
          <div className="header-left">
            <button
              className="mobile-menu-button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sidebar"
            >
              <Menu size={22} />
            </button>

            <div className="header-page-info">
              <span>WORKSPACE / MANAGEMENT</span>
              <h1>{currentPage}</h1>
            </div>
          </div>

          <div className="header-right">
            <div className="profile-wrapper">
              <button
                className="profile-button"
                onClick={() => setProfileOpen(!profileOpen)}
              >
                <div className="profile-avatar">
                  {displayName.charAt(0).toUpperCase()}
                </div>
                <div className="profile-info">
                  <strong>{displayName}</strong>
                  <span>{role}</span>
                </div>
                <ChevronDown size={16} />
              </button>

              {profileOpen && (
                <div className="profile-dropdown">
                  <div className="profile-dropdown-heading">
                    <strong>{displayName}</strong>
                    <span>{user?.email || ""}</span>
                  </div>
                  <button onClick={() => { setProfileOpen(false); setPasswordError(""); setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" }); setPasswordOpen(true); }}>
                    Change password
                  </button>
                  <button onClick={handleLogout}>
                    <LogOut size={16} />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="erp-content">
          {children || <Outlet />}
        </main>
      </div>
      {(passwordOpen||user?.isFirstLogin) && <div className="password-modal-backdrop" onMouseDown={(event) => { if (!user?.isFirstLogin && event.target === event.currentTarget) setPasswordOpen(false); }}><form className="password-modal" onSubmit={handleChangePassword}><h2>Change password</h2><p>Use at least 12 characters. You must sign in again after saving.</p>{[["currentPassword", "Current password"], ["newPassword", "New password"], ["confirmPassword", "Confirm new password"]].map(([name, label]) => <label key={name}>{label}<input type={showPassword ? "text" : "password"} autoComplete={name === "currentPassword" ? "current-password" : "new-password"} minLength={name === "currentPassword" ? undefined : 12} required value={passwordForm[name]} onChange={(event) => setPasswordForm((form) => ({ ...form, [name]: event.target.value }))} /><button type="button" className="password-eye" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? "🙈" : "👁"}</button></label>)}{passwordError && <div className="password-modal-error">{passwordError}</div>}<footer>{!user?.isFirstLogin && <button type="button" className="password-cancel" onClick={() => setPasswordOpen(false)}>Cancel</button>}<button type="submit" className="password-save" disabled={passwordSaving}>{passwordSaving ? "Saving..." : "Update password"}</button></footer></form></div>}
    </div>
  );
}
