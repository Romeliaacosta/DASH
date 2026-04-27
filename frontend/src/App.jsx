import { useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Layout, Spin, Modal } from 'antd';
import { useAuth } from './contexts/AuthContext';
import './App.css';
import AIChat from './pages/AIChat';
import Logo from './components/Logo';
import MenuList from './components/MenuList';
import AppHeader from './components/AppHeader';
import Requests from './pages/Requests';
import Dashboard from "./pages/Dashboard";
import NewRequest from "./pages/NewRequest";
import Login from './pages/Login';
import Users from './pages/Users';
import NewHireProgress from './pages/NewHireProgress';
import Inventory from './pages/Inventory';
import Accounts from './pages/Accounts';
import AuditLog from './pages/AuditLog';
import useSessionTimeout from './hooks/useSessionTimeout';
import RequestDetailsPage from './pages/RequestDetailsPage';
import { getAllowedRoles } from './config/roleConfig';
import { useThemeMode } from './contexts/ThemeContext';
import Reconciliation from './pages/Reconciliation';

const { Sider, Content } = Layout;

// Generic route guard — redirects to /dashboard if the user's role isn't in the allowed list.
// Derive the roles array from roleConfig via getAllowedRoles() so guards stay in sync with the config.
const RoleRoute = ({ children, roles }) => {
    const { role } = useAuth();
    if (!roles.includes(role)) return <Navigate to="/dashboard" replace />;
    return children;
};

const MainLayout = () => {
    const { user } = useAuth();
    const [collapsed, setCollapsed] = useState(false);
    const { showWarning, secondsLeft, dismissWarning, handleLogout } = useSessionTimeout();
    const { isDark } = useThemeMode();

    if (!user) {
        return <Navigate to="/login" replace />;
    }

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

            {/* Session timeout warning — shown 1 minute before auto-logout */}
            <Modal
                title="Session Expiring"
                open={showWarning}
                onOk={dismissWarning}
                onCancel={handleLogout}
                okText="Stay Logged In"
                cancelText="Log Out"
                closable={false}
                mask={{ closable: false }}
            >
                <p>Your session will expire in <strong>{secondsLeft}</strong> seconds due to inactivity.</p>
                <p>Click "Stay Logged In" to continue, or you will be logged out automatically.</p>
            </Modal>
        </Layout>
    );
};

function App() {
    const { loading } = useAuth();

    // Wait for Firebase auth + Firestore role check before rendering routes
    if (loading) {
        return (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh' }}>
                <Spin size="large" />
            </div>
        );
    }

    return (
        <Routes>
            <Route path="/" element={<Login />} />
            <Route path="/login" element={<Login />} />
            <Route path="/*" element={<MainLayout />} />
        </Routes>
    );
}

export default App;
