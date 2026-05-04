import { Layout, Button, theme, Dropdown, Space, Avatar, Typography, Badge, Switch, Grid, notification } from 'antd';
import { MenuUnfoldOutlined, MenuFoldOutlined, LogoutOutlined, UserOutlined, BellOutlined, SettingOutlined, SunOutlined, MoonOutlined, ClockCircleOutlined, RightOutlined } from '@ant-design/icons';
import AskDotButton from './AskDotButton';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useThemeMode } from '../contexts/ThemeContext';
import { useEffect, useState } from 'react';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db } from '../config/firebaseConfig';

const { Header } = Layout;

const roleLabelMap = {
    superuser: 'Super User',
    admin: 'Administrator',
    front_desk: 'Front Desk',
    faculty: 'Faculty',
    new_hire: 'New Hire',
};

const TRACKED_ROLES = ['superuser', 'admin', 'front_desk', 'faculty'];

const AppHeader = ({ collapsed, setCollapsed }) => {
    const { user, logout, role, userProfile } = useAuth();
    const navigate = useNavigate();
    const { token } = theme.useToken();
    const { isDark, toggleTheme } = useThemeMode();
    const screens = Grid.useBreakpoint();

    //notification counting
    const [notificationCount, setNotificationCount] = useState(0);
    const [hasOverdue, setHasOverdue] = useState(false);

    // reset notification state when role is not tracked
    useEffect(() => {
        if (!TRACKED_ROLES.includes(role)) {
            setNotificationCount(0);
            setHasOverdue(false);
        }
    }, [role]);

    useEffect(() => {
        if(!user?.uid || !role || !TRACKED_ROLES.includes(role)) return;

        let q;

        if(role === 'superuser' || role === 'admin'){
            //superusers and admins see everything
            q = query(
                collection(db, "requests"),
                where("status", "in", ["submitted", "under_review", "pending_info"])
            );
        } else if(role === 'front_desk'){
            //front desk will see items assigned to them that arent finished
            q = query(
                collection(db, "requests"),
                where("assignee", "==", user.uid),
                where("status", "in", ["submitted", "under_review", "updated_by_requester"])
            );
        } else if(role === 'faculty'){
            //faculty users only see notifications for their own requests like when an admin has acted on them (approved or rejected or pending info)
            q = query(
                collection(db, "requests"),
                where("requester", "==", user.uid),
                where("status", "in", ["approved", "rejected", "pending_info" ])
            )
        }

      const unsubscribe = onSnapshot(q, (snapshot) => {
        const now = new Date();

        //check for overdue tasks
        const overdue = snapshot.docs.some(d => {
            const data = d.data();
            //ensure dueDate exists and is a Firestore Timestamp before calling .toDate()
            return data.dueDate && typeof data.dueDate.toDate === 'function' && data.dueDate.toDate() < now;
        });

        setHasOverdue(overdue);

        //show notification popup if count increased
        if (snapshot.size > notificationCount && notificationCount !== 0) {
            notification.info({
                message: 'New Task Assigned',
                description: `You have ${snapshot.size} items requiring your attention.`,
                placement: 'topRight',
            });
        }

        //update the badge count
        setNotificationCount(snapshot.size);
    }, (error) => {
        console.error("Firestore Subscription Error:", error);
    });

        return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- notificationCount is read inside snapshot callback; adding it would cause infinite re-subscriptions
    }, [user?.uid, role]);

    //notification dropdown logic
    const getNotificationMenu = () => {
        if (role === 'superuser' || role === 'admin') {
            return {
                items: [
                    { 
                        key: 'all-pending', 
                        label: 'View All Pending', 
                        onClick: () => navigate('/requests?filter=pending') 
                    },
                    { 
                        key: 'overdue', 
                        label: <Typography.Text type="danger">View Overdue Tasks</Typography.Text>, 
                        onClick: () => navigate('/requests?filter=overdue') 
                    },
                    { type: 'divider' },
                    { 
                        key: 'all', 
                        label: 'Go to Requests Page', 
                        icon: <RightOutlined />, 
                        onClick: () => navigate('/requests') 
                    },
                ]
            };
        }
        //default menu for other roles
        return {
            items: [{
                key: 'view',
                label: role === 'faculty' ? 'View My Updates' : 'View My Notifications',
                onClick: () => {
                    const filter = (role === 'faculty' || role === 'front_desk') 
                        ? 'actionRequired' 
                        : 'assignedMe';
                    
                    navigate(`/requests?filter=${filter}`);
                }
            }]
        };
    };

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

    //sign out button Dropdown menu
    const userMenuItems = [
      {
        key: 'logout',
        label: 'Sign Out',
        icon: <LogoutOutlined />,
        danger: true, //makes the text red
        onClick: handleLogout,
      },
    ];

    return (
        <Header style={{ padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: token.colorBgContainer, ...(isDark ? {} : { borderBottom: '1px solid #e5e7eb' }) }}>
            <Button
                type='text'
                onClick={() => setCollapsed(!collapsed)}
                icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
            />
            
            {user && (
                <Space size={16} style={{ paddingRight: 24 }}>
                    <Switch
                        checked={isDark}
                        onChange={toggleTheme}
                        checkedChildren={<MoonOutlined />}
                        unCheckedChildren={<SunOutlined />}
                    />
                    <AskDotButton isDark={isDark} onClick={() => navigate('/ai-chat')} />
                    
                    {/* BELL DROPDOWN */}
                    <Dropdown menu={getNotificationMenu()} trigger={['click']} placement="bottomRight">
                        <Badge count={notificationCount} status={hasOverdue ? "error" : "processing"}>
                            <BellOutlined style={{ fontSize: 18, color: token.colorText, cursor: 'pointer' }} />
                        </Badge>
                    </Dropdown>

                    <Dropdown menu={{ items: userMenuItems }} trigger={['click']}>
                        <Space style={{ cursor: 'pointer' }} size={10}>
                            <Avatar style={{ background: 'linear-gradient(135deg, #6366f1, #8b5cf6)', fontWeight: 600 }}>
                                {initials}
                            </Avatar>
                            {/* Hide name + role label below md so they don't wrap when the header gets squeezed. Still accessible via the dropdown menu. */}
                            {screens.md && (
                                <div style={{ lineHeight: 1.3 }}>
                                    <Typography.Text style={{ fontSize: 13, display: 'block', color: token.colorText, whiteSpace: 'nowrap' }}>{displayName}</Typography.Text>
                                    <Typography.Text type="secondary" style={{ fontSize: 11, whiteSpace: 'nowrap' }}>{roleLabel}</Typography.Text>
                                </div>
                            )}
                        </Space>
                    </Dropdown>
                </Space>
            )}
        </Header>
    );
};

export default AppHeader;
