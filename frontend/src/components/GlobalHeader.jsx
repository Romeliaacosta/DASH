//this page is for the persistent sign out button on each page
import React from 'react';
import { Layout, Dropdown, Space, Avatar, Typography } from 'antd';
import { UserOutlined, LogoutOutlined } from '@ant-design/icons';

const { Header } = Layout;

const GlobalHeader = ({ username, onLogout }) => {
    const items = [
        {
            key: 'logout',
            label: 'Sign Out',
            icon: <LogoutOutlined/>,
            onClick: onLogout,
        },
    ];
}

return (
    <Header>
        <div>MyApp</div>
        <Dropdown menu={{items}} placement="bottomRight" arrow>
            <Space style={{cursor:'pointer'}}>
                <Avatar icon={<UserOutlined/>}/>
                <Text>{username}</Text>
            </Space>
        </Dropdown>
    </Header>
)

export default GlobalHeader