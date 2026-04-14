import { useState, useEffect } from "react";
import { Table, Tag, Typography } from "antd";
import { db } from "../config/firebaseConfig.js";
import { collection, getDocs, query, where } from "firebase/firestore";
import { useThemeMode, STATUS_COLORS, DUE_DATE_COLORS } from "../contexts/ThemeContext";
import { formatStatus } from "../utils/statusHelpers";
import { useNavigate } from "react-router-dom";

const { Title, Text } = Typography;

export default function Reconciliation() {
    const { isDark } = useThemeMode();
    const navigate = useNavigate();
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
                    where("request_type", "==", "reconciliation")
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
                { text: "Submitted for Processing", value: "submitted_for_processing" },
                { text: "Completed", value: "completed" },
                { text: "Rejected", value: "rejected" },
                { text: "Updated by Requester", value: "updated_by_requester"},
            ],
            onFilter: (value, record) => record.status === value,
            render: (status) => {
                const palette = isDark ? STATUS_COLORS.dark : STATUS_COLORS.light;
                const color = palette[status] || palette._default;
                return isDark && color
                    ? <Tag style={{ color, borderColor: color, background: "transparent" }}>
                        {formatStatus(status)}
                      </Tag>
                    : <Tag color={color}>{formatStatus(status)}</Tag>;
            },
        },
        {
            title: "Due By",
            dataIndex: "dueDate",
            key: "dueDate",
            render: (dueDate, record) => {
                if (!dueDate) return "—";
                const date = dueDate?.toDate ? dueDate.toDate() : new Date(dueDate);
                const palette = isDark ? DUE_DATE_COLORS.dark : DUE_DATE_COLORS.light;
                const terminalStatuses = new Set(["approved", "completed", "rejected", "submitted_for_processing"]);

                if (terminalStatuses.has(record.status)) {
                    const color = palette.resolved;
                    return isDark
                        ? <Tag style={{ color, borderColor: color, background: "transparent" }}>{date.toLocaleDateString()}</Tag>
                        : <Tag color={color}>{date.toLocaleDateString()}</Tag>;
                }

                const diffInDays = Math.ceil((date.getTime() - Date.now()) / (1000 * 3600 * 24));
                const urgency = diffInDays < 0 ? "overdue" : diffInDays < 2 ? "soon" : "safe";
                const color = palette[urgency];

                return isDark
                    ? <Tag style={{ color, borderColor: color, background: "transparent" }}>{date.toLocaleDateString()}</Tag>
                    : <Tag color={color}>{date.toLocaleDateString()}</Tag>;
            },
        },
    ];

    return (
        <div style={{ padding: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 24 }}>
                <Title level={3} style={{ margin: 0 }}>
                    Reconciliation
                </Title>
            </div>

            <Table
                columns={columns}
                dataSource={data}
                rowKey="id"
                loading={loading}
                pagination={{ pageSize: 10 }}
                scroll={{ x: 800 }}
                style={{ marginTop: 24 }}
                onRow={(record) =>({
                    onClick:() => navigate(`/requests/detail/${record.id}`),
                    style: { cursor: "pointer"},
                })}
            />
        </div>
    );
}
