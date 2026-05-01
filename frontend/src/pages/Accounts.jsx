import { useState, useEffect } from "react";
import { Table, Tag, Button, Typography, Modal, Form, Input, InputNumber, Select, message, theme, Space, Popconfirm, Tooltip, Card, Grid, Switch, Divider, Alert } from "antd";
import { useAuth } from '../contexts/AuthContext';
import { PlusOutlined, EditOutlined, DeleteOutlined, SearchOutlined, MinusCircleOutlined, UserAddOutlined } from "@ant-design/icons";
import { auth, db } from "../config/firebaseConfig.js";
import { getDocs, collection } from "firebase/firestore";

const { Title, Text } = Typography;

const API_BASE = "/api";

const STATUS_COLORS = {
    active: "green",
    inactive: "default",
    low: "orange",
    depleted: "volcano",
};

// 10% threshold for low status
const computeStatus = (balance, allocated, currentStatus) => {
    if (currentStatus === "inactive") return "inactive";
    if (balance <= 0) return "depleted";
    if (allocated > 0 && balance <= allocated * 0.1) return "low";
    return "active";
};

const formatCurrency = (val) =>
    `$${Number(val ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const SUB_ACCOUNT_POOLS = [
    "Equipment Pool",
    "Hospitality Pool",
    "Salary Pool",
    "Supplies Pool",
    "Travel Pool",
];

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
                style={{ marginBottom: 8, display: "block" }}
            />
            <Button onClick={() => confirm()} type="primary" size="small">
                Search
            </Button>
        </>
    ),
    filterIcon: () => <SearchOutlined />,
    onFilter: (value, record) =>
        record[dataIndex]
            ? record[dataIndex].toLowerCase().includes(value.toLowerCase())
            : false,
});

const getOwnerSearchFilterProps = (userMap) => ({
    filterDropdown: ({ setSelectedKeys, selectedKeys, confirm }) => (
        <>
            <Input
                autoFocus
                placeholder="Search owner"
                value={selectedKeys[0]}
                onChange={(e) => {
                    setSelectedKeys(e.target.value ? [e.target.value] : []);
                    confirm({ closeDropdown: false });
                }}
                onPressEnter={() => confirm()}
                onBlur={() => confirm()}
                style={{ marginBottom: 8, display: "block" }}
            />
            <Button onClick={() => confirm()} type="primary" size="small">
                Search
            </Button>
        </>
    ),
    filterIcon: () => <SearchOutlined />,
    onFilter: (value, record) => {
        const displayName = userMap[record.ownerID] || record.ownerID || "";
        return displayName.toLowerCase().includes(value.toLowerCase());
    },
});

export default function Accounts() {
    const { token } = theme.useToken();
    const { role } = useAuth();

    const screens = Grid.useBreakpoint();
    const isMobile = !screens.md;

    const [accounts, setAccounts] = useState([]);
    const [loading, setLoading] = useState(false);
    const [modalOpen, setModalOpen] = useState(false);
    const [editingAccount, setEditing] = useState(null);
    const [mobileSearch, setMobileSearch] = useState("");
    const [userMap, setUserMap] = useState({});
    const [userRoleMap, setUserRoleMap] = useState({});
    const [userModalOpen, setUserModalOpen] = useState(false);
    const [userCreating, setUserCreating] = useState(false);

    const [form] = Form.useForm();
    const [userForm] = Form.useForm();

    // watch initialAmount so we can show running total vs sub-accounts
    const watchedInitial = Form.useWatch("initialAmount", form);
    const watchedSubs = Form.useWatch("subAccounts", form);

    const subTotal = (watchedSubs || []).reduce((sum, sa) => sum + (sa?.amount || 0), 0);
    const subSpentTotal = (watchedSubs || []).reduce((sum, sa) => sum + (sa?.amountSpent || 0), 0);
    const subDiff = (watchedInitial || 0) - subTotal;

    const fetchAccounts = async () => {
        setLoading(true);
        try {
            const currentUser = auth.currentUser;
            const idToken = await currentUser.getIdToken();
            const res = await fetch(`${API_BASE}/accounts/`, {
                headers: { Authorization: `Bearer ${idToken}` },
            });
            if (!res.ok) throw new Error("Failed to fetch accounts");
            const data = await res.json();
            setAccounts(data);
        } catch (err) {
            console.error("Error fetching accounts:", err);
            message.error("We're having trouble loading the accounts. Please refresh or try again later.");
        } finally {
            setLoading(false);
        }
    };

    const fetchUsers = async () => {
        try {
            const snapshot = await getDocs(collection(db, "users"));
            const nameMap = {};
            const roleMap = {};
            snapshot.docs.forEach((doc) => {
                const { firstName, lastName, role: userRole } = doc.data();
                if (firstName || lastName) {
                    nameMap[doc.id] = [firstName, lastName].filter(Boolean).join(" ");
                }
                if (userRole) roleMap[doc.id] = userRole;
            });
            setUserMap(nameMap);
            setUserRoleMap(roleMap);
        } catch (err) {
            console.error("Failed to fetch users:", err);
            message.warning("We couldn't load the faculty list. You might not be able to assign an owner right now.");
        }
    };

    useEffect(() => { fetchUsers(); }, []);
    useEffect(() => { fetchAccounts(); }, []);

    const handleDelete = async (record) => {
        try {
            const currentUser = auth.currentUser;
            const idToken = await currentUser.getIdToken();
            const res = await fetch(`${API_BASE}/accounts/${record.id}`, {
                method: "DELETE",
                headers: { Authorization: `Bearer ${idToken}` },
            });
            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.detail || "Delete failed");
            }
            message.success("Account deleted successfully.");
            fetchAccounts();
        } catch (err) {
            console.error("Delete error:", err);
            message.error("Something went wrong while trying to delete the account. The backend might be down—please try again in a few minutes.");
        }
    };

    const openCreate = () => {
        setEditing(null);
        form.resetFields();
        form.setFieldsValue({ subAccounts: [{ name: "", amount: 0, amountSpent: 0 }] });
        setModalOpen(true);
    };

    const openEdit = (record) => {
        setEditing(record);
        const subs = (record.subAccounts || []).map((sa) => ({
            id: sa.id,
            name: sa.name,
            amount: sa.amount,
            amountSpent: sa.amountSpent || 0,
        }));
        form.setFieldsValue({
            accountName: record.accountName,
            ownerID: record.ownerID,
            initialAmount: record.initialAmount,
            isInactive: record.status === "inactive",
            subAccounts: subs.length > 0 ? subs : [{ name: "", amount: 0, amountSpent: 0 }],
        });
        setModalOpen(true);
    };

    const handleSubmit = async () => {
        try {
            const values = await form.validateFields();
            const currentUser = auth.currentUser;
            const idToken = await currentUser.getIdToken();

            // build sub-accounts with IDs preserved for edits
            const subAccounts = (values.subAccounts || []).map((sa, i) => {
                const existing = editingAccount?.subAccounts?.[i];
                return {
                    id: sa.id || existing?.id || crypto.randomUUID().slice(0, 8),
                    name: sa.name,
                    amount: sa.amount,
                    amountSpent: sa.amountSpent ?? existing?.amountSpent ?? 0,
                };
            });

            // validate sub-account totals
            const saTotal = Math.round(subAccounts.reduce((s, sa) => s + sa.amount, 0) * 100) / 100;
            const initial = Math.round((values.initialAmount ?? 0) * 100) / 100;
            if (subAccounts.length > 0 && saTotal !== initial) {
                message.error(`Sub-account amounts ($${saTotal.toFixed(2)}) must equal Initial Amount ($${initial.toFixed(2)})`);
                return;
            }

            // compute account-level amountSpent from sub-accounts
            const totalSpent = Math.round(subAccounts.reduce((s, sa) => s + (sa.amountSpent || 0), 0) * 100) / 100;
            const currentBalance = (values.initialAmount ?? 0) - totalSpent;
            const status = computeStatus(currentBalance, values.initialAmount, values.isInactive ? "inactive" : null);
            const payload = {
                accountName: values.accountName,
                ownerID: values.ownerID,
                initialAmount: values.initialAmount,
                amountSpent: totalSpent,
                currentBalance,
                status,
                subAccounts,
            };

            if (editingAccount) {
                const res = await fetch(`${API_BASE}/accounts/${editingAccount.id}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
                    body: JSON.stringify(payload),
                });
                if (!res.ok) {
                    const err = await res.json().catch(() => ({}));
                    throw new Error(err.detail || "Update failed");
                }
                message.success("Account updated successfully.");
            } else {
                const res = await fetch(`${API_BASE}/accounts/`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
                    body: JSON.stringify(payload),
                });
                if (!res.ok) {
                    const err = await res.json().catch(() => ({}));
                    throw new Error(err.detail || "Create failed");
                }
                message.success("Account created successfully.");
            }

            setModalOpen(false);
            fetchAccounts();
        } catch (err) {
            console.error("Submit error:", err);
            message.error("We couldn't save your changes. Please check your connection and try again.");
        }
    };

    // inline user creation
    const handleCreateUser = async () => {
        try {
            const values = await userForm.validateFields();
            setUserCreating(true);
            const currentUser = auth.currentUser;
            const idToken = await currentUser.getIdToken();

            const res = await fetch(`${API_BASE}/users/`, {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
                body: JSON.stringify(values),
            });
            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.detail || "User creation failed");
            }
            const newUser = await res.json();
            message.success(`User "${values.firstName} ${values.lastName}" created.`);
            setUserModalOpen(false);
            userForm.resetFields();

            // refresh users and auto-select the new owner
            await fetchUsers();
            form.setFieldsValue({ ownerID: newUser.id });
        } catch (err) {
            console.error("User creation error:", err);
            message.error("We couldn't create the user profile. If the problem persists, the system might be undergoing maintenance.");
        } finally {
            setUserCreating(false);
        }
    };

    // sub-account columns for expandable rows
    const subAccountColumns = [
        { title: "Sub-Account", dataIndex: "name", key: "name", render: (n) => <Text strong>{n}</Text> },
        { title: "Allocated", dataIndex: "amount", key: "amount", render: formatCurrency },
        { title: "Spent", dataIndex: "amountSpent", key: "amountSpent", render: formatCurrency },
        {
            title: "Remaining", key: "remaining",
            render: (_, sa) => {
                const rem = (sa.amount ?? 0) - (sa.amountSpent ?? 0);
                const color = rem <= 0 ? token.colorError : (sa.amount > 0 && rem <= sa.amount * 0.1) ? token.colorWarning : token.colorText;
                return <Text style={{ color }}>{formatCurrency(rem)}</Text>;
            },
        },
        {
            title: "Status", key: "status",
            render: (_, sa) => {
                const rem = (sa.amount ?? 0) - (sa.amountSpent ?? 0);
                const st = computeStatus(rem, sa.amount, null);
                return <Tag color={STATUS_COLORS[st]}>{st.toUpperCase()}</Tag>;
            },
        },
    ];

    const AccountCard = ({ account }) => {
        const balance = (account.initialAmount ?? 0) - (account.amountSpent ?? 0);
        const balanceColor = balance <= 0 ? token.colorError
            : (account.initialAmount > 0 && balance <= account.initialAmount * 0.1) ? token.colorWarning
            : token.colorText;
        return (
            <Card size="small" styles={{ body: { padding: 16 } }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <Text strong>{account.accountName}</Text>
                    <Tag color={STATUS_COLORS[account.status] || "default"}>
                        {(account.status || "unknown").toUpperCase()}
                    </Tag>
                </div>
                <Text type="secondary" style={{ display: "block", marginTop: 4, fontSize: 13 }}>
                    {userMap[account.ownerID] || "—"}
                </Text>
                <div style={{ marginTop: 8, fontSize: 13 }}>
                    <Text type="secondary">Initial: </Text><Text>{formatCurrency(account.initialAmount)}</Text>
                    {"  ·  "}
                    <Text type="secondary">Spent: </Text><Text>{formatCurrency(account.amountSpent)}</Text>
                    {"  ·  "}
                    <Text type="secondary">Balance: </Text>
                    <Text style={{ color: balanceColor }}>{formatCurrency(balance)}</Text>
                </div>
                {/* sub-accounts preview on mobile */}
                {account.subAccounts?.length > 0 && (
                    <div style={{ marginTop: 8 }}>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                            {account.subAccounts.length} sub-account{account.subAccounts.length > 1 ? "s" : ""}
                        </Text>
                    </div>
                )}
                <Space style={{ marginTop: 12 }}>
                    {(role === 'admin' || role === 'superuser') && (
                        <>
                            <Tooltip title="Edit Account">
                                <Button type="text" icon={<EditOutlined />} onClick={() => openEdit(account)} />
                            </Tooltip>
                            <Popconfirm
                                title="Delete this account?"
                                description="This action cannot be undone."
                                onConfirm={() => handleDelete(account)}
                                okText="Delete"
                                okButtonProps={{ danger: true }}>
                                <Tooltip title="Delete Account">
                                    <Button type="text" danger icon={<DeleteOutlined />} />
                                </Tooltip>
                            </Popconfirm>
                        </>
                    )}
                </Space>
            </Card>
        );
    };

    const filteredAccounts = mobileSearch
        ? accounts.filter((a) => {
            const q = mobileSearch.toLowerCase();
            const ownerName = (userMap[a.ownerID] || "").toLowerCase();
            return a.accountName?.toLowerCase().includes(q) || ownerName.includes(q);
        })
        : accounts;

    const columns = [
        {
            title: "Account Name", dataIndex: "accountName", key: "accountName",
            sorter: (a, b) => a.accountName.localeCompare(b.accountName),
            render: (name) => <Text strong>{name}</Text>,
            ...getSearchFilterProps("accountName"),
        },
        {
            title: "Owner", dataIndex: "ownerID", key: "ownerID",
            render: (id) => <Text type="secondary">{userMap[id] || "—"}</Text>,
            ...getOwnerSearchFilterProps(userMap),
        },
        {
            title: "Initial Amount", dataIndex: "initialAmount", key: "initialAmount",
            sorter: (a, b) => a.initialAmount - b.initialAmount,
            render: formatCurrency,
        },
        {
            title: "Amount Spent", dataIndex: "amountSpent", key: "amountSpent",
            sorter: (a, b) => a.amountSpent - b.amountSpent,
            render: formatCurrency,
        },
        {
            title: "Balance", key: "balance",
            sorter: (a, b) => (a.initialAmount - a.amountSpent) - (b.initialAmount - b.amountSpent),
            render: (_, record) => {
                const balance = (record.initialAmount ?? 0) - (record.amountSpent ?? 0);
                const color = balance <= 0 ? token.colorError
                    : (record.initialAmount > 0 && balance <= record.initialAmount * 0.1) ? token.colorWarning
                    : token.colorText;
                return <Text style={{ color }}>{formatCurrency(balance)}</Text>;
            },
        },
        {
            title: "Status", dataIndex: "status", key: "status",
            filters: [
                { text: "Active", value: "active" },
                { text: "Inactive", value: "inactive" },
                { text: "Low", value: "low" },
                { text: "Depleted", value: "depleted" },
            ],
            onFilter: (value, record) => record.status === value,
            render: (status) => (
                <Tag color={STATUS_COLORS[status] || "default"}>{(status || "unknown").toUpperCase()}</Tag>
            ),
        },
        {
            title: "Last Updated", dataIndex: "lastUpdated", key: "lastUpdated",
            render: (val) => {
                if (!val) return "—";
                const date = val?._seconds ? new Date(val._seconds * 1000) : new Date(val);
                return date.toLocaleDateString();
            },
        },
        {
            title: "Actions", key: "actions",
            render: (_, record) => (
                <Space>
                    {(role === 'admin' || role === 'superuser') && (
                        <>
                            <Tooltip title="Edit Account">
                                <Button type="text" size="small" icon={<EditOutlined />}
                                    onClick={(e) => { e.stopPropagation(); openEdit(record); }} />
                            </Tooltip>
                            <Popconfirm
                                title="Delete this account?"
                                description="This action cannot be undone."
                                onConfirm={(e) => { e?.stopPropagation(); handleDelete(record); }}
                                onCancel={(e) => e?.stopPropagation()}
                                okText="Delete"
                                okButtonProps={{ danger: true }}>
                                <Tooltip title="Delete Account">
                                    <Button type="text" size="small" danger icon={<DeleteOutlined />}
                                        onClick={(e) => e.stopPropagation()} />
                                </Tooltip>
                            </Popconfirm>
                        </>
                    )}
                </Space>
            ),
        },
    ];

    const visibleColumns = role === 'faculty'
        ? columns.filter(col => col.key !== 'actions')
        : columns;

    // expandable config for sub-accounts
    const expandable = {
        expandedRowRender: (record) => {
            if (!record.subAccounts?.length) return <Text type="secondary">No sub-accounts</Text>;
            return (
                <Table
                    columns={subAccountColumns}
                    dataSource={record.subAccounts}
                    rowKey="id"
                    pagination={false}
                    size="small"
                />
            );
        },
        rowExpandable: (record) => record.subAccounts?.length > 0,
    };

    return (
        <div style={{ padding: 16 }}>
            {/* Header */}
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 24 }}>
                <Title level={3} style={{ margin: 0 }}>Accounts</Title>
                {(role === 'admin' || role === 'superuser') && (
                    <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
                        New Account
                    </Button>
                )}
            </div>

            {/* Table / Cards */}
            {isMobile ? (
                <>
                    <Input.Search
                        placeholder="Search by name or owner"
                        allowClear
                        value={mobileSearch}
                        onChange={(e) => setMobileSearch(e.target.value)}
                        style={{ marginBottom: 16 }}
                    />
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        {loading ? (
                            <div style={{ textAlign: "center", padding: 24 }}>Loading...</div>
                        ) : filteredAccounts.length === 0 ? (
                            <div style={{ textAlign: "center", padding: 24 }}>No accounts found</div>
                        ) : (
                            filteredAccounts.map((account) => (
                                <AccountCard key={account.id} account={account} />
                            ))
                        )}
                    </div>
                </>
            ) : (
                <Card style={{ borderRadius: '8px', marginTop: 24 }} styles={{ body: { padding: 0 } }}>
                    <Table
                        columns={visibleColumns}
                        dataSource={accounts}
                        rowKey="id"
                        loading={loading}
                        pagination={{ pageSize: 10 }}
                        scroll={{ x: 900 }}
                        expandable={expandable}
                    />
                </Card>
            )}

            {/* Create / Edit Account Modal */}
            <Modal
                title={editingAccount ? "Edit Account" : "Create New Account"}
                open={modalOpen}
                onOk={handleSubmit}
                onCancel={() => setModalOpen(false)}
                okText={editingAccount ? "Save Changes" : "Create Account"}
                destroyOnHidden
                width={640}
            >
                <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
                    <Form.Item name="accountName" label="Account Name"
                        rules={[{ required: true, message: "Account name is required" }]}>
                        <Input placeholder="e.g. Grant 12345 - CS Research" />
                    </Form.Item>

                    <Form.Item name="ownerID" label="Owner"
                        rules={[{ required: true, message: "Owner is required" }]}>
                        <Select
                            placeholder="Select faculty owner"
                            showSearch
                            optionFilterProp="label"
                            options={Object.entries(userMap)
                                .filter(([uid]) => userRoleMap[uid]?.toLowerCase() === "faculty")
                                .map(([uid, name]) => ({ value: uid, label: name }))}
                            dropdownRender={(menu) => (
                                <>
                                    {menu}
                                    <Divider style={{ margin: '8px 0' }} />
                                    <Button type="text" icon={<UserAddOutlined />} style={{ width: '100%' }}
                                        onClick={() => setUserModalOpen(true)}>
                                        Create New User
                                    </Button>
                                </>
                            )}
                        />
                    </Form.Item>

                    <Form.Item name="initialAmount" label="Initial Amount"
                        rules={[{ required: true, message: "Initial amount required" }]}>
                        <InputNumber min={0} prefix="$" precision={2} style={{ width: "100%" }} placeholder="0.00" />
                    </Form.Item>

                    <Form.Item name="isInactive" label="Freeze Account (Inactive)" valuePropName="checked">
                        <Switch />
                    </Form.Item>

                    {/* Sub-Accounts dynamic list */}
                    <Divider>Sub-Accounts</Divider>

                    {watchedInitial > 0 && (watchedSubs || []).length > 0 && (
                        <>
                            <Alert
                                type={Math.abs(subDiff) < 0.01 ? "success" : "warning"}
                                showIcon
                                style={{ marginBottom: 8 }}
                                message={
                                    Math.abs(subDiff) < 0.01
                                        ? `Sub-accounts total matches initial amount: ${formatCurrency(watchedInitial)}`
                                        : `Sub-accounts total: ${formatCurrency(subTotal)} · Remaining to allocate: ${formatCurrency(subDiff)}`
                                }
                            />
                            {subSpentTotal > 0 && (
                                <Alert
                                    type="info"
                                    showIcon
                                    style={{ marginBottom: 16 }}
                                    message={`Total spent: ${formatCurrency(subSpentTotal)} · Balance: ${formatCurrency((watchedInitial || 0) - subSpentTotal)}`}
                                />
                            )}
                        </>
                    )}

                    <div style={{ marginBottom: 8 }}>
                        <Space style={{ display: 'flex' }}>
                            <Text strong style={{ width: 220, display: 'inline-block' }}>Pool</Text>
                            <Text strong style={{ width: 140, display: 'inline-block' }}>Allocated</Text>
                            <Text strong style={{ width: 140, display: 'inline-block' }}>Spent</Text>
                        </Space>
                    </div>

                    <Form.List name="subAccounts">
                        {(fields, { add, remove }) => (
                            <>
                                {fields.map(({ key, name, ...restField }) => (
                                    <Space key={key} style={{ display: 'flex', marginBottom: 8 }} align="start">
                                        <Form.Item {...restField} name={[name, 'name']}
                                            rules={[{ required: true, message: 'Pool required' }]}>
                                            <Select placeholder="Select pool" style={{ width: 220 }}
                                                options={SUB_ACCOUNT_POOLS.map((p) => ({ value: p, label: p }))} />
                                        </Form.Item>
                                        <Form.Item {...restField} name={[name, 'amount']}
                                            rules={[{ required: true, message: 'Required' }]}>
                                            <InputNumber min={0} prefix="$" precision={2} placeholder="0.00" style={{ width: 140 }} />
                                        </Form.Item>
                                        <Form.Item {...restField} name={[name, 'amountSpent']} initialValue={0}>
                                            <InputNumber min={0} prefix="$" precision={2} placeholder="0.00" style={{ width: 140 }} />
                                        </Form.Item>
                                        {fields.length > 1 && (
                                            <MinusCircleOutlined onClick={() => remove(name)} style={{ marginTop: 8 }} />
                                        )}
                                    </Space>
                                ))}
                                <Form.Item>
                                    <Button type="dashed" onClick={() => add({ name: "", amount: 0, amountSpent: 0 })} block icon={<PlusOutlined />}>
                                        Add Sub-Account
                                    </Button>
                                </Form.Item>
                            </>
                        )}
                    </Form.List>
                </Form>
            </Modal>

            {/* Inline User Creation Modal */}
            <Modal
                title="Create New User"
                open={userModalOpen}
                onOk={handleCreateUser}
                onCancel={() => { setUserModalOpen(false); userForm.resetFields(); }}
                okText="Create User"
                confirmLoading={userCreating}
                destroyOnHidden
            >
                <Form form={userForm} layout="vertical" style={{ marginTop: 16 }}>
                    <Form.Item name="prefix" label="Prefix">
                        <Select placeholder="Select prefix" allowClear
                            options={[
                                { value: "Mr.", label: "Mr." },
                                { value: "Ms.", label: "Ms." },
                                { value: "Mrs.", label: "Mrs." },
                                { value: "Dr.", label: "Dr." },
                            ]}
                        />
                    </Form.Item>
                    <Space style={{ display: 'flex' }}>
                        <Form.Item name="firstName" label="First Name" style={{ flex: 1 }}
                            rules={[{ required: true, message: "First name required" }]}>
                            <Input placeholder="John" />
                        </Form.Item>
                        <Form.Item name="lastName" label="Last Name" style={{ flex: 1 }}
                            rules={[{ required: true, message: "Last name required" }]}>
                            <Input placeholder="Doe" />
                        </Form.Item>
                    </Space>
                    <Form.Item name="email" label="Email"
                        rules={[{ required: true, type: "email", message: "Valid email required" }]}>
                        <Input placeholder="john.doe@utep.edu" />
                    </Form.Item>
                    <Form.Item name="password" label="Password"
                        rules={[{ required: true, min: 6, message: "Password must be at least 6 characters" }]}>
                        <Input.Password placeholder="Minimum 6 characters" />
                    </Form.Item>
                    <Form.Item name="role" label="Role"
                        rules={[{ required: true, message: "Role required" }]}>
                        <Select placeholder="Select role"
                            options={[
                                { value: "faculty", label: "Faculty" },
                                { value: "front_desk", label: "Front Desk" },
                                { value: "admin", label: "Admin" },
                                { value: "new_hire", label: "New Hire" },
                            ]}
                        />
                    </Form.Item>
                </Form>
            </Modal>
        </div>
    );
}
