//this page is for the sidebar
import { Menu } from 'antd';
import { HomeOutlined, BookOutlined, DollarOutlined, PaperClipOutlined, TeamOutlined } from '@ant-design/icons';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useThemeMode } from '../contexts/ThemeContext';
import { roleConfig } from '../config/roleConfig';

const MenuList = () => {
    const location = useLocation();
    const selectedKeys = [location.pathname];
    const { role } = useAuth();
    const { isDark } = useThemeMode();

    //pull the allowed routes and management items for this role
    const allowedRoutes = roleConfig[role]?.allowedRoutes ?? [];
    const managementItems = roleConfig[role]?.managementItems ?? [];

    //dashboard is always visible
    const items = [
        {
            key: '/dashboard',
            icon: <HomeOutlined />,
            label: <Link to="/dashboard">Dashboard</Link>,
        },
    ];

    //only show Requests if this role can access it
    if (allowedRoutes.includes('/requests')) {
        items.push({
            key: '/requests',
            icon: <BookOutlined />,
            label: <Link to="/requests">Requests</Link>,
        });
    }

    //only show Financial submenu if this role has access to /financial
    if (allowedRoutes.includes('/financial')) {
        items.push({
            key: 'financial',
            icon: <DollarOutlined />,
            label: 'Financial',
            children: [
                { key: '/requests/reconcilliation', label: <Link to="/requests/reconcilliation">Reconciliation</Link> },
                { key: '/requests/purchase_order', label: <Link to="/requests/purchase_order">Purchase Orders</Link> },
                { key: '/requests/reimbursement', label: <Link to="/requests/reimbursement">Reimbursements</Link> },
                { key: '/requests/voucher', label: <Link to="/requests/voucher">Vouchers</Link> },
                { key: '/requests/stipend', label: <Link to="/requests/stipend">Stipends</Link> },
                { key: '/requests/transfer', label: <Link to="/requests/transfer">Transfers</Link> },
                { key: '/requests/snoa', label: <Link to="/requests/snoa">SNOAs</Link> },
            ],
        });
    }

    //administrative submenu is visible to everyone who can access requests
    if (allowedRoutes.includes('/requests')) {
        items.push({
            key: 'administrative',
            icon: <PaperClipOutlined />,
            label: 'Administrative',
            children: [
                { key: 'appointments', label: <Link to="/requests/appointment">Appointments</Link>},
                { key: 'offer-letters', label: <Link to="/requests/offer_letter">Offer Letters</Link> },
                { key: '/requests/travel_authorization', label: <Link to="/requests/travel_authorization">Travel Authorization</Link> },
            ],
        });
    }

    //management submenu only for admin
    if (managementItems.length > 0) {
        const mgtChildren = [];
        if (managementItems.includes('users')) {
            mgtChildren.push({ key: '/users', label: <Link to="/users">Users</Link> });
        }
        if (managementItems.includes('schedules')) {
            mgtChildren.push({ key: 'schedules', label: 'Schedules' });
        }
        if (managementItems.includes('inventory')) {
            mgtChildren.push({ key: '/inventory', label: <Link to="/inventory">Inventory</Link> });
        }
        if (managementItems.includes('new hire progress')) {
            mgtChildren.push({ key: '/newhireprogress', label: <Link to="/newhireprogress">New Hire Progress</Link> });
        }
        if (managementItems.includes('reconciliation')) {
            mgtChildren.push({ key: '/reconciliation', label: <Link to="/reconciliation">Reconciliation</Link> });
        }
            if (managementItems.includes('accounts')) {
        mgtChildren.push({ key: '/accounts', label: <Link to="/accounts">Accounts</Link> });
        }
        if (managementItems.includes('audit log')) {
            mgtChildren.push({ key: '/audit-log', label: <Link to="/audit-log">Audit Log</Link> });
        }

        if (mgtChildren.length > 0) {
            items.push({
                key: 'management',
                icon: <TeamOutlined />,
                label: 'Management',
                children: mgtChildren,
            });
        }
    }

    return (
        <Menu
            theme={isDark ? 'dark' : 'light'}
            selectedKeys={selectedKeys}
            mode="inline"
            className="menu-bar"
            items={items} //this is what Ant Design v5 expects
            style={isDark ? {} : { background: '#ffffff' }}
        />
    );
}

export default MenuList;
