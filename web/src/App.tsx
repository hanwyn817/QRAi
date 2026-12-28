import React from "react";
import { LayoutDashboard, CreditCard } from "lucide-react";
import { Link, NavLink, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "./lib/auth";
import Dashboard from "./pages/Dashboard";
import Login from "./pages/Login";
import Register from "./pages/Register";
import ProjectDetail from "./pages/ProjectDetail";
import AdminTemplates from "./pages/AdminTemplates";
import AdminModels from "./pages/AdminModels";
import AdminUsers from "./pages/AdminUsers";
import ReportPreview from "./pages/ReportPreview";
import Pricing from "./pages/Pricing";

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return <div className="loading">正在加载...</div>;
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return <>{children}</>;
}

function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  if (!user || user.role !== "admin") {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const plan = user?.plan ?? "free";
  return (
    <div className="app-shell">
      <header className="app-header">
        <Link className="brand" to="/">
          <img src="/mark.svg" alt="" width="36" height="36" />
          <span className="brand-mark">QRAi</span>
        </Link>
        <nav className="app-nav" aria-label="主导航">
          <NavLink to="/" end><LayoutDashboard size={17}/>工作台</NavLink>
          <NavLink to="/pricing"><CreditCard size={18}/>价格方案</NavLink>
          {user?.role === "admin" ? (
            <>
              <NavLink to="/admin/templates">模板管理</NavLink>
              <NavLink to="/admin/models">模型管理</NavLink>
              <NavLink to="/admin/users">用户管理</NavLink>
            </>
          ) : null}
        </nav>
        <div className="app-user">
          {user ? (
            <>
              <span className={`plan-badge plan-${plan}`}>{plan.toUpperCase()}</span>
              <span className="user-email">{user.email}</span>
              <button className="ghost" onClick={logout}>退出</button>
            </>
          ) : (
            <>
              <Link className="ghost" to="/login">登录</Link>
              <Link className="primary" to="/register">免费注册</Link>
            </>
          )}
        </div>
      </header>
      <main className="app-main">{children}</main>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route
          path="/"
          element={
            <Layout>
              <Dashboard />
            </Layout>
          }
        />
        <Route
          path="/projects/:id"
          element={
            <RequireAuth>
              <Layout>
                <ProjectDetail />
              </Layout>
            </RequireAuth>
          }
        />
        <Route
          path="/reports/:id"
          element={
            <RequireAuth>
              <Layout>
                <ReportPreview />
              </Layout>
            </RequireAuth>
          }
        />
        <Route
          path="/pricing"
          element={
            <Layout>
              <Pricing />
            </Layout>
          }
        />
        <Route
          path="/admin/templates"
          element={
            <RequireAuth>
              <RequireAdmin>
                <Layout>
                  <AdminTemplates />
                </Layout>
              </RequireAdmin>
            </RequireAuth>
          }
        />
        <Route
          path="/admin/models"
          element={
            <RequireAuth>
              <RequireAdmin>
                <Layout>
                  <AdminModels />
                </Layout>
              </RequireAdmin>
            </RequireAuth>
          }
        />
        <Route
          path="/admin/users"
          element={
            <RequireAuth>
              <RequireAdmin>
                <Layout>
                  <AdminUsers />
                </Layout>
              </RequireAdmin>
            </RequireAuth>
          }
        />
      </Routes>
    </AuthProvider>
  );
}
