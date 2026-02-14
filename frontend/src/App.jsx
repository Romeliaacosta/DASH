import { useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Layout, Button, theme, Dropdown, Space, Avatar, Typography } from 'antd';
import { MenuUnfoldOutlined, MenuFoldOutlined, LogoutOutlined, UserOutlined } from '@ant-design/icons';
import './App.css';
import Logo from './components/Logo';
import MenuList from './components/MenuList';
import Requests from './components/Requests'; 
import MargotDashboard from "./components/MargotDashboard";
import SubmittedRequests from "./components/SubmittedRequests";
import NewRequest from "./components/NewRequest";

const { Header, Sider, Content } = Layout;

function App() {
  //for sidebar
  const [collapsed, setCollapsed] = useState(false);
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
    //sidebar logic
    <Layout style={{ minHeight: '100vh', backgroundColor: '#020617' }}>
      <Sider collapsed={collapsed} collapsible trigger={null} className="sidebar">
        <Logo collapsed={collapsed} />
        <MenuList />
      </Sider>
      <Layout style={{ backgroundColor: '#020617' }}> 
        <Header style={{padding: "0 24px 0 0", background: '#020617', display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
          <Button 
            type='text'
            className="toggle"
            onClick={() => setCollapsed(!collapsed)}
            icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
            style={{ color: 'white' }}
          />
          {/*sign out button*/}
          <Dropdown menu={{ items: userMenuItems }} placement="bottomRight">
            <Space style={{ cursor: 'pointer' }}>
              <Avatar icon={<UserOutlined />} style={{ backgroundColor: '#1890ff' }} />
              <Typography.Text style={{ color: 'white' }}>Margot</Typography.Text>
            </Space>
          </Dropdown>
        
        </Header>
        <Content style={{padding: '24px', backgroundColor: '#020617', minHeight: '280px'}}>
          {/* routing logic */}
          <Routes>
            <Route path="/" element={<MargotDashboard />} />
            <Route path="/submitted" element={<SubmittedRequests />} />
            <Route path="/new-request" element={<NewRequest />} />
            <Route path="/requests" element={<Requests />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Content>
      </Layout>
    </Layout>
  );
}

export default App;

