// this page is for the sidebar
import { Menu } from 'antd';
import {
  HomeOutlined,
  BookOutlined,
  DollarOutlined,
  PaperClipOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { roleConfig } from '../config/roleConfig';

const MenuList = () => {
    const location = useLocation();
    const selectedKeys = [location.pathname];
    const { role } = useAuth();

    //pull the management items allowed for this role
    const managementItems = roleConfig[role]?.managementItems ?? [];

    //menu items array
    const items = [
        {
            key: '/dashboard',
            icon: <HomeOutlined />,
            label: <Link to="/dashboard">Dashboard</Link>,
        },
        {
            key: '/requests',
            icon: <BookOutlined />,
            label: <Link to="/requests">Requests</Link>,
        },
        {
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
        },
        {
            key: 'administrative',
            icon: <PaperClipOutlined />,
            label: 'Administrative',
            children: [
                { key: 'appointments', label: <Link to="/requests/appointment">Appointments</Link>},
                { key: 'offer-letters', label: <Link to="/requests/offer_letter">Offer Letters</Link> },
                { key: '/requests/travel_authorization_request', label: <Link to="/requests/travel_authorization_request">Travel Authentication</Link> },
            ],
        },
    ];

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
        <Menu theme="dark" selectedKeys={selectedKeys} mode="inline" className="menu-bar">
            <Menu.Item key="/dashboard" icon={<HomeOutlined />}>
                <Link to="/dashboard">Dashboard </Link>
            </Menu.Item>
            <Menu.Item key="/requests" icon={<BookOutlined />}>
                <Link to="/requests">Requests</Link>
            </Menu.Item>
            <Menu.SubMenu key="financial" icon={<DollarOutlined />} title="Financial">
                <Menu.Item key="reconcilliation">Reconcilliation</Menu.Item>
                <Menu.Item key="purchase-orders">Purchase Orders</Menu.Item>
                <Menu.Item key="reimbursements">Reimbursements</Menu.Item>
                <Menu.Item key="vouchers">Vouchers</Menu.Item>
                <Menu.Item key="stipends">Stipends</Menu.Item>
                <Menu.Item key="transfers">Transfers</Menu.Item>
                <Menu.Item key="snoas">SNOAs</Menu.Item>
            </Menu.SubMenu>
            <Menu.SubMenu key="administrative" icon={<PaperClipOutlined />} title="Administrative">
                <Menu.Item key="appointments">Appointments</Menu.Item>
                <Menu.Item key="offer-letters">Offer Letters</Menu.Item>
                <Menu.Item key="travel-auth">Travel Authentication</Menu.Item>
            </Menu.SubMenu>
            <Menu.SubMenu key="management" icon={<TeamOutlined />} title="Management">
  {managementItems.includes('users') && (
    <Menu.Item key="/users">
      <Link to="/users">Users</Link>
    </Menu.Item>
  )}

  {managementItems.includes('schedules') && (
    <Menu.Item key="schedules">Schedules</Menu.Item>
  )}

  {managementItems.includes('inventory') && (
    <Menu.Item key="/inventory">
      <Link to="/inventory">Inventory</Link>
    </Menu.Item>
  )}
</Menu.SubMenu>
        </Menu>
    )
}

export default MenuList;