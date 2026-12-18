import React from "react";
import "./AppLayout.css";
import "./agency.css";
import Field from "./Field";
import { Store, Admin, Enquiries } from "./Store";
import ModulePage from "./pages/shared/ModulePage";
import { Navigate, Outlet, Route, Routes } from "react-router-dom";

import { useAuth } from "./context/session";

// Authentication
import Login from "./assets/pages/Login";

// Layout
import DashboardLayout from "./layouts/DashboardLayout";

// Role-based dashboards
import SuperAdminDashboard from "./pages/superadmin/SuperAdminDashboard";
import OfficeDashboard from "./pages/office/OfficeDashboard";
import GodownDashboard from "./pages/godown/GodownDashboard";
import EmployeeDashboard from "./pages/employee/EmployeeDashboard";
import Employees from "./pages/shared/Employees";
import Attendance from "./pages/shared/Attendance";
import Clients from "./pages/shared/Clients";
import WorkOrders from "./pages/shared/WorkOrders";
import Inventory from "./pages/shared/Inventory";
import Suppliers from "./pages/shared/Suppliers";
import StockTransactions from "./pages/shared/StockTransactions";
import CashTransactions from "./pages/shared/CashTransactions";
import Invoices from "./pages/shared/Invoices";
import Payments from "./pages/shared/Payments";
import Locations from "./pages/shared/Locations";
import Outlets from "./pages/shared/Outlets";
import Payroll from "./pages/shared/Payroll";
import LeaveRequests from "./pages/shared/LeaveRequests";
import AuditLogs from "./pages/shared/AuditLogs";
import Notifications from "./pages/shared/Notifications";
import Reports from "./pages/shared/Reports";
import Purchases from "./pages/shared/Purchases";

// Loading screen
function LoadingScreen() {
  return (
    <div className="loading-screen">
      <div className="loading-content">
        <div className="loading-spinner"></div>
        <h2>LIMELIGHT ERP</h2>
        <p>Loading your workspace...</p>
      </div>
    </div>
  );
}

// Protected route
function ProtectedRoute() {
  const { user, websiteUser, loading, websiteLoading } = useAuth();

  if (loading || websiteLoading) {
    return <LoadingScreen />;
  }

  const portalUser = user || websiteUser;
  if (portalUser?.role === "website_admin") return <Navigate to="/store-admin" replace />;
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <DashboardLayout>
      <Outlet />
    </DashboardLayout>
  );
}

// Role-based dashboard
function RoleDashboard() {
  const { user, websiteUser } = useAuth();

  const portalUser = user || websiteUser;
  if (portalUser?.role === "website_admin") return <Navigate to="/store-admin" replace />;
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  switch (user.role) {
    case "super_admin":
      return <SuperAdminDashboard />;

    case "office_admin":
      return <OfficeDashboard />;

    case "godown_admin":
      return <GodownDashboard />;

    case "employee":
      return <EmployeeDashboard />;

    default:
      return (
        <div className="invalid-role">
          <h2>Access Restricted</h2>
          <p>Your account role is not recognised. Please contact your system administrator.</p>
        </div>
      );
  }
}

// Main application
export default function App() {
  const { user, websiteUser, loading, websiteLoading } = useAuth();

  if (loading || websiteLoading) {
    return <LoadingScreen />;
  }

  return (
    <Routes>
      {["/", "/about", "/services", "/portfolio", "/contact", "/request-quote"].map((path) => (
        <Route key={path} path={path} element={<Store />} />
      ))}
      <Route
        path="/store-admin/login"
        element={
          (["super_admin", "website_admin"].includes(user?.role) ||
            ["super_admin", "website_admin"].includes(websiteUser?.role)) ? (
            <Navigate to="/store-admin" />
          ) : (
            <Login website />
          )
        }
      />
      <Route
        path="/store-admin"
        element={
          (["super_admin", "website_admin"].includes(user?.role) ||
            ["super_admin", "website_admin"].includes(websiteUser?.role)) ? (
            <Admin />
          ) : (
            <Navigate to="/store-admin/login" />
          )
        }
      />

      <Route path="/login" element={user ? <Navigate to="/erp" replace /> : <Login />} />

      {/* Protected ERP workspace */}
      <Route element={<ProtectedRoute />}>
        {/* Automatic dashboard based on logged-in role */}
        <Route path="/erp" element={<RoleDashboard />} />

        <Route path="/projects" element={<ModulePage module="projects" />} />
        <Route path="/recce" element={<Field />} />
        <Route path="/enquiries" element={<Enquiries />} />
        <Route path="/employees" element={<Employees />} />
        <Route path="/attendance" element={<Attendance />} />
        <Route path="/clients" element={<Clients />} />
        <Route path="/work-orders" element={<WorkOrders />} />
        <Route path="/inventory" element={<Inventory />} />
        <Route path="/suppliers" element={<Suppliers />} />
        <Route path="/stock-movements" element={<StockTransactions />} />
        <Route path="/cash-flow" element={<CashTransactions />} />
        <Route path="/purchases" element={<Purchases />} />
        <Route path="/invoices" element={<Invoices />} />
        <Route path="/payments" element={<Payments />} />
        <Route path="/locations" element={<Locations />} />
        <Route path="/outlets" element={<Outlets />} />
        <Route path="/payroll" element={<Payroll />} />
        <Route path="/leave" element={<LeaveRequests />} />
        <Route path="/audit-logs" element={<AuditLogs />} />
        <Route path="/notifications" element={<Notifications />} />
        <Route path="/reports" element={<Reports />} />

        {/* Unknown routes */}
        <Route path="*" element={<Navigate to="/erp" replace />} />
      </Route>
    </Routes>
  );
}
