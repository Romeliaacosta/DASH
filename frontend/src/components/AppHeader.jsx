import { Layout, Button, theme, Dropdown, Space, Avatar, Typography, Badge, Switch } from 'antd';
import { MenuUnfoldOutlined, MenuFoldOutlined, LogoutOutlined, UserOutlined, BellOutlined, SettingOutlined, SunOutlined, MoonOutlined, RobotOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useThemeMode } from '../contexts/ThemeContext';

const { Header } = Layout;

const roleLabelMap = {
    admin: 'Administrator',
    front_desk: 'Front Desk',
    faculty: 'Faculty',
    new_hire: 'New Hire',
};

const AppHeader = ({ collapsed, setCollapsed }) => {
    const { user, logout, role, userProfile } = useAuth();
    const navigate = useNavigate();
    const { token } = theme.useToken();
    const { isDark, toggleTheme } = useThemeMode();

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
        <Header style={{ padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: token.colorBgContainer }}>
            <Button
                type='text'
                className="toggle"
                onClick={() => setCollapsed(!collapsed)}
                icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
            />
            {/* if user exists, show user info and sign out dropdown */}
            {user && (
                <Space size={16} style={{ paddingRight: 24 }}>
                    <Switch
                        checked={isDark}
                        onChange={toggleTheme}
                        checkedChildren={<MoonOutlined />}
                        unCheckedChildren={<SunOutlined />}
                    />
                    <Button type="text" icon={<RobotOutlined />} onClick={() => navigate('/ai-chat')} />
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

export default AppHeader;
