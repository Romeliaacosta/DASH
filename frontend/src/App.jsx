import { useState } from 'react';
import { Layout, Button, theme } from 'antd';
import './App.css';
import Logo from './components/Logo';
import MenuList from './components/MenuList';
import { MenuUnfoldOutlined, MenuFoldOutlined } from '@ant-design/icons';

const {Header, Sider} = Layout;
function App() {
  const[collapsed, setCollapsed] = useState(false)

  const {token: {colorBgContainer}, } = theme.useToken()
  return (
    <>
      {/*this is all code related to the sidebar
        other code can be found in MenuList.jsx*/}
      <Layout>
        <Sider collapsed={collapsed} collapsible trigger={null} className="sidebar">
          <Logo collapsed={collapsed} />
          <MenuList />
        </Sider>
        <Layout>
          <Header style={{padding: 0, background: colorBgContainer}}>
            <Button 
              type='text'
              className="toggle"
              onClick={()=> setCollapsed(!collapsed)}
              icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
            />
          </Header>
        </Layout>
      </Layout>
    </>
  )
}

export default App
