import { useState } from 'react';
import { Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { Layout, Button, theme, Dropdown, Space, Avatar, Typography, Badge, Spin, Modal } from 'antd';
import { MenuUnfoldOutlined, MenuFoldOutlined, LogoutOutlined, UserOutlined, BellOutlined, SettingOutlined } from '@ant-design/icons';
import { useAuth } from './contexts/AuthContext';
import './App.css';
import Logo from './components/Logo';
import MenuList from './components/MenuList';
import Requests from './pages/Requests';
import Dashboard from './pages/Dashboard';
import NewRequest from './pages/NewRequest';
import Login from './pages/Login';
import Users from './pages/Users';
import Inventory from './pages/Inventory';
import useSessionTimeout from './hooks/useSessionTimeout';
import RequestDetailsPage from './pages/RequestDetailsPage';
import { getAllowedRoles } from './config/roleConfig';

const { Sider, Content, Header } = Layout;

const roleLabelMap = {
    admin: 'Administrator',
    front_desk: 'Front Desk',
    faculty: 'Faculty',
    new_hire: 'New Hire',
};

// Only allows admin users to access wrapped routes
const AdminRoute = ({ children }) => {
    const { role } = useAuth();
    if (role !== 'admin') return <Navigate to="/dashboard" replace />;
    return children;
};

const AppHeader = ({ collapsed, setCollapsed }) => {
    const { user, logout, role, userProfile } = useAuth();
    const navigate = useNavigate();
    const { token } = theme.useToken();

    // Build display values from Firestore profile, with fallbacks
    const firstName = userProfile?.firstName || user?.displayName?.split(' ')[0] || '';
    const lastName = userProfile?.lastName || user?.displayName?.split(' ').slice(1).join(' ') || '';
    const displayName = firstName && lastName
        ? `${firstName} ${lastName}`
        : user?.email?.split('@')[0] || 'User';
    const initials = firstName && lastName
        ? `${firstName[0]}${lastName[0]}`.toUpperCase()
        : (user?.email?.[0] || 'U').toUpperCase();
    const roleLabel = roleLabelMap[role] || 'User';

    //logout logic
    const handleLogout = async () => {
      try {
        await logout();
        navigate('/login');
      } catch (error) {
        console.error("Failed to log out", error);
      }
    };

    //items for sign out button Dropdown menu
    const menuItems = [
      {
        key: 'profile',
        label: 'View Profile',
        icon: <UserOutlined />,
      },
      {
        key: 'settings',
        label: 'Settings',
        icon: <SettingOutlined />,
      },
      { type: 'divider' },
      {
        key: 'logout',
        label: 'Sign Out',
        icon: <LogoutOutlined />,
        danger: true, //makes the text red
        onClick: handleLogout,
      },
    ];

    return (
        <Header style={{ padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Button
                type='text'
                className="toggle"
                onClick={() => setCollapsed(!collapsed)}
                icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
            />
            {/* if user exists, show user info and sign out dropdown */}
            {user && (
                <Space size={16} style={{ paddingRight: 24 }}>
                    <Badge count={4} size="small">
                        <BellOutlined style={{ fontSize: 18, color: token.colorText, cursor: 'pointer' }} />
                    </Badge>
                    <Dropdown menu={{ items: menuItems }} placement="bottomRight" trigger={['click']}>
                        <Space style={{ cursor: 'pointer' }} size={10}>
                            <Avatar
                                style={{
                                    background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                                    fontWeight: 600,
                                    fontSize: 14,
                                }}
                            >
                                {initials}
                            </Avatar>
                            <div style={{ lineHeight: 1.3 }}>
                                <Typography.Text style={{ fontSize: 13, display: 'block', color: token.colorText }}>
                                    {displayName}
                                </Typography.Text>
                                <Typography.Text type="secondary" style={{ fontSize: 11, display: 'block' }}>
                                    {roleLabel}
                                </Typography.Text>
                            </div>
                        </Space>
                    </Dropdown>
                </Space>
            )}
        </Header>
    );
};

const MainLayout = () => {
  const [collapsed, setCollapsed] = useState(false);
  const { showWarning, secondsLeft, dismissWarning, handleLogout } = useSessionTimeout();

    return (
        <Layout style={{ minHeight: '100vh' }}>
            <Sider collapsed={collapsed} collapsible trigger={null} className="sidebar">
                <Logo collapsed={collapsed} />
                <MenuList />
            </Sider>
            <Layout>
                <AppHeader collapsed={collapsed} setCollapsed={setCollapsed} />
                <Content style={{ padding: '24px', minHeight: '280px' }}>
                    <Routes>
                        <Route path="/dashboard" element={<Dashboard />} />
                        <Route path="/new-request" element={<NewRequest />} />
                        <Route path="/requests/:requestId" element={<RequestDetailsPage />} />
                        <Route path="/requests" element={<Requests />} />
                        <Route path="/users" element={<AdminRoute><Users /></AdminRoute>} />
                         <Route path="/inventory" element={<Inventory />} />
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
                maskClosable={false}
            >
                <p>Your session will expire in <strong>{secondsLeft}</strong> seconds due to inactivity.</p>
                <p>Click "Stay Logged In" to continue, or you will be logged out automatically.</p>
            </Modal>
        </Layout>
    );
};


function App() {
  const { loading } = useAuth();

  if (loading) {
    return (
      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          minHeight: '100vh',
        }}
      >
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

