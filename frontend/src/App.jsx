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
    // Inside your App() function return:
<Layout style={{ minHeight: '100vh', backgroundColor: '#020617' }}>
  <Sider collapsed={collapsed} collapsible trigger={null} className="sidebar">
    <Logo collapsed={collapsed} />
    <MenuList />
  </Sider>
  {/* FIX: Add the background color to this inner Layout tag too */}
  <Layout style={{ backgroundColor: '#020617' }}> 
    <Header style={{ 
      padding: 0, 
      background: '#020617', // Change this from colorBgContainer to your navy hex
      display: 'flex',
      alignItems: 'center'
    }}>
      <Button 
        type='text'
        className="toggle"
        onClick={() => setCollapsed(!collapsed)}
        icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
        style={{ color: 'white' }} // Ensure the toggle button is visible
      />
    </Header>
    <Content style={{ 
      padding: '24px', 
      backgroundColor: '#020617', // Ensure the content wrapper is navy
      minHeight: '280px' 
    }}>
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

