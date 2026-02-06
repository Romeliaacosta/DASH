import { Menu } from 'antd';
import { HomeOutlined, BookOutlined, DollarOutlined, PaperClipOutlined, TeamOutlined } from '@ant-design/icons';

const MenuList = () => {
    return (
        <Menu theme="dark" mode="inline" className="menu-bar">
            <Menu.Item key="dashboard" icon={<HomeOutlined />}>
                Dashboard
            </Menu.Item>
            <Menu.Item key="requests" icon={<BookOutlined />}>
                All Requests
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
                <Menu.Item key="users">Users</Menu.Item>
                <Menu.Item key="schedules">Schedules</Menu.Item>
                <Menu.Item key="inventory">Inventory</Menu.Item>
            </Menu.SubMenu>
        </Menu>
    )
}

export default MenuList