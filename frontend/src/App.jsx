import { useState } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { Layout, Button, theme } from 'antd';
import './App.css';
import Logo from './components/Logo';
import MenuList from './components/MenuList';
import Requests from './components/Requests'; 
import { MenuUnfoldOutlined, MenuFoldOutlined } from '@ant-design/icons';

const { Header, Sider, Content } = Layout;

function App() {
  const [collapsed, setCollapsed] = useState(false);
  const { token: { colorBgContainer } } = theme.useToken();

  return (
    <Router> {/* Router must wrap the whole Layout */}
      <Layout>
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
          <Content>
            <Routes>
              <Route path="/requests" element={<Requests />} />
              <Route path="/" element={<div>Welcome to DASH!</div>} />
            </Routes>
          </Content>
          
        </Layout>
      </Layout>
    </Router>
  );
}

export default App;