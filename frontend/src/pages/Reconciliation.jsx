import { useState, useEffect } from "react";
import { Table, Tag, Typography, theme } from "antd";
import { db } from "../config/firebaseConfig.js";
import { collection, getDocs, query, where } from "firebase/firestore";

const { Title, Text } = Typography;

const STATUS_COLORS = {
    submitted: "blue",
    under_review: "orange",
    pending_info: "purple",
    approved: "green",
    submitted_for_processing: "cyan",
    completed: "green",
    rejected: "volcano",
};

const formatStatus = (status) =>
    (status || "unknown").replace(/_/g, " ").toUpperCase();

export default function Reconciliation() {
    const { token } = theme.useToken();

    const [data, setData] = useState([]);
    const [loading, setLoading] = useState(true);
    const [userMap, setUserMap] = useState({});

    // Build uid → display name map from users collection
    useEffect(() => {
        const fetchUsers = async () => {
            try {
                const snapshot = await getDocs(collection(db, "users"));
                const map = {};
                snapshot.docs.forEach((doc) => {
                    const { firstName, lastName } = doc.data();
                    if (firstName || lastName) {
                        map[doc.id] = [firstName, lastName].filter(Boolean).join(" ");
                    }
                });
                setUserMap(map);
            } catch (err) {
                console.error("Failed to fetch users:", err);
            }
        };
        fetchUsers();
    }, []);

    // Fetch all reconciliation requests from Firestore
    useEffect(() => {
        const fetchData = async () => {
            setLoading(true);
            try {
                const q = query(
                    collection(db, "requests"),
                    where("request_type", "==", "reconcilliation")
                );
                const snapshot = await getDocs(q);
                const results = snapshot.docs.map((doc) => ({
                    id: doc.id,
                    ...doc.data(),
                }));
                setData(results);
            } catch (err) {
                console.error("Failed to fetch reconciliation data:", err);
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, []);

    const columns = [
        {
            title: "ID",
            dataIndex: "id",
            key: "id",
            width: "20%",
            render: (id) => <Text type="secondary">{id}</Text>,
        },
        {
            title: "Requester",
            dataIndex: "requester",
            key: "requester",
            render: (uid) => userMap[uid] || "—",
        },
        {
            title: "Assignee",
            dataIndex: "assignee",
            key: "assignee",
            render: (uid) => userMap[uid] || "—",
        },
        {
            title: "Status",
            dataIndex: "status",
            key: "status",
            filters: [
                { text: "Submitted", value: "submitted" },
                { text: "Under Review", value: "under_review" },
                { text: "Pending Info", value: "pending_info" },
                { text: "Approved", value: "approved" },
                { text: "Completed", value: "completed" },
                { text: "Rejected", value: "rejected" },
            ],
            onFilter: (value, record) => record.status === value,
            render: (status) => (
                <Tag color={STATUS_COLORS[status] || "default"}>
                    {formatStatus(status)}
                </Tag>
            ),
        },
        {
            title: "Due By",
            dataIndex: "dueDate",
            key: "dueDate",
            render: (dueDate, record) => {
                if (!dueDate) return "—";
                const date = dueDate?.toDate ? dueDate.toDate() : new Date(dueDate);
                const terminalStatuses = new Set(["approved", "completed", "rejected"]);
                if (terminalStatuses.has(record.status)) {
                    return <Tag color="default">{date.toLocaleDateString()}</Tag>;
                }
                const diffInDays = Math.ceil((date.getTime() - Date.now()) / (1000 * 3600 * 24));
                const color = diffInDays < 0 ? "volcano" : diffInDays <= 3 ? "orange" : "green";
                return <Tag color={color}>{date.toLocaleDateString()}</Tag>;
            },
        },
    ];

    return (
        <div style={{ padding: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 24 }}>
                <div>
                    <Title level={3} style={{ margin: 0, color: token.colorText }}>
                        Reconciliation
                    </Title>
                </div>
            </div>

            <Table
                columns={columns}
                dataSource={data}
                rowKey="id"
                loading={loading}
                pagination={{ pageSize: 10 }}
                scroll={{ x: 800 }}
                style={{ marginTop: 24 }}
            />
        </div>
    );
}