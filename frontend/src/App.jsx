import React, { Suspense } from "react";
import "./AppLayout.css";
import "./introduction.css";
import "./agency.css";
import { pages } from "./storeContent";
import { Store } from "./Store";
const Admin = React.lazy(() => import("./WebsiteAdmin").then(m => ({ default: m.Admin })));
const Enquiries = React.lazy(() => import("./WebsiteAdmin").then(m => ({ default: m.Enquiries })));
import { Navigate, Outlet, Route, Routes } from "react-router-dom";

import { useAuth } from "./context/session";

// Authentication
import Login from "./assets/pages/Login";

// Layout
import DashboardLayout from "./layouts/DashboardLayout";

// Role-based dashboards
const Field = React.lazy(() => import("./Field"));
const ModulePage = React.lazy(() => import("./pages/shared/ModulePage"));
const SuperAdminDashboard = React.lazy(() => import("./pages/superadmin/SuperAdminDashboard"));
const OfficeDashboard = React.lazy(() => import("./pages/office/OfficeDashboard"));
const GodownDashboard = React.lazy(() => import("./pages/godown/GodownDashboard"));
const EmployeeDashboard = React.lazy(() => import("./pages/employee/EmployeeDashboard"));
const Employees = React.lazy(() => import("./pages/shared/Employees"));
const Attendance = React.lazy(() => import("./pages/shared/Attendance"));
const Clients = React.lazy(() => import("./pages/shared/Clients"));
const WorkOrders = React.lazy(() => import("./pages/shared/WorkOrders"));
const Inventory = React.lazy(() => import("./pages/shared/Inventory"));
const Suppliers = React.lazy(() => import("./pages/shared/Suppliers"));
const StockTransactions = React.lazy(() => import("./pages/shared/StockTransactions"));
const CashTransactions = React.lazy(() => import("./pages/shared/CashTransactions"));
const Invoices = React.lazy(() => import("./pages/shared/Invoices"));
const Payments = React.lazy(() => import("./pages/shared/Payments"));
const Locations = React.lazy(() => import("./pages/shared/Locations"));
const Outlets = React.lazy(() => import("./pages/shared/Outlets"));
const Payroll = React.lazy(() => import("./pages/shared/Payroll"));
const LeaveRequests = React.lazy(() => import("./pages/shared/LeaveRequests"));
const AuditLogs = React.lazy(() => import("./pages/shared/AuditLogs"));
const Notifications = React.lazy(() => import("./pages/shared/Notifications"));
const Reports = React.lazy(() => import("./pages/shared/Reports"));
const Purchases = React.lazy(() => import("./pages/shared/Purchases"));

// Loading screen
function LoadingScreen() {
  return (
    <div className="loading-screen" aria-label="Loading website">
      <div className="loading-content">
        <div className="loading-architecture" aria-hidden="true"><span/><span/><span/><i/></div>
        <h2>LIMELIGHT</h2>
      </div>
    </div>
  );
}

// Protected route
function ProtectedRoute() {
  const { user, loading, websiteLoading } = useAuth();

  if (loading || websiteLoading) {
    return <LoadingScreen />;
  }

  if (!user || !["super_admin", "office_admin", "godown_admin", "employee"].includes(user.role)) {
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
  const { user } = useAuth();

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
  const { websiteUser, loading, websiteLoading } = useAuth();

  if (loading || websiteLoading) {
    return <LoadingScreen />;
  }

  return (
    <Suspense fallback={<LoadingScreen />}><Routes>
      {["/", ...Object.keys(pages),"/pages/:slug"].map((path) => (
        <Route key={path} path={path} element={<Store />} />
      ))}
      <Route path="/services/:slug" element={<Store />} />
      <Route path="/portfolio/:slug" element={<Store />} />
      <Route
        path="/store-admin/login"
        element={<Navigate to="/login?portal=website" replace />}
      />
      <Route
        path="/store-admin"
        element={
          websiteUser?.role === "website_admin" ? (
            <Admin />
          ) : (
            <Navigate to="/login?portal=website" replace />
          )
        }
      />

      <Route
        path="/login"
        element={<Login />}
      />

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

      </Route>
      <Route path="*" element={<Store />} />
    </Routes></Suspense>
  );
}
