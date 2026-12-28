import React from "react";
import { Avatar, Badge, Button, DrawerBody, DrawerHeader, DrawerHeaderTitle, OverlayDrawer, Spinner, useRestoreFocusTarget } from "@fluentui/react-components";
import { CubeRegular, DismissRegular, DocumentCopyRegular, GridRegular, NavigationRegular, PaymentRegular, PeopleRegular } from "@fluentui/react-icons";
import { Link, NavLink, Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "./lib/auth";

const Dashboard = React.lazy(() => import("./pages/Dashboard"));
const Login = React.lazy(() => import("./pages/Login"));
const Register = React.lazy(() => import("./pages/Register"));
const ProjectDetail = React.lazy(() => import("./pages/ProjectDetail"));
const AdminTemplates = React.lazy(() => import("./pages/AdminTemplates"));
const AdminModels = React.lazy(() => import("./pages/AdminModels"));
const AdminUsers = React.lazy(() => import("./pages/AdminUsers"));
const ReportPreview = React.lazy(() => import("./pages/ReportPreview"));
const Pricing = React.lazy(() => import("./pages/Pricing"));

function PageLoading() {
  return <Spinner className="loading" label="正在加载…"/>;
}

function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return <PageLoading/>;
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return <Outlet/>;
}

function RequireAdmin() {
  const { user } = useAuth();
  if (!user || user.role !== "admin") {
    return <Navigate to="/" replace />;
  }
  return <Outlet/>;
}

const destinations = [
  ["/", "工作台", GridRegular],
  ["/pricing", "价格方案", PaymentRegular],
  ["/admin/templates", "模板管理", DocumentCopyRegular],
  ["/admin/models", "模型管理", CubeRegular],
  ["/admin/users", "用户管理", PeopleRegular]
] as const;

function Layout() {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const main = React.useRef<HTMLElement>(null);
  React.useEffect(() => {
    main.current?.focus({ preventScroll: true });
  }, [pathname]);
  const [compact, setCompact] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const navigation = (
    <nav className="app-nav" aria-label="主导航">
      {destinations.map(([to, label, Icon]) => {
        if (to.startsWith("/admin") && user?.role !== "admin") return null;
        const inWorkspace = to === "/" && /^\/(projects|reports)\//.test(pathname);
        return (
          <NavLink key={to} to={to} end title={label} aria-label={label}
            className={({ isActive }) => isActive || inWorkspace ? "active" : ""}
            onClick={() => setOpen(false)}>
            <Icon fontSize={20}/><span>{label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
  return (
    <div className={compact ? "app-shell compact" : "app-shell"}>
      <a href="#content" className="skip-link">跳到主要内容</a>
      <header className="app-header">
        <Button className="desktop-menu" appearance="subtle" icon={<NavigationRegular/>} onClick={() => setCompact(!compact)}
          aria-expanded={!compact} aria-label={compact ? "展开导航" : "收起导航"}/>
        <Button className="mobile-menu" appearance="subtle" icon={<NavigationRegular/>} onClick={() => setOpen(true)}
          aria-expanded={open} aria-label="打开导航"/>
        <Link className="brand" to="/"><img src="/mark.svg" alt="" width="30" height="30"/>QRAi</Link>
        <div className="app-user">
          {user ? <>
            <Badge color="brand" appearance="tint">{(user.plan ?? "free").toUpperCase()}</Badge>
            <Avatar name={user.email} size={28} color="brand" title={user.email}/>
            <span className="user-email" title={user.email}>{user.email}</span>
            <Button appearance="subtle" onClick={logout}>退出</Button>
          </> : <>
            <Link to="/login">登录</Link>
            <Link className="register-link" to="/register">免费注册</Link>
          </>}
        </div>
      </header>
      <aside className="side-nav">{navigation}</aside>
      <OverlayDrawer inertTrapFocus open={open} onOpenChange={(_, data) => setOpen(data.open)} size="small">
        <DrawerHeader>
          <DrawerHeaderTitle action={<Button appearance="subtle" aria-label="关闭导航" icon={<DismissRegular/>} onClick={() => setOpen(false)}/>}>QRAi</DrawerHeaderTitle>
        </DrawerHeader>
        <DrawerBody>{navigation}</DrawerBody>
      </OverlayDrawer>
      <main ref={main} className="app-main" id="content" tabIndex={-1}>
        <React.Suspense fallback={<PageLoading/>}>
          <Outlet/>
        </React.Suspense>
      </main>
    </div>
  );
}

export default function App() {
  // Keep Fluent focus restoration active while lazy routes replace modal triggers.
  const restoreFocus = useRestoreFocusTarget();
  return (
    <AuthProvider>
      <div {...restoreFocus} tabIndex={-1}>
        <React.Suspense fallback={<PageLoading/>}>
          <Routes>
            <Route path="/login" element={<Login/>}/>
            <Route path="/register" element={<Register/>}/>
            <Route element={<Layout/>}>
              <Route path="/" element={<Dashboard/>}/>
              <Route path="/pricing" element={<Pricing/>}/>
              <Route element={<RequireAuth/>}>
                <Route path="/projects/:id" element={<ProjectDetail/>}/>
                <Route path="/reports/:id" element={<ReportPreview/>}/>
                <Route element={<RequireAdmin/>}>
                  <Route path="/admin/templates" element={<AdminTemplates/>}/>
                  <Route path="/admin/models" element={<AdminModels/>}/>
                  <Route path="/admin/users" element={<AdminUsers/>}/>
                </Route>
              </Route>
            </Route>
          </Routes>
        </React.Suspense>
      </div>
    </AuthProvider>
  );
}
