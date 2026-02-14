import { useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Layout, Button, theme, Dropdown, Space, Avatar, Typography } from 'antd';
import { MenuUnfoldOutlined, MenuFoldOutlined, LogoutOutlined, UserOutlined, LogoutOutlined } from '@ant-design/icons';
import { useAuth } from './contexts/AuthContext';
import './App.css';
import Logo from './components/Logo';
import MenuList from './components/MenuList';
import Requests from './components/Requests';
import MargotDashboard from "./components/MargotDashboard";
import SubmittedRequests from "./components/SubmittedRequests";
import NewRequest from "./components/NewRequest";
import Login from './pages/Login';

const { Header, Sider, Content } = Layout;

const AppHeader = ({ collapsed, setCollapsed }) => {
    const { user, logout } = useAuth();
    const { token: { colorBgContainer } } = theme.useToken();
    //for sign out button
    const userMenuItems = [
      {
        key: '1',
        label: 'Sign Out',
        icon: <LogoutOutlined />,
        danger: true, // Makes the text red
        onClick: () => console.log("User logged out"),
      },
    ];

    return (
        <Header style={{
            padding: 0,
            background: '#020617', // Change this from colorBgContainer to your navy hex
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
        }}>
            <Button
                type='text'
                className="toggle"
                onClick={() => setCollapsed(!collapsed)}
                icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                style={{ color: 'white' }} // Ensure the toggle button is visible
            />
            {user && (
                <div style={{ paddingRight: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span style={{ fontSize: '0.85rem', color: '#94a3b8' }}>{user.email}</span>
                    <Button
                        type="text"
                        icon={<LogoutOutlined />}
                        onClick={logout}
                        style={{ color: '#94a3b8' }}
                    >
                        Logout
                    </Button>
                </div>
            )}
        </Header>
    );
};

const MainLayout = () => {
    const [collapsed, setCollapsed] = useState(false);

    return (
        <Layout style={{ minHeight: '100vh', backgroundColor: '#020617' }}>
            <Sider collapsed={collapsed} collapsible trigger={null} className="sidebar">
                <Logo collapsed={collapsed} />
                <MenuList />
            </Sider>
            {/* FIX: Add the background color to this inner Layout tag too */}
            <Layout style={{ backgroundColor: '#020617' }}>
                <AppHeader collapsed={collapsed} setCollapsed={setCollapsed} />
                <Content style={{
                    padding: '24px',
                    backgroundColor: '#020617', // Ensure the content wrapper is navy
                    minHeight: '280px'
                }}>
                    <Routes>
                        <Route path="/dashboard" element={<MargotDashboard />} />
                        <Route path="/submitted" element={<SubmittedRequests />} />
                        <Route path="/new-request" element={<NewRequest />} />
                        <Route path="/requests" element={<Requests />} />
                        <Route path="*" element={<Navigate to="/dashboard" replace />} />
                    </Routes>
                </Content>
            </Layout>
        </Layout>
    );
};

function App() {
    return (
        <Routes>
            <Route path="/" element={<Login />} />
            <Route path="/login" element={<Login />} />
            <Route path="/*" element={<MainLayout />} />
        </Routes>
    );
}

export default App;
