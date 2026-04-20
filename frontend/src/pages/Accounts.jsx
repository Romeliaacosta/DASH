import { useState,useEffect, } from "react";
import { Table, Tag, Button, Typography, Modal, Form, Input, InputNumber, Select, message, theme, Space, Popconfirm, Tooltip, Card, Grid, Switch } from "antd";
import { useAuth } from '../contexts/AuthContext';
import { PlusOutlined, EditOutlined, DeleteOutlined, SearchOutlined } from "@ant-design/icons";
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

// ---Fetch Accounts---

export default function Accounts(){
    const {token} = theme.useToken();
    const { role } = useAuth();

    const screens = Grid.useBreakpoint();
    const isMobile = !screens.md;

    const [accounts, setAccounts]     = useState([]);
    const [loading, setLoading]       = useState(false);
    const [modalOpen, setModalOpen]   = useState(false);
    const [editingAccount, setEditing] = useState(null);
    const [mobileSearch, setMobileSearch] = useState("");
    const[userMap, setUserMap] = useState({});


    const [form] = Form.useForm();

    const fetchAccounts = async () => {
        setLoading(true);
        try{
            const currentUser = auth.currentUser;
            const idToken = await currentUser.getIdToken();

            const res = await fetch(`${API_BASE}/accounts/`, {
                headers: {Authorization: `Bearer ${idToken}`},
            });
            if (!res.ok) throw new Error("Failed to fetch accounts");
            const data = await res.json();
            setAccounts(data);
        } catch (err){
            console.error("Error fetching accounts:", err);
            message.error("Could not load accounts.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const fetchUsers = async () => {
            try{
                const snapshot = await getDocs(collection(db, "users"));
                const map = {};
                snapshot.docs.forEach((doc) => {
                    const {firstName, lastName} = doc.data();
                    if (firstName || lastName) {
                        map[doc.id] = [firstName, lastName].filter(Boolean).join(" ");
                    }
                });
                setUserMap(map);
            } catch (err){
                console.error("Failed to fetch user:", err);
            }
        };
        fetchUsers();
    }, []);

    useEffect(() => {
        fetchAccounts();
    }, []);

    const handleDelete = async (record) => {
        try {
            const currentUser = auth.currentUser;
            const idToken = await currentUser.getIdToken();
            const res = await fetch(`${API_BASE}/accounts/${record.id}`, {
                method: "DELETE",
                headers: { Authorization: `Bearer ${idToken}` },
            });
            if (!res.ok) throw new Error("Delete failed");
            message.success("Account deleted successfully.");
            fetchAccounts();
        } catch (err) {
            console.error("Delete error:", err);
            message.error("Could not delete account. Try again.");
        }
    };

// Auto-compute status from balance — Inactive is kept as manual override only
    const computeStatus = (balance, currentStatus) => {
        if (currentStatus === "inactive") return "inactive";
        if (balance <= 0) return "depleted";
        if (balance <= 500) return "low";
        return "active";
    };

// ---Open modal for create or edit---
    const openCreate = () => {
        setEditing(null);
        form.resetFields();
        setModalOpen(true);
    };

    const openEdit = (record) => {
        setEditing(record);
        form.setFieldsValue({
            accountName: record.accountName,
            ownerID: record.ownerID,
            initialAmount: record.initialAmount,
            amountSpent: record.amountSpent,
            isInactive: record.status === "inactive",
        });
        setModalOpen(true);
    };

    // ---CREATE or PATCH Submit---
    const handleSubmit = async () => {
        try{
            const values = await form.validateFields();
            const currentUser = auth.currentUser;
            const idToken = await currentUser.getIdToken();

            const currentBalance = (values.initialAmount ?? 0) - (values.amountSpent ?? 0);
            const status = computeStatus(currentBalance, values.isInactive ? "inactive" : null);
            const payload = { ...values, currentBalance, status };
           
            if (editingAccount){
                //PATCH
                const res = await fetch(`${API_BASE}/accounts/${editingAccount.id}`, {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${idToken}`,
                    },
                    body: JSON.stringify(payload),
                });
                if (!res.ok) throw new Error("Update failed");
                message.success("Account updated successfully.");
            } else{
                //POST
                const res = await fetch(`${API_BASE}/accounts/`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${idToken}`,
                    },
                    body: JSON.stringify(payload),
            });
            if (!res.ok) throw new Error("Create failed");
            message.success("Account created successfully.");
        }

        setModalOpen(false);
        fetchAccounts();
        } catch (err) {
            console.error("Submit error:", err);
            message.error("Something went wrong. Try again.");
        }
    };

    const AccountCard = ({ account }) => {
        const balance = (account.initialAmount ?? 0) - (account.amountSpent ?? 0);
        const balanceColor = balance < 0 ? token.colorError : balance < 500 ? token.colorWarning : token.colorText;
        return (
            <Card size="small" styles={{ body: {padding: 16} }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center"}}>
                    <Text strong>{account.accountName}</Text>
                    <Tag color={STATUS_COLORS[account.status] || "default"}>
                        {(account.status || "unknown").toUpperCase()}
                    </Tag>
                </div>
                <Text type="secondary" style={{ display:"block", marginTop: 4, fontSize: 13}}>
                    {userMap[account.ownerID] || "—"}
                </Text>
                <div style={{ marginTop: 8, fontSize: 13 }}>
                    <Text type="secondary">Initial: </Text>
                    <Text>${Number(account.initialAmount ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2 })}</Text>
                    {"  ·  "}
                    <Text type="secondary">Spent: </Text>
                    <Text>${Number(account.amountSpent ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2 })}</Text>
                    {"  ·  "}
                    <Text type="secondary">Balance: </Text>
                    <Text style={{ color: balanceColor }}>
                        ${Number(balance).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                    </Text>                    
                </div>
                <Space style={{ marginTop: 12}}>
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
                                okButtonProps={{ danger: true }} >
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
            return(
              a.accountName?.toLowerCase().includes(q) ||
              ownerName.includes(q)                
            )
        })
    : accounts;
