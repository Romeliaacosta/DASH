// AuditLogWidget — superuser-only dashboard card showing recent user
// management actions. Reads from the activity_log Firestore collection
// written by the backend users.py endpoints.
// Sprint 5 TODO: activity_log will also include request actions
import { useEffect, useState } from "react";
import { Button, Card, List, Spin, Tag, Typography, Empty } from "antd";
import { HistoryOutlined, RightOutlined } from "@ant-design/icons";
import { collection, getDocs, query, orderBy, limit } from "firebase/firestore";
import { useNavigate } from "react-router-dom";
import { db } from "../../config/firebaseConfig";

const { Text } = Typography;

const ACTION_CONFIG = {
    user_created:  { color: "green",   label: "Created" },
    user_updated:  { color: "blue",    label: "Updated" },
    user_disabled: { color: "volcano", label: "Disabled" },
};

export default function AuditLogWidget() {
    const navigate = useNavigate();
    const [logs, setLogs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [userMap, setUserMap] = useState({});

    useEffect(() => {
        const fetchData = async () => {
            setLoading(true);
            try {
                // build uid -> name map for displaying who did what
                const usersSnap = await getDocs(collection(db, "users"));
                const map = {};
                usersSnap.docs.forEach((doc) => {
                    const { firstName, lastName } = doc.data();
                    if (firstName || lastName) {
                        map[doc.id] = [firstName, lastName].filter(Boolean).join(" ");
                    }
                });
                setUserMap(map);

                // fetch the 10 most recent activity log entries for the dashboard preview
                const q = query(
                    collection(db, "activity_log"),
                    orderBy("timestamp", "desc"),
                    limit(10)
                );
                const logsSnap = await getDocs(q);
                const entries = logsSnap.docs.map((doc) => ({
                    id: doc.id,
                    ...doc.data(),
                }));
                setLogs(entries);
            } catch (err) {
                console.error("AuditLogWidget fetch error:", err);
                setLogs([]);
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, []);

    const formatTimestamp = (ts) => {
        if (!ts) return "";
        const date = ts.toDate ? ts.toDate() : new Date(ts);
        return date.toLocaleString("en-US", {
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
        });
    };

    return (
        <Card
            title={
                <span>
                    <HistoryOutlined style={{ marginRight: 8 }} />
                    Audit Log
                </span>
            }
            extra={
                <Button type="link" size="small" icon={<RightOutlined />} onClick={() => navigate("/audit-log")}>
                    View All
                </Button>
            }
        >
            {loading ? (
                <div style={{ textAlign: "center", padding: 24 }}><Spin /></div>
            ) : logs.length === 0 ? (
                <Empty description="No activity recorded yet" image={Empty.PRESENTED_IMAGE_SIMPLE} />
            ) : (
                <List
                    size="small"
                    dataSource={logs}
                    renderItem={(entry) => {
                        const config = ACTION_CONFIG[entry.action] || { color: "default", label: entry.action };
                        const actorName = entry.actorUid ? (userMap[entry.actorUid] || "Unknown") : "System";

                        return (
                            <List.Item style={{ padding: "8px 0" }}>
                                <div style={{ width: "100%" }}>
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                        <span>
                                            <Tag color={config.color} style={{ marginRight: 8 }}>{config.label}</Tag>
                                            <Text strong style={{ fontSize: 16 }}>{entry.targetName || "Unknown"}</Text>
                                        </span>
                                        <Text type="secondary" style={{ fontSize: 13 }}>
                                            {formatTimestamp(entry.timestamp)}
                                        </Text>
                                    </div>
                                    <div style={{ marginTop: 4 }}>
                                        <Text type="secondary" style={{ fontSize: 13 }}>
                                            by {actorName}
                                            {entry.details ? ` — ${entry.details}` : ""}
                                        </Text>
                                    </div>
                                </div>
                            </List.Item>
                        );
                    }}
                />
            )}
        </Card>
    );
}
