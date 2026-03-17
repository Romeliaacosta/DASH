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

    // Pull the management items allowed for this role — empty array hides the whole submenu
    const managementItems = roleConfig[role]?.managementItems ?? [];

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
            {/* Management submenu is hidden entirely for faculty and new_hire */}
            {managementItems.length > 0 && (
                <Menu.SubMenu key="management" icon={<TeamOutlined />} title="Management">
                    {managementItems.includes('users') && (
                        <Menu.Item key="/users"><Link to="/users">Users</Link></Menu.Item>
                    )}
                    {managementItems.includes('schedules') && (
                        <Menu.Item key="schedules">Schedules</Menu.Item>
                    )}
                    {managementItems.includes('inventory') && (
                        <Menu.Item key="/inventory"><Link to="/inventory">Inventory</Link></Menu.Item>
                    )}
                </Menu.SubMenu>
            )}
        </Menu>
    )
}

export default MenuList;