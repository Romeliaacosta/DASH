// AuditLogWidget — superuser-only dashboard card showing recent
// activity. Reads from the activity_log Firestore collection.
import { useEffect, useState } from "react";
import { Button, Card, List, Spin, Tag, Typography, Empty } from "antd";
import { HistoryOutlined, RightOutlined } from "@ant-design/icons";
import { collection, getDocs, query, orderBy, limit } from "firebase/firestore";
import { useNavigate } from "react-router-dom";
import { db } from "../../config/firebaseConfig";
import { useThemeMode, ACTION_COLORS } from "../../contexts/ThemeContext";

const { Text } = Typography;

// Mirror of the full map in pages/AuditLog.jsx — keep these in sync until
// we extract a shared module.
const ACTION_CONFIG = {
    // User management
    user_created:                    { category: "created", label: "User Created" },
    user_updated:                    { category: "updated", label: "User Updated" },
    user_disabled:                   { category: "deleted", label: "User Disabled" },
    // Requests
    request_created:                 { category: "created", label: "Request Created" },
    request_updated:                 { category: "updated", label: "Request Updated" },
    request_approved:                { category: "created", label: "Request Approved" },
    request_rejected:                { category: "deleted", label: "Request Rejected" },
    request_status_changed:          { category: "updated", label: "Request Status Changed" },
    request_comment_added:           { category: "comment", label: "Comment Added" },
    // Accounts
    account_created:                 { category: "created", label: "Account Created" },
    account_updated:                 { category: "updated", label: "Account Updated" },
    account_deleted:                 { category: "deleted", label: "Account Deleted" },
    account_credited:                { category: "created", label: "Account Credited" },
    account_debited:                 { category: "updated", label: "Account Debited" },
    // Inventory
    inventory_item_created:          { category: "created", label: "Inventory Item Created" },
    inventory_item_updated:          { category: "updated", label: "Inventory Item Updated" },
    inventory_item_deleted:          { category: "deleted", label: "Inventory Item Deleted" },
    inventory_asset_created:         { category: "created", label: "Asset Created" },
    inventory_asset_deleted:         { category: "deleted", label: "Asset Deleted" },
    inventory_asset_checked_in:      { category: "updated", label: "Asset Checked In" },
    inventory_asset_checked_out:     { category: "updated", label: "Asset Checked Out" },
    inventory_quantity_checked_in:   { category: "updated", label: "Quantity Checked In" },
    inventory_quantity_checked_out:  { category: "updated", label: "Quantity Checked Out" },
};

export default function AuditLogWidget() {
    const navigate = useNavigate();
    const { isDark } = useThemeMode();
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
            second: "2-digit",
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
                        const config = ACTION_CONFIG[entry.action] || { category: "_default", label: entry.action };
                        const palette = isDark ? ACTION_COLORS.dark : ACTION_COLORS.light;
                        const color = palette[config.category] || palette._default;
                        const actorName = entry.actorUid ? (userMap[entry.actorUid] || "Unknown") : "System";

                        return (
                            <List.Item style={{ padding: "8px 0" }}>
                                <div style={{ width: "100%" }}>
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                        <span>
                                            {isDark && color
                                                ? <Tag style={{ color, borderColor: color, background: "transparent", marginRight: 8 }}>{config.label}</Tag>
                                                : <Tag color={color} style={{ marginRight: 8 }}>{config.label}</Tag>
                                            }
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
