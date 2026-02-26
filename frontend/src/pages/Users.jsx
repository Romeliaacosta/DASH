import { useState, useEffect } from 'react';
import { Table, Tag, Input, Button, Typography, Modal, Form, Select, Space, Popconfirm, message, theme, Tooltip } from 'antd';
import { PlusOutlined, SearchOutlined, EditOutlined, DeleteOutlined, LockOutlined } from '@ant-design/icons';
import { sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '../firebaseConfig';

const { Title, Text } = Typography;

// Mock data — swap for real API calls when backend is ready
const MOCK_USERS = [
    { uid: '1', firstName: 'Margot', lastName: 'Moran', email: 'admin@dash.com', role: 'admin', isActive: true },
    { uid: '2', firstName: 'Chelsea', lastName: 'Moreno', email: 'chelsea@miners.utep.edu', role: 'front_desk', isActive: true },
    { uid: '3', firstName: 'Daniel', lastName: 'Mejia', email: 'dmejia@utep.edu', role: 'faculty', isActive: true },
    { uid: '4', firstName: 'Romelia', lastName: 'Acosta', email: 'teststudent@gmail.com', role: 'new_hire', isActive: true },
    { uid: '5', firstName: 'Marco', lastName: 'Fernandez', email: 'marco@miners.utep.edu', role: 'front_desk', isActive: true },
    { uid: '6', firstName: 'Alondra', lastName: 'Baquier', email: 'alondra@miners.utep.edu', role: 'front_desk', isActive: false },
    { uid: '7', firstName: 'Melina', lastName: 'Salazar', email: 'melina@miners.utep.edu', role: 'new_hire', isActive: false },
    { uid: '8', firstName: 'Marcelo', lastName: 'Frias', email: 'mfrias@utep.edu', role: 'faculty', isActive: true },
];

const ROLE_OPTIONS = [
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
    admin: 'blue',
    front_desk: 'cyan',
    faculty: 'purple',
    new_hire: 'gold',
};

const roleLabelMap = {
    admin: 'Administrator',
    front_desk: 'Front Desk',
    faculty: 'Faculty',
    new_hire: 'New Hire',
};

// Reusable search filter for table columns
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

const Users = () => {
    const { token } = theme.useToken();
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(false);
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [editingUser, setEditingUser] = useState(null);
    const [createForm] = Form.useForm();
    const [editForm] = Form.useForm();
    const [tableParams, setTableParams] = useState({
        pagination: { current: 1, pageSize: 10 },
    });

    // Fetch users — mock for now, swap to API later
    const fetchUsers = async () => {
        setLoading(true);
        try {
            // TODO: Replace with real API call when backend is ready
            // const token = await auth.currentUser.getIdToken();
            // const res = await fetch('http://localhost:8000/api/users/', {
            //     headers: { 'Authorization': `Bearer ${token}` }
            // });
            // const data = await res.json();
            // setUsers(data);
            setUsers(MOCK_USERS);
        } catch (error) {
            console.error('Failed to fetch users:', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchUsers();
    }, []);

    // Create user — mock for now
    const handleCreateUser = (values) => {
        // TODO: Replace with POST /api/users/
        const firstName = values.firstName.trim();
        const lastName = values.lastName.trim();
        const newUser = {
            uid: Date.now().toString(),
            firstName,
            lastName,
            prefix: values.prefix || '',
            email: values.email,
            role: values.role,
            isActive: true,
        };
        setUsers((prev) => [...prev, newUser]);
        setIsCreateModalOpen(false);
        createForm.resetFields();
        message.success(`User ${firstName} ${lastName} created successfully`);
    };

    // Edit user — mock for now
    const handleEditUser = (values) => {
        // TODO: Replace with PATCH /api/users/{uid}
        setUsers((prev) =>
            prev.map((u) =>
                u.uid === editingUser.uid ? { ...u, role: values.role, isActive: values.isActive } : u
            )
        );
        setIsEditModalOpen(false);
        setEditingUser(null);
        editForm.resetFields();
        message.success('User updated successfully');
    };

    const openEditModal = (record) => {
        setEditingUser(record);
        editForm.setFieldsValue({ role: record.role, isActive: record.isActive });
        setIsEditModalOpen(true);
    };

    // Delete user — mock for now
    const handleDeleteUser = (uid) => {
        // TODO: Replace with DELETE /api/users/{uid}
        setUsers((prev) => prev.filter((u) => u.uid !== uid));
        message.success('User deleted');
    };

    // Reset password — always frontend (Firebase SDK)
    const handleResetPassword = async (email) => {
        try {
            await sendPasswordResetEmail(auth, email);
            message.success(`Password reset email sent to ${email}`);
        } catch (error) {
            message.error('Failed to send password reset email');
        }
    };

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
                        title="Delete this user?"
                        description="This action cannot be undone."
                        onConfirm={() => handleDeleteUser(record.uid)}
                        okText="Delete"
                        okButtonProps={{ danger: true }}
                    >
                        <Tooltip title="Delete User">
                            <Button type="text" danger icon={<DeleteOutlined />} />
                        </Tooltip>
                    </Popconfirm>
                </Space>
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

            {/* Users Table */}
            <Table
                columns={columns}
                dataSource={users}
                rowKey={(record) => record.uid}
                loading={loading}
                pagination={tableParams.pagination}
                onChange={(pagination) => setTableParams({ pagination })}
                style={{ marginTop: 24 }}
            />

            {/* Add User Modal */}
            <Modal
                title="Add New User"
                open={isCreateModalOpen}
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
                        <Select placeholder="Select a role" options={ROLE_OPTIONS} />
                    </Form.Item>
                    <Form.Item>
                        <Button type="primary" htmlType="submit" block>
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
                        <Select options={ROLE_OPTIONS} />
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
