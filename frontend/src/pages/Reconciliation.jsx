import { useState, useEffect } from "react";
import { Table, Tag, Typography, Card, Row, Col, Space, Spin, theme, message } from "antd";
import { DollarOutlined, BankOutlined, FundOutlined, WalletOutlined } from "@ant-design/icons";
import { db, auth } from "../config/firebaseConfig.js";
import { collection, getDocs } from "firebase/firestore";
import { useThemeMode } from "../contexts/ThemeContext";
import { useNavigate } from "react-router-dom";

const { Title, Text } = Typography;

const STATUS_COLORS = {
    active: "green",
    inactive: "default",
    low: "orange",
    depleted: "volcano",
};

const formatCurrency = (val) =>
    `$${Number(val ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// 10% threshold
const computeStatus = (balance, allocated) => {
    if (balance <= 0) return "depleted";
    if (allocated > 0 && balance <= allocated * 0.1) return "low";
    return "active";
};

export default function Reconciliation() {
    const { isDark } = useThemeMode();
    const { token } = theme.useToken();
    const navigate = useNavigate();
    const [accounts, setAccounts] = useState([]);
    const [transactions, setTransactions] = useState([]);
    const [userMap, setUserMap] = useState({});
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchAll = async () => {
            setLoading(true);
            try {
                const token = await auth.currentUser?.getIdToken();
                const headers = { Authorization: `Bearer ${token}` };

                // fetch accounts, transactions, and users in parallel
                const [acctRes, txRes, usersSnap] = await Promise.all([
                    fetch("/api/accounts/", { headers }),
                    fetch("/api/accounts/transactions/all", { headers }),
                    getDocs(collection(db, "users")),
                ]);

                if (acctRes.ok) {
                    setAccounts(await acctRes.json());
                } else {
                    message.warning("We could load your user list, but the account balances are currently unavailable.");
                }
                if (txRes.ok) {
                    setTransactions(await txRes.json());
                } else {
                    message.info("Heads up: We couldn't load the transaction history for these accounts yet.");
                }

                const map = {};
                usersSnap.docs.forEach((doc) => {
                    const { firstName, lastName } = doc.data();
                    if (firstName || lastName) {
                        map[doc.id] = [firstName, lastName].filter(Boolean).join(" ");
                    }
                });
                setUserMap(map);
            } catch (err) {
                console.error("Failed to fetch reconciliation data:", err);
                message.error("We're having trouble reaching the financial records. Please check your connection and try again.");
                setAccounts([]);
                setTransactions([]);
            } finally {
                setLoading(false);
            }
        };
        fetchAll();
    }, []);

    // group transactions by account_id + sub_account_id
    const txBySubAccount = {};
    transactions.forEach((tx) => {
        const saKey = `${tx.account_id}:${tx.sub_account_id}`;
        if (!txBySubAccount[saKey]) txBySubAccount[saKey] = [];
        txBySubAccount[saKey].push(tx);
    });

    // summary stats
    const totalInitial = accounts.reduce((s, a) => s + (a.initialAmount ?? 0), 0);
    const totalSpent = accounts.reduce((s, a) => s + (a.amountSpent ?? 0), 0);
    const totalBalance = totalInitial - totalSpent;

    // transaction columns for the innermost table
    const txColumns = [
        {
            title: "Date", dataIndex: "timestamp", key: "timestamp", width: 120,
            render: (ts) => {
                if (!ts) return "—";
                const d = ts?._seconds ? new Date(ts._seconds * 1000) : new Date(ts);
                return d.toLocaleDateString();
            },
        },
        {
            title: "Request", dataIndex: "request_id", key: "request_id", width: 120,
            render: (id) => (
                <a onClick={(e) => { e.stopPropagation(); navigate(`/requests/detail/${id}`); }}
                   style={{ cursor: "pointer" }}>
                    {id}
                </a>
            ),
        },
        { title: "Type", dataIndex: "request_type", key: "request_type", width: 140 },
        {
            title: "Debit/Credit", dataIndex: "type", key: "type", width: 100,
            render: (t) => (
                <Tag color={t === "debit" ? "red" : "green"}>{t?.toUpperCase()}</Tag>
            ),
        },
        { title: "Amount", dataIndex: "amount", key: "amount", width: 120, render: formatCurrency },
        {
            title: "Approved By", dataIndex: "performed_by", key: "performed_by",
            render: (uid) => userMap[uid] || "—",
        },
    ];

    // sub-account columns (second expansion level)
    const subAccountColumns = [
        { title: "Sub-Account", dataIndex: "name", key: "name", render: (n) => <Text strong>{n}</Text> },
        { title: "Allocated", dataIndex: "amount", key: "amount", render: formatCurrency },
        { title: "Spent", dataIndex: "amountSpent", key: "amountSpent", render: formatCurrency },
        {
            title: "Remaining", key: "remaining",
            render: (_, sa) => {
                const rem = (sa.amount ?? 0) - (sa.amountSpent ?? 0);
                const color = rem <= 0 ? "red" : (sa.amount > 0 && rem <= sa.amount * 0.1) ? "orange" : undefined;
                return <Text style={color ? { color } : undefined}>{formatCurrency(rem)}</Text>;
            },
        },
        {
            title: "Status", key: "status",
            render: (_, sa) => {
                const rem = (sa.amount ?? 0) - (sa.amountSpent ?? 0);
                const st = computeStatus(rem, sa.amount);
                return <Tag color={STATUS_COLORS[st]}>{st.toUpperCase()}</Tag>;
            },
        },
        {
            title: "Transactions", key: "txCount",
            render: (_, sa) => {
                const key = `${sa._parentAccountId}:${sa.id}`;
                const count = (txBySubAccount[key] || []).length;
                return count > 0 ? <Tag>{count}</Tag> : "—";
            },
        },
    ];

    // account-level columns
    const accountColumns = [
        {
            title: "Account Name", dataIndex: "accountName", key: "accountName",
            render: (name) => <Text strong>{name}</Text>,
        },
        {
            title: "Owner", dataIndex: "ownerID", key: "ownerID",
            render: (uid) => userMap[uid] || "—",
        },
        { title: "Initial Amount", dataIndex: "initialAmount", key: "initialAmount", render: formatCurrency },
        { title: "Spent", dataIndex: "amountSpent", key: "amountSpent", render: formatCurrency },
        {
            title: "Balance", key: "balance",
            render: (_, r) => {
                const bal = (r.initialAmount ?? 0) - (r.amountSpent ?? 0);
                const color = bal <= 0 ? "red" : (r.initialAmount > 0 && bal <= r.initialAmount * 0.1) ? "orange" : undefined;
                return <Text style={color ? { color } : undefined}>{formatCurrency(bal)}</Text>;
            },
        },
        {
            title: "Status", dataIndex: "status", key: "status",
            render: (s) => <Tag color={STATUS_COLORS[s] || "default"}>{(s || "unknown").toUpperCase()}</Tag>,
        },
    ];

    // inject _parentAccountId into sub-accounts for transaction lookup
    const accountsWithParentIds = accounts.map(a => ({
        ...a,
        subAccounts: (a.subAccounts || []).map(sa => ({ ...sa, _parentAccountId: a.id })),
    }));

    if (loading) {
        return (
            <div style={{ textAlign: "center", padding: 80 }}>
                <Spin size="large" tip="Calculating balances and gathering history..."/>
                <div style={{ marginTop: 16 }}>
                    <Text type="secondary">This might take a second if you have a lot of transactions.</Text>
                </div>
            </div>
        );
    }

    return (
        <div style={{ padding: 16 }}>
            <div style={{ marginBottom: 24 }}>
                <Title level={3} style={{ margin: 0 }}>Reconciliation</Title>
                <Text type="secondary">Account balances and approved expense history</Text>
            </div>

            {/* Summary cards — single column on xs, 2x2 on sm/md, 4-across on lg+ */}
            <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
                {[
                    {
                        label: "Total Accounts",
                        icon: <BankOutlined style={{ fontSize: 20, color: token.colorPrimary }} />,
                        value: String(accounts.length),
                    },
                    {
                        label: "Initial Funding",
                        icon: <FundOutlined style={{ fontSize: 20, color: token.colorPrimary }} />,
                        value: formatCurrency(totalInitial),
                    },
                    {
                        label: "Total Spent",
                        icon: <DollarOutlined style={{ fontSize: 20, color: token.colorPrimary }} />,
                        value: formatCurrency(totalSpent),
                        valueColor: totalSpent > 0 ? (isDark ? "#ff7a45" : "#cf1322") : undefined,
                    },
                    {
                        label: "Remaining Balance",
                        icon: <WalletOutlined style={{ fontSize: 20, color: token.colorPrimary }} />,
                        value: formatCurrency(totalBalance),
                        valueColor: totalBalance > 0 ? (isDark ? "#4ade80" : "#3f8600") : "#cf1322",
                    },
                ].map((stat) => (
                    <Col key={stat.label} xs={24} sm={12} md={12} lg={6}>
                        <div
                            style={{
                                display: "flex",
                                flexDirection: "column",
                                gap: 8,
                                padding: "16px 20px",
                                height: "100%",
                                background: token.colorFillAlter,
                                borderRadius: token.borderRadiusLG,
                                border: `1px solid ${token.colorBorderSecondary}`,
                            }}
                        >
                            <Space size={8} align="center">
                                {stat.icon}
                                <Text type="secondary" style={{ whiteSpace: "nowrap" }}>{stat.label}</Text>
                            </Space>
                            <Text strong style={{ fontSize: 24, color: stat.valueColor, whiteSpace: "nowrap" }}>
                                {stat.value}
                            </Text>
                        </div>
                    </Col>
                ))}
            </Row>

            {/* Accounts table with expandable sub-accounts and transactions */}
            <Card style={{ borderRadius: 8 }} styles={{ body: { padding: 0 } }}>
                <Table
                    columns={accountColumns}
                    dataSource={accountsWithParentIds}
                    rowKey="id"
                    //if page loads but there are no accounts
                    locale={{emptyText: "No accounts found. Once an admin sets up funding, they'll show up here for reconciliation."}}
                    pagination={{ pageSize: 10 }}
                    scroll={{ x: 800 }}
                    expandable={{
                        expandedRowRender: (account) => {
                            if (!account.subAccounts?.length) {
                                return <Text type="secondary">No sub-accounts</Text>;
                            }
                            return (
                                <Table
                                    columns={subAccountColumns}
                                    dataSource={account.subAccounts}
                                    rowKey="id"
                                    pagination={false}
                                    size="small"
                                    expandable={{
                                        expandedRowRender: (sa) => {
                                            const key = `${sa._parentAccountId}:${sa.id}`;
                                            const saTx = txBySubAccount[key] || [];
                                            if (!saTx.length) {
                                                return <Text type="secondary">No transactions</Text>;
                                            }
                                            return (
                                                <Table
                                                    columns={txColumns}
                                                    dataSource={saTx}
                                                    rowKey="id"
                                                    pagination={false}
                                                    size="small"
                                                />
                                            );
                                        },
                                        rowExpandable: (sa) => {
                                            const key = `${sa._parentAccountId}:${sa.id}`;
                                            return (txBySubAccount[key] || []).length > 0;
                                        },
                                    }}
                                />
                            );
                        },
                        rowExpandable: (record) => record.subAccounts?.length > 0,
                    }}
                />
            </Card>
        </div>
    );
}
