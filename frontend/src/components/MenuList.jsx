// this page is for the sidebar
import { Menu } from 'antd';
import {
  HomeOutlined,
  BookOutlined,
  DollarOutlined,
  PaperClipOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

const MenuList = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const selectedKeys = [location.pathname];
  const { role } = useAuth();

  return (
    <Menu
      theme="dark"
      selectedKeys={selectedKeys}
      defaultOpenKeys={['management']}
      mode="inline"
      className="menu-bar"
    >
      <Menu.Item
        key="/dashboard"
        icon={<HomeOutlined />}
        onClick={() => navigate('/dashboard')}
      >
        Dashboard
      </Menu.Item>

      <Menu.Item
        key="/requests"
        icon={<BookOutlined />}
        onClick={() => navigate('/requests')}
      >
        Requests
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
        {role === 'admin' && (
          <Menu.Item
            key="/users"
            onClick={() => navigate('/users')}
          >
            Users
          </Menu.Item>
        )}

        <Menu.Item key="schedules">Schedules</Menu.Item>

        <Menu.Item
          key="/inventory"
          onClick={() => navigate('/inventory')}
        >
          Inventory
        </Menu.Item>
      </Menu.SubMenu>
    </Menu>
  );
};

export default MenuList;