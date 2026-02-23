import { useState } from 'react';
import { Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { Layout, Button, theme, Dropdown, Space, Avatar, Typography } from 'antd';
import { MenuUnfoldOutlined, MenuFoldOutlined, LogoutOutlined, UserOutlined } from '@ant-design/icons';
import { useAuth } from './contexts/AuthContext';
import './App.css';
import Logo from './components/Logo';
import MenuList from './components/MenuList';
import Requests from './components/Requests';
import MargotDashboard from "./components/MargotDashboard";
import NewRequest from "./NewRequest";
import Login from './components/Login';
import RequestDetails from './components/RequestDetails';

const { Header, Sider, Content } = Layout;

const AppHeader = ({ collapsed, setCollapsed }) => {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const { token } = theme.useToken();

    //logout logic
    const handleLogout = async () => {
      try{
        await logout();
        navigate('/login');
      } catch (error) {
        console.error("Failed to log out", error);
      }
    }

    //items for sign out button Dropdown menu
    const menuItems = [
      {
        key: '1',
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
            {/* if user exists, show email and sign out dropdown */}
            {user && (
                <Space size={12} style={{ paddingRight: 16 }}>
                    <Typography.Text type="secondary" style={{ fontSize: '0.85rem' }}>
                        {user.email}
                    </Typography.Text>
                    <Dropdown menu={{ items: menuItems }} placement="bottomRight">
                        <Avatar
                            style={{ cursor: 'pointer', backgroundColor: token.colorPrimary }}
                            icon={<UserOutlined />}
                        />
                    </Dropdown>
                </Space>
            )}
        </Header>
    );
};

const MainLayout = () => {
    const [collapsed, setCollapsed] = useState(false);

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
                        <Route path="/dashboard" element={<MargotDashboard />} />
                        <Route path="/new-request" element={<NewRequest />} />
                        <Route path="/requests" element={<Requests />} />
                        <Route path="*" element={<Navigate to="/dashboard" replace />} />
                        <Route path="/requests/:collection/:id" element={<RequestDetails />} />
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
