import { useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Layout, Button, theme } from 'antd';
import { MenuUnfoldOutlined, MenuFoldOutlined } from '@ant-design/icons';
import './App.css';
import Logo from './components/Logo';
import MenuList from './components/MenuList';
import Requests from './components/Requests'; 
import MargotDashboard from "./components/MargotDashboard";
import SubmittedRequests from "./components/SubmittedRequests";
import NewRequest from "./components/NewRequest";

const { Header, Sider, Content } = Layout;

function App() {
  const [collapsed, setCollapsed] = useState(false);
  const { token: { colorBgContainer } } = theme.useToken();

  return (
    // REMOVED <Router> FROM HERE
    <Layout style={{ minHeight: '100vh' }}>
      <Sider collapsed={collapsed} collapsible trigger={null} className="sidebar">
        <Logo collapsed={collapsed} />
        <MenuList />
      </Sider>
      <Layout>
        <Header style={{ padding: 0, background: colorBgContainer }}>
          <Button 
            type='text'
            className="toggle"
            onClick={() => setCollapsed(!collapsed)}
            icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
          />
        </Header>
        {/*Routing the pages */}
        <Content style={{ padding: '24px' }}>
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
    // REMOVED </Router> FROM HERE
  );
}

export default App;