// --- Table ---
  const columns = [
    {
        title: "Account Name",
        dataIndex: "accountName",
        key: "accountName",
        sorter: (a, b) => a.accountName.localeCompare(b.accountName),
        render: (name) => <Text strong>{name}</Text>,
        ...getSearchFilterProps("accountName"),
    },
    {
        title: "Owner",
        dataIndex: "ownerID",
        key: "ownerID",
        render: (id) => <Text type="secondary">{userMap[id] || "—"}</Text>,
        ...getOwnerSearchFilterProps(userMap),
    },
    {
        title: "Initial Amount",
        dataIndex: "initialAmount",
        key: "initialAmount",
        sorter: (a, b) => a.initialAmount - b.initialAmount,
        render: (val) => `$${Number(val ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2 })}`,
    },
    {
        title: "Amount Spent",
        dataIndex: "amountSpent",
        key: "amountSpent",
        sorter: (a,b) => a.amountSpent - b.amountSpent,
        render: (val) => `$${Number(val ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2 })}`,
    
    },
    {
        title: "Balance",
        key: "balance",
        sorter: (a, b) =>
            (a.initialAmount - a.amountSpent) - (b.initialAmount - b.amountSpent),
        render: (_, record) => {
            const balance = (record.initialAmount ?? 0) - (record.amountSpent ?? 0);
            const color = balance < 0 ? token.colorError : balance < 500 ? token.colorWarning : token.colorText;
            return (
                <Text style={{ color }}>
                    ${Number(balance).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                </Text>
            );
        },
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      filters: [
        { text: "Active",   value: "active" },
        { text: "Inactive", value: "inactive" },
        { text: "Low",      value: "low" },
        { text: "Depleted", value: "depleted" },
      ],
      onFilter: (value, record) => record.status === value,
      render: (status) => (
        <Tag color={STATUS_COLORS[status] || "default"}>
          {(status || "unknown").toUpperCase()}
        </Tag>
      ),
    },
    {
      title: "Last Updated",
      dataIndex: "lastUpdated",
      key: "lastUpdated",
      render: (val) => {
        if (!val) return "—";
        const date = val?._seconds
          ? new Date(val._seconds * 1000)
          : new Date(val);
        return date.toLocaleDateString();
      },
    },
    {
        title: "Actions",
        key: "actions",
        render: (_, record) => (
            <Space>
                {(role === 'admin' || role === 'superuser') && (
                    <>
                        <Tooltip title="Edit Account">
                            <Button
                                type="text"
                                size="small"
                                icon={<EditOutlined />}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    openEdit(record);
                                }}
                            />
                        </Tooltip>
                        <Popconfirm
                            title="Delete this account?"
                            description="This action cannot be undone."
                            onConfirm={(e) => {
                                e?.stopPropagation();
                                handleDelete(record);
                            }}
                            onCancel={(e) => e?.stopPropagation()}
                            okText="Delete"
                            okButtonProps={{ danger: true }}
                        >
                            <Tooltip title="Delete Account">
                                <Button
                                    type="text"
                                    size="small"
                                    danger
                                    icon={<DeleteOutlined />}
                                    onClick={(e) => e.stopPropagation()}
                                />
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

    // --- Render ---

    return (
        <div style={{ padding: 16}}>
            {/* Header*/}
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 24}}>
                <Title level={3} style={{ margin: 0}}>
                    Accounts
                </Title>
                {(role === 'admin' || role === 'superuser') && (
                <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
                    New Account
                </Button>
                )}
            </div>

            {/* Table */}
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
                    />
                </Card>
            )}
            {/* Create / Edit Modal */}
            <Modal
                title={editingAccount ? "Edit Account" : "Create New Account"}
                open={modalOpen}
                onOk={handleSubmit}
                onCancel={() => setModalOpen(false)}
                okText={editingAccount ? "Save Changes" : "Create Account"}
                destroyOnHidden
            >
                <Form form={form} layout="vertical" style={{ marginTop: 16}}>
                    <Form.Item
                        name="accountName"
                        label="Account Name"
                        rules={[{required: true, message: "Account name is required"}]}
                    >
                        <Input placeholder="e.g. Grant 123 - Research Fund"/>
                    </Form.Item>
                
                    <Form.Item
                        name= "ownerID"
                        label="Owner"
                        rules={[{ required: true, message: "Owner ID required"}]}
                    >
                        <Select
                            placeholder="Select owner"
                            showSearch
                            optionFilterProp="label"
                            options={Object.entries(userMap).map(([uid, name]) => ({
                                value: uid,
                                label: name,
                            }))}
                        />
                    </Form.Item>

                    <Form.Item
                        name="initialAmount"
                        label="Initial Amount"
                        rules={[{ required: true, message: "Initial amount required"}]}
                    >
                        <InputNumber
                            min={0}
                            prefix="$"
                            style={{ width: "100%"}}
                            placeholder= "0.00"
                        />
                    </Form.Item>
                    
                    <Form.Item
                        name="amountSpent"
                        label="Amount Spent"
                        rules={[{ required: true, message: "Amount spent required"}]}
                    >
                        <InputNumber
                            min={0}
                            prefix="$"
                            style={{ width: "100%" }}
                            placeholder="0.00"
                        />
                    </Form.Item>

                    <Form.Item
                        name="isInactive"
                        label="Freeze Account (Inactive)"
                        valuePropName="checked"
                    >
                        <Switch />
                    </Form.Item>
                </Form>
            </Modal>
        </div>
    );
}
