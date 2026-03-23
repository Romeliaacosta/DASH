import { useState,useEffect } from "react";
import { Table, Tag, Button, Typography, Modal, Form, Input, InputNumber, Select, message, theme, Space} from "antd";
import { PlusOutlined, EditOutlined } from "@ant-design/icons";
import { auth } from "../config/firebaseConfig.js";

const { Title, Text } = Typography;
const { Option } = Select;

const STATUS_COLORS = {
    active: "green",
    inactive: "default",
    low: "orange",
    depleted: "volcano",
};

// ---Fethch Accounts---

export default function Accounts(){
    const {token} = theme.useToken();

    const [accounts, setAccounts]     = useState([]);
    const [loading, setLoading]       = useState(false);
    const [modalOpen, setModalOpen]   = useState(false);
    const [editingAccount, setEditing] = useState(null);


    const [form] = Form.useForm();

    const fetchAccounts = async () => {
        setLoading(true);
        try{
            const currentUser = auth.currentUser;
            const token = await currentUser.getIdToken();

            const res = await fetch("http://localhost:8000/api/accounts/", {
                headers: {Authorization: `Bearer ${token}`},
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

    const[userMap, setUserMap] = useState({});
    useEffect(() => {
        const fetchUsers = async () => {
            try{
                const{ getDocs, collection} = await import("firebase/firestore");
                const { db } = await import("../config/firebaseConfig.js");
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
            currentBalance: record.currentBalance,
            amountSpent: record.amountSpent,
            status: record.status,
        });
        setModalOpen(true);
    };

    // ---CREATE or PATCH Sumbmit---
    const handleSubmit = async () => {
        try{
            const values = await form.validateFields();
            const currentUser = auth.currentUser;
            const idToken = await currentUser.getIdToken();
            
            if (editingAccount){
                //PATCH
                const res = await fetch(`http://localhost:8000/api/accounts/${editingAccount.id}`, {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${idToken}`,
                    },
                    body: JSON.stringify(values),
                });
                if (!res.ok) throw new Error("Update failed");
                message.success("Account updated successfully.");
            } else{
                //POST
                const res = await fetch("http://localhost:8000/api/accounts/", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${idToken}`,
                    },
                    body: JSON.stringify(values),
            });
            if (!res.ok) throw new Error("Create failed");
            message.success("Account created successfully.");
        }

        setModalOpen(false);
        fetchAccounts();
        } catch (err) {
            console.error("Submit error:", err);
            message.error("Something went wront. Try again.");
        }
    };
// --- Table ---

  const columns = [
    {
      title: "Account Name",
      dataIndex: "accountName",
      key: "accountName",
      sorter: (a, b) => a.accountName.localeCompare(b.accountName),
      render: (name) => <Text strong>{name}</Text>,
    },
    {
      title: "Owner ID",
      dataIndex: "ownerID",
      key: "ownerID",
      render: (id) => <Text type="secondary">{userMap[id] || id || "—"}</Text>,
    },
    {
      title: "Initial Amount",
      dataIndex: "initialAmount",
      key: "initialAmount",
      sorter: (a, b) => a.initialAmount - b.initialAmount,
      render: (val) => `$${Number(val ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2 })}`,
    },
    {
      title: "Current Balance",
      dataIndex: "currentBalance",
      key: "currentBalance",
      sorter: (a, b) => a.currentBalance - b.currentBalance,
      render: (val) => {
        const color = val < 0 ? "volcano" : val < 500 ? "orange" : token.colorText;
        return (
          <Text style={{ color }}>
            ${Number(val ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2 })}
          </Text>
        );
      },
    },
    {
      title: "Amount Spent",
      dataIndex: "amountSpent",
      key: "amountSpent",
      sorter: (a, b) => a.amountSpent - b.amountSpent,
      render: (val) => `$${Number(val ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2 })}`,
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
      title: "",
      key: "actions",
      render: (_, record) => (
        <Button
          size="small"
          icon={<EditOutlined />}
          onClick={(e) => {
            e.stopPropagation();
            openEdit(record);
          }}
        >
          Edit
        </Button>
      ),
    },
  ];

    // --- Render ---

    return (
        <div style={{ padding: 16}}>
            {/* Header*/}
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 24}}>
                <Title level={3} style={{ margin: 0}}>
                    Accounts
                </Title>
                <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
                    New Account
                </Button>
            </div>

            {/* Table */}
            <Table
                columns={columns}
                dataSource={accounts}
                rowKey="id"
                loading={loading}
                pagination={{ pageSize: 10 }}
                scroll={{ x: 900 }}
            />

            {/* Create / Edit Modal */}
            <Modal
                title={editingAccount ? "Edit Account" : "Create New Account"}
                open={modalOpen}
                onOk={handleSubmit}
                onCancel={() => setModalOpen(false)}
                okText={editingAccount ? "Save Changes" : "Create Account"}
                destroyOnClose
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
                        label="Owner ID"
                        rules={[{ required: true, message: "Owner ID required"}]}
                    >
                        <Input placeholder="Use UID"/>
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
                        name="currentBalance"
                        label="Current Balance"
                        rules= {[{required: true, message: "Current balance required" }]}
                    >
                        <InputNumber
                            prefix="$"
                            style={{ width: "100%" }}
                            placeholder="0.00"  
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
                        name="status"
                        label="Status"
                        rules={[{ required: true, message: "Status required"}]}
                    >
                        <Select placeholder="Select status">
                            <Option value="active">Active</Option>
                            <Option value="inactive">Inactive</Option>
                            <Option value="low">Low</Option>
                            <Option value="depleted">Depleted</Option>                   
                        </Select>
                    </Form.Item>
                </Form>
            </Modal>
        </div>
    );
}