// Admin-only page for managing system users (CRUD).
// Talks to the FastAPI backend for user operations and uses
// Firebase Auth directly for password reset emails.
import { useState, useEffect } from 'react';
import { Table, Tag, Input, Button, Typography, Modal, Form, Select, Space, Popconfirm, message, theme, Tooltip, List, Card, Grid } from 'antd';
import { PlusOutlined, SearchOutlined, EditOutlined, DeleteOutlined, LockOutlined } from '@ant-design/icons';
import { sendPasswordResetEmail, getIdToken } from 'firebase/auth';
import { auth } from '../config/firebaseConfig';
import { useAuth } from '../contexts/AuthContext';

// get the current user's Bearer token for backend requests that need actor tracking
const getAuthHeaders = async () => {
    const token = await getIdToken(auth.currentUser);
    return { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` };
};

const { Title, Text } = Typography;

// Keep these in sync with the backend UserCreate/UserUpdate schemas
const ROLE_OPTIONS = [
    { label: 'Super User', value: 'superuser' },
    { label: 'Administrator', value: 'admin' },
    { label: 'Front Desk', value: 'front_desk' },
    { label: 'Faculty', value: 'faculty' },
    { label: 'New Hire', value: 'new_hire' },
];

const PREFIX_OPTIONS = [
    { label: 'Mr.', value: 'Mr.' },
    { label: 'Ms.', value: 'Ms.' },
    { label: 'Mrs.', value: 'Mrs.' },
    { label: 'Dr.', value: 'Dr.' },
    { label: 'Prof.', value: 'Prof.' },
];

const roleColors = {
    superuser: 'magenta',
    admin: 'blue',
    front_desk: 'cyan',
    faculty: 'purple',
    new_hire: 'gold',
};

const roleLabelMap = {
    superuser: 'Super User',
    admin: 'Administrator',
    front_desk: 'Front Desk',
    faculty: 'Faculty',
    new_hire: 'New Hire',
};

// Reusable search filter factory — avoids duplicating filter logic per column
const getSearchFilterProps = (dataIndex) => ({
    filterDropdown: ({ setSelectedKeys, selectedKeys, confirm }) => (
        <>
            <Input
                autoFocus
                placeholder={`Search ${dataIndex}`}
                value={selectedKeys[0]}
                onChange={(e) => {
                    setSelectedKeys(e.target.value ? [e.target.value] : []);
                    confirm({ closeDropdown: false });
                }}
                onPressEnter={() => confirm()}
                onBlur={() => confirm()}
                style={{ marginBottom: 8, display: 'block' }}
            />
            <Button onClick={() => confirm()} type="primary" size="small">
                Search
            </Button>
        </>
    ),
    filterIcon: () => <SearchOutlined />,
    onFilter: (value, record) =>
        record[dataIndex] ? record[dataIndex].toLowerCase().includes(value.toLowerCase()) : false,
});

// Elevated roles that only a superuser can assign or modify
const ELEVATED_ROLES = ['superuser', 'admin'];

const Users = () => {
    const { token } = theme.useToken();
    const screens = Grid.useBreakpoint();
    const isMobile = !screens.md;
    const { role: currentUserRole } = useAuth();
    const isSuperuser = currentUserRole === 'superuser';

    // admins can only assign non-elevated roles; superusers can assign any role
    const availableRoleOptions = isSuperuser
        ? ROLE_OPTIONS
        : ROLE_OPTIONS.filter((opt) => !ELEVATED_ROLES.includes(opt.value));

    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(false);
    const [mobileSearch, setMobileSearch] = useState('');
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [editingUser, setEditingUser] = useState(null);
    const [createForm] = Form.useForm();
    const [editForm] = Form.useForm();
    const [tableParams, setTableParams] = useState({
        pagination: { current: 1, pageSize: 10 },
    });

    // Central fetch — called on mount and after every create/edit/delete for consistency
    const fetchUsers = async () => {
        setLoading(true);
        try {
            const res = await fetch('/api/users/');
            if (res.status === 401) {
                message.error("Session expired. Please log in again.");
                return;
            }
            if (!res.ok) throw new Error('Failed to fetch users');
            const data = await res.json();
            setUsers(data);
        } catch (error) {
            console.error('Failed to fetch users:', error);
            message.error("Connection error. Check your internet or VPN.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchUsers();
    }, []);

    // Client-side filter for mobile card view — replaces the table's built-in column filters
    const filteredUsers = mobileSearch
        ? users.filter((u) => {
              const query = mobileSearch.toLowerCase();
              return (
                  u.firstName?.toLowerCase().includes(query) ||
                  u.lastName?.toLowerCase().includes(query) ||
                  u.email?.toLowerCase().includes(query)
              );
          })
        : users;

    const handleCreateUser = async (values) => {
        if (loading) return; //these two lines are if the user double clicks the create user button
        setLoading(true);
        try {
            const headers = await getAuthHeaders();
            const res = await fetch('/api/users/', {
                method: 'POST',
                headers,
                body: JSON.stringify({
                    prefix: values.prefix || null,
                    firstName: values.firstName.trim(),
                    lastName: values.lastName.trim(),
                    email: values.email,
                    password: values.password,
                    role: values.role,
                }),
            });
            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.detail || 'Failed to create user');
            }
            setIsCreateModalOpen(false);
            createForm.resetFields();
            message.success(`User ${values.firstName} ${values.lastName} created successfully`);
            fetchUsers();
        } catch (error) {
            message.error(error.message);
        } finally{
            setLoading(false);
        }
    };

    const handleEditUser = async (values) => {
        try {
            // only send fields that actually changed so the audit log is accurate
            const changes = {};
            if (values.role !== editingUser.role) changes.role = values.role;
            if (values.isActive !== editingUser.isActive) changes.isActive = values.isActive;

            if (Object.keys(changes).length === 0) {
                setIsEditModalOpen(false);
                setEditingUser(null);
                editForm.resetFields();
                return;
            }

            const headers = await getAuthHeaders();
            const res = await fetch(`/api/users/${editingUser.id}`, {
                method: 'PATCH',
                headers,
                body: JSON.stringify(changes),
            });
            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.detail || 'Failed to update user');
            }
            setIsEditModalOpen(false);
            setEditingUser(null);
            editForm.resetFields();
            message.success('User updated successfully');
            fetchUsers();
        } catch (error) {
            message.error(error.message);
        }
    };

    const openEditModal = (record) => {
        setEditingUser(record);
        editForm.setFieldsValue({ role: record.role, isActive: record.isActive });
        setIsEditModalOpen(true);
    };

    // Soft-delete — backend disables the Firebase Auth account and sets isActive to false
    const handleDeleteUser = async (id) => {
        try {
            const headers = await getAuthHeaders();
            const res = await fetch(`/api/users/${id}`, { method: 'DELETE', headers });
            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.detail || 'Failed to disable user');
            }
            message.success('User disabled successfully');
            fetchUsers();
        } catch (error) {
            message.error(error.message);
        }
    };

    // Password reset goes through Firebase client SDK, not the backend,
    // since Firebase owns the email delivery flow
    const handleResetPassword = async (email) => {
        try {
            await sendPasswordResetEmail(auth, email);
            message.success(`Password reset email sent to ${email}`);
        } catch {
            message.error('Failed to send password reset email');
        }
    };

    // only superusers can modify users with elevated roles (admin/superuser)
    const canManageUser = (targetRole) =>
        isSuperuser || !ELEVATED_ROLES.includes(targetRole);

    // Card layout for a single user — shown on mobile instead of a table row
    const UserCard = ({ user }) => (
        <Card size="small" styles={{ body: { padding: 16 } }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text strong>{user.firstName} {user.lastName}</Text>
                <Tag color={roleColors[user.role] || 'default'}>
                    {(roleLabelMap[user.role] || user.role).toUpperCase()}
                </Tag>
            </div>
            <Text type="secondary" style={{ display: 'block', marginTop: 4, fontSize: 13 }}>
                {user.email}
            </Text>
            <Tag color={user.isActive ? 'green' : 'volcano'} style={{ marginTop: 8 }}>
                {user.isActive ? 'ACTIVE' : 'INACTIVE'}
            </Tag>
            {canManageUser(user.role) && (
                <Space style={{ marginTop: 12 }}>
                    <Tooltip title="Edit User">
                        <Button type="text" icon={<EditOutlined />} onClick={() => openEditModal(user)} />
                    </Tooltip>
                    <Popconfirm
                        title="Send password reset email?"
                        description={`A reset link will be sent to ${user.email}`}
                        onConfirm={() => handleResetPassword(user.email)}
                        okText="Send"
                    >
                        <Tooltip title="Reset Password">
                            <Button type="text" icon={<LockOutlined />} />
                        </Tooltip>
                    </Popconfirm>
                    <Popconfirm
                        title="Disable this user?"
                        description="The user account will be deactivated."
                        onConfirm={() => handleDeleteUser(user.id)}
                        okText="Disable"
                        okButtonProps={{ danger: true }}
                    >
                        <Tooltip title="Delete User">
                            <Button type="text" danger icon={<DeleteOutlined />} />
                        </Tooltip>
                    </Popconfirm>
                </Space>
            )}
        </Card>
    );

    // Table columns — sortable names, searchable email, filterable role/status, action buttons
    const columns = [
        {
            title: 'Last Name',
            dataIndex: 'lastName',
            key: 'lastName',
            sorter: (a, b) => a.lastName.localeCompare(b.lastName),
            ...getSearchFilterProps('lastName'),
        },
        {
            title: 'First Name',
            dataIndex: 'firstName',
            key: 'firstName',
            sorter: (a, b) => a.firstName.localeCompare(b.firstName),
            ...getSearchFilterProps('firstName'),
        },
        {
            title: 'Email',
            dataIndex: 'email',
            key: 'email',
            ...getSearchFilterProps('email'),
        },
        {
            title: 'Role',
            dataIndex: 'role',
            key: 'role',
            filters: ROLE_OPTIONS.map((r) => ({ text: r.label, value: r.value })),
            onFilter: (value, record) => record.role === value,
            render: (role) => (
                <Tag color={roleColors[role] || 'default'}>
                    {(roleLabelMap[role] || role).toUpperCase()}
                </Tag>
            ),
        },
        {
            title: 'Status',
            dataIndex: 'isActive',
            key: 'isActive',
            filters: [
                { text: 'Active', value: true },
                { text: 'Inactive', value: false },
            ],
            onFilter: (value, record) => record.isActive === value,
            render: (isActive) => (
                <Tag color={isActive ? 'green' : 'volcano'}>
                    {isActive ? 'ACTIVE' : 'INACTIVE'}
                </Tag>
            ),
        },
        {
            title: 'Actions',
            key: 'actions',
            render: (_, record) => (
                canManageUser(record.role) ? (
                <Space>
                    <Tooltip title="Edit User">
                        <Button
                            type="text"
                            icon={<EditOutlined />}
                            onClick={() => openEditModal(record)}
                        />
                    </Tooltip>
                    <Popconfirm
                        title="Send password reset email?"
                        description={`A reset link will be sent to ${record.email}`}
                        onConfirm={() => handleResetPassword(record.email)}
                        okText="Send"
                    >
                        <Tooltip title="Reset Password">
                            <Button type="text" icon={<LockOutlined />} />
                        </Tooltip>
                    </Popconfirm>
                    <Popconfirm
                        title="Disable this user?"
                        description="The user account will be deactivated."
                        onConfirm={() => handleDeleteUser(record.id)}
                        okText="Disable"
                        okButtonProps={{ danger: true }}
                    >
                        <Tooltip title="Delete User">
                            <Button type="text" danger icon={<DeleteOutlined />} />
                        </Tooltip>
                    </Popconfirm>
                </Space>
                ) : null
            ),
        },
    ];

    return (
        <div style={{ padding: 16 }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                    <Title level={3} style={{ margin: 0, color: token.colorText }}>
                        Users
                    </Title>
                    <Text type="secondary">Manage system users and roles</Text>
                </div>
                <Button
                    type="primary"
                    icon={<PlusOutlined />}
                    size="large"
                    onClick={() => setIsCreateModalOpen(true)}
                >
                    Add User
                </Button>
            </div>

            {/* Table on desktop, card list on mobile */}
            {isMobile ? (
                <>
                    <Input.Search
                        placeholder="Search by name or email"
                        allowClear
                        value={mobileSearch}
                        onChange={(e) => setMobileSearch(e.target.value)}
                        style={{ marginTop: 24, marginBottom: 16 }}
                    />
                    <List
                        dataSource={filteredUsers}
                        loading={loading}
                        pagination={{
                            ...tableParams.pagination,
                            onChange: (page, pageSize) => setTableParams({
                                pagination: { current: page, pageSize },
                            }),
                        }}
                        grid={{ gutter: 16, column: 1 }}
                        renderItem={(user) => (
                            <List.Item style={{ padding: 0, marginBottom: 0 }}>
                                <UserCard user={user} />
                            </List.Item>
                        )}
                        locale={{ emptyText: 'No users found' }}
                    />
                </>
            ) : (
                <Card style={{ borderRadius: '8px', marginTop: 24 }} styles={{ body: { padding: 0 } }}>
                    <Table
                        columns={columns}
                        dataSource={users}
                        rowKey={(record) => record.id}
                        loading={loading}
                        pagination={tableParams.pagination}
                        onChange={(pagination) => setTableParams({ pagination })}
                        scroll={{ x: 800 }}
                    />
                </Card>
            )}

            {/* Add User Modal */}
            <Modal
                title="Add New User"
                open={isCreateModalOpen}
                confirmLoading={loading}
                onCancel={() => {
                    setIsCreateModalOpen(false);
                    createForm.resetFields();
                }}
                footer={null}
            >
                <Form form={createForm} layout="vertical" onFinish={handleCreateUser}>
                    <Form.Item
                        name="prefix"
                        label="Prefix"
                    >
                        <Select placeholder="Select prefix (optional)" options={PREFIX_OPTIONS} allowClear />
                    </Form.Item>
                    <Space size={12} style={{ display: 'flex' }}>
                        <Form.Item
                            name="firstName"
                            label="First Name"
                            rules={[
                                { required: true, message: 'Please enter a first name' },
                                { min: 2, message: 'At least 2 characters' },
                            ]}
                            style={{ flex: 1 }}
                        >
                            <Input placeholder="Jane" />
                        </Form.Item>
                        <Form.Item
                            name="lastName"
                            label="Last Name"
                            rules={[
                                { required: true, message: 'Please enter a last name' },
                                { min: 2, message: 'At least 2 characters' },
                            ]}
                            style={{ flex: 1 }}
                        >
                            <Input placeholder="Doe" />
                        </Form.Item>
                    </Space>
                    <Form.Item
                        name="email"
                        label="Email"
                        rules={[
                            { required: true, message: 'Please enter an email' },
                            { type: 'email', message: 'Enter a valid email' },
                        ]}
                    >
                        <Input placeholder="jane@utep.edu" />
                    </Form.Item>
                    <Form.Item
                        name="password"
                        label="Temporary Password"
                        extra="At least 6 characters, with an uppercase letter, a lowercase letter, and a number."
                        rules={[
                            { required: true, message: 'Please enter a password' },
                            { min: 6, message: 'Minimum 6 characters' },
                            {
                                pattern: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/,
                                message: 'Must include uppercase, lowercase, and a number',
                            },
                        ]}
                    >
                        <Input.Password placeholder="Min. 6 chars, upper + lower + number" />
                    </Form.Item>
                    <Form.Item
                        name="role"
                        label="Role"
                        rules={[{ required: true, message: 'Please select a role' }]}
                    >
                        <Select placeholder="Select a role" options={availableRoleOptions} />
                    </Form.Item>
                    <Form.Item>
                        <Button type="primary" htmlType="submit" block loading={loading}>
                            Create User
                        </Button>
                    </Form.Item>
                </Form>
            </Modal>

            {/* Edit User Modal */}
            <Modal
                title="Edit User"
                open={isEditModalOpen}
                onCancel={() => {
                    setIsEditModalOpen(false);
                    setEditingUser(null);
                    editForm.resetFields();
                }}
                footer={null}
            >
                <Form form={editForm} layout="vertical" onFinish={handleEditUser}>
                    <Form.Item
                        name="role"
                        label="Role"
                        rules={[{ required: true }]}
                    >
                        <Select options={availableRoleOptions} />
                    </Form.Item>
                    <Form.Item
                        name="isActive"
                        label="Status"
                        rules={[{ required: true }]}
                    >
                        <Select
                            options={[
                                { label: 'Active', value: true },
                                { label: 'Inactive', value: false },
                            ]}
                        />
                    </Form.Item>
                    <Form.Item>
                        <Button type="primary" htmlType="submit" block>
                            Save Changes
                        </Button>
                    </Form.Item>
                </Form>
            </Modal>
        </div>
    );
};

export default Users;
