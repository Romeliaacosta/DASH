import { useState } from "react";
import { Routes, Route, Navigate, Outlet } from "react-router-dom";
import { Layout, Spin, Modal } from "antd";
import { useAuth } from "./contexts/AuthContext";
import "./App.css";
import AIChat from "./pages/AIChat";
import Logo from "./components/Logo";
import MenuList from "./components/MenuList";
import AppHeader from "./components/AppHeader";
import Requests from "./pages/Requests";
import Dashboard from "./pages/Dashboard";
import NewRequest from "./pages/NewRequest";
import Login from './pages/Login';
import Users from './pages/Users';
import NewHireProgress from './pages/NewHireProgress';
import Accounts from './pages/Accounts';
import AuditLog from './pages/AuditLog';
import useSessionTimeout from './hooks/useSessionTimeout';
import RequestDetailsPage from './pages/RequestDetailsPage';
import Inventory from './pages/Inventory';
import { getAllowedRoles } from './config/roleConfig';
import { useThemeMode } from './contexts/ThemeContext';
import Reconciliation from './pages/Reconciliation';

const { Sider, Content } = Layout;

const FullPageSpinner = () => (
  <div
    style={{
      display: "flex",
      justifyContent: "center",
      alignItems: "center",
      minHeight: "100vh",
    }}
  >
    <Spin size="large" />
  </div>
);

const ProtectedRoute = () => {
  const { user, loading } = useAuth();

  if (loading) {
    return <FullPageSpinner />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
};

const PublicRoute = ({ children }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return <FullPageSpinner />;
  }

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
};

const RoleRoute = ({ children, roles = [] }) => {
  const { user, role, loading } = useAuth();

  if (loading) {
    return <FullPageSpinner />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!Array.isArray(roles) || roles.length === 0) {
    return <Navigate to="/dashboard" replace />;
  }

  if (!role || !roles.includes(role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
};

const MainLayout = () => {
  const [collapsed, setCollapsed] = useState(false);
  const { showWarning, secondsLeft, dismissWarning, handleLogout } =
    useSessionTimeout();
  const { isDark } = useThemeMode();
  const { user } = useAuth();

<<<<<<< HEAD
  return (
    <Layout style={{ minHeight: "100vh" }}>
      <Sider
        collapsed={collapsed}
        collapsible
        trigger={null}
        className="sidebar"
        width={220}
        theme={isDark ? "dark" : "light"}
      >
        <Logo collapsed={collapsed} isDark={isDark} />
        <MenuList />
      </Sider>
=======
    return (
        <Layout style={{ minHeight: '100vh' }}>
            <Sider collapsed={collapsed} collapsible trigger={null} className="sidebar" width={220} theme={isDark ? 'dark' : 'light'} style={isDark ? {} : { background: '#ffffff', borderRight: '1px solid #e5e7eb' }}>
                <Logo collapsed={collapsed} isDark={isDark} />
                <MenuList />
            </Sider>
            <Layout>
                <AppHeader collapsed={collapsed} setCollapsed={setCollapsed} />
                <Content style={{ padding: '24px', minHeight: '280px' }}>
                    <Routes>
                        <Route path="/dashboard" element={<Dashboard />} />
                        <Route path="/new-request" element={<RoleRoute roles={getAllowedRoles('/new-request')}><NewRequest /></RoleRoute>}/>
                        <Route path="/requests/detail/:requestId" element={<RoleRoute roles={getAllowedRoles('/requests')}><RequestDetailsPage /></RoleRoute>}/>
                        <Route path="/requests/:type" element={<RoleRoute roles={getAllowedRoles('/requests')}><Requests /></RoleRoute>} />
                        <Route path="/requests" element={<RoleRoute roles={getAllowedRoles('/requests')}><Requests /></RoleRoute>} />
                        <Route path="/users" element={<RoleRoute roles={getAllowedRoles('/users')}><Users /></RoleRoute>} />
                        <Route path="/newhireprogress" element={<RoleRoute roles={getAllowedRoles('/newhireprogress')}><NewHireProgress /></RoleRoute>} />
                        <Route path="/audit-log" element={<RoleRoute roles={getAllowedRoles('/audit-log')}><AuditLog /></RoleRoute>} />
                        <Route path="/ai-chat" element={<AIChat />} />
                        <Route path="/reconciliation" element={<RoleRoute roles={getAllowedRoles('/reconciliation')}><Reconciliation /></RoleRoute>} />
                        <Route path="/accounts" element={<RoleRoute roles={getAllowedRoles('/accounts')}><Accounts /></RoleRoute>} />
                        <Route path="/inventory" element={<RoleRoute roles={getAllowedRoles('/inventory')}><Inventory /></RoleRoute>} />
                        <Route path="*" element={<Navigate to="/dashboard" replace />} />
                    </Routes>
                </Content>
            </Layout>
>>>>>>> ec5782a1889004ac7929b01b7107166797aabb32

      <Layout>
        <AppHeader collapsed={collapsed} setCollapsed={setCollapsed} />

        <Content style={{ padding: "24px", minHeight: "280px" }}>
          <Routes>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/new-request" element={<NewRequest />} />
            <Route
              path="/requests/detail/:requestId"
              element={<RequestDetailsPage />}
            />
            <Route path="/requests/:type" element={<Requests />} />
            <Route path="/requests" element={<Requests />} />
            <Route
              path="/users"
              element={
                <RoleRoute roles={getAllowedRoles("/users")}>
                  <Users />
                </RoleRoute>
              }
            />
            <Route path="/ai-chat" element={<AIChat />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </Content>
      </Layout>

      <Modal
        title="Session Expiring"
        open={showWarning}
        onOk={dismissWarning}
        onCancel={handleLogout}
        okText="Stay Logged In"
        cancelText="Log Out"
        closable={false}
        maskClosable={false}
      >
        <p>
          Your session will expire in <strong>{secondsLeft}</strong> seconds due
          to inactivity.
        </p>
        <p>
          Click "Stay Logged In" to continue, or you will be logged out
          automatically.
        </p>
      </Modal>
    </Layout>
  );
};

function App() {
  return (
    <Routes>
      <Route
        path="/"
        element={
          <PublicRoute>
            <Login />
          </PublicRoute>
        }
      />
      <Route
        path="/login"
        element={
          <PublicRoute>
            <Login />
          </PublicRoute>
        }
      />

      <Route element={<ProtectedRoute />}>
        <Route path="/*" element={<MainLayout />} />
      </Route>
    </Routes>
  );
}

export default App;
