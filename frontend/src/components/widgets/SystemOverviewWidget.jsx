// SystemOverviewWidget — superuser-only dashboard card showing user and request
// counts at a glance. Gives the superuser a quick picture of system health.
import { useEffect, useState } from "react";
import { Card, Col, Row, Spin, Statistic, Typography, theme, message } from "antd";
import { TeamOutlined, FileTextOutlined, CheckCircleOutlined, StopOutlined } from "@ant-design/icons";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../../config/firebaseConfig";

const { Text } = Typography;

export default function SystemOverviewWidget() {
    const { token } = theme.useToken();
    const [loading, setLoading] = useState(true);
    const [stats, setStats] = useState({
        totalUsers: 0,
        activeUsers: 0,
        inactiveUsers: 0,
        roleCounts: {},
        totalRequests: 0,
    });

    useEffect(() => {
        const fetchStats = async () => {
            setLoading(true);
            try {
                // fetch all users
                const usersSnap = await getDocs(collection(db, "users"));
                const users = usersSnap.docs.map((doc) => doc.data());

                const activeUsers = users.filter((u) => u.isActive !== false).length;
                const inactiveUsers = users.length - activeUsers;

                // count users by role
                const roleCounts = {};
                users.forEach((u) => {
                    const role = u.role || "unknown";
                    roleCounts[role] = (roleCounts[role] || 0) + 1;
                });

                // fetch request counts from both collections
                const [reqSnap, travelSnap] = await Promise.all([
                    getDocs(collection(db, "requests")),
                    getDocs(collection(db, "travel_authorization_request")),
                ]);
                const totalRequests = reqSnap.size + travelSnap.size;

                setStats({
                    totalUsers: users.length,
                    activeUsers,
                    inactiveUsers,
                    roleCounts,
                    totalRequests,
                });
            } catch (err) {
                console.error("SystemOverviewWidget fetch error:", err);
                message.error("We couldn't aggregate the system metrics. Please check your connection to the database.");
                setStats(null);
            } finally {
                setLoading(false);
            }
        };
        fetchStats();
    }, []);

    const roleLabelMap = {
        superuser: "Super Users",
        admin: "Administrators",
        front_desk: "Front Desk",
        faculty: "Faculty",
        new_hire: "New Hires",
    };

    if (loading) {
        return (
            <Card title="System Overview">
                <div style={{ textAlign: "center", padding: 24 }}><Spin /></div>
            </Card>
        );
    }
    //if stats is null due to an error
    if (!stats) {
        return (
            <Card title="System Overview">
                <div style={{ textAlign: "center", padding: 24 }}>
                    <Text type="danger">Metrics unavailable</Text>
                    <br />
                    <Text type="secondary" style={{ fontSize: 12 }}>
                        The system had trouble summarizing the data. Try refreshing the page.
                    </Text>
                </div>
            </Card>
        );
    }

    return (
        <Card title="System Overview">
            <Row gutter={[16, 16]}>
                <Col xs={12} sm={6} style={{ textAlign: 'center' }}>
                    <Statistic
                        title="Total Users"
                        value={stats.totalUsers}
                        prefix={<TeamOutlined />}
                    />
                </Col>
                <Col xs={12} sm={6} style={{ textAlign: 'center' }}>
                    <Statistic
                        title="Active"
                        value={stats.activeUsers}
                        prefix={<CheckCircleOutlined />}
                        valueStyle={{ color: token.colorSuccess }}
                    />
                </Col>
                <Col xs={12} sm={6} style={{ textAlign: 'center' }}>
                    <Statistic
                        title="Inactive"
                        value={stats.inactiveUsers}
                        prefix={<StopOutlined />}
                        valueStyle={{ color: stats.inactiveUsers > 0 ? token.colorError : undefined }}
                    />
                </Col>
                <Col xs={12} sm={6} style={{ textAlign: 'center' }}>
                    <Statistic
                        title="Total Requests"
                        value={stats.totalRequests}
                        prefix={<FileTextOutlined />}
                    />
                </Col>
            </Row>

            {/* users by role breakdown */}
            <div style={{ marginTop: 20 }}>
                <Text type="secondary" style={{ fontSize: 13 }}>Users by Role</Text>
                <Row gutter={[12, 8]} style={{ marginTop: 8 }}>
                    {Object.entries(stats.roleCounts).map(([role, count]) => (
                        <Col xs={12} sm={8} key={role}>
                            <Text style={{ fontSize: 16 }}>
                                {roleLabelMap[role] || role}: <Text strong>{count}</Text>
                            </Text>
                        </Col>
                    ))}
                </Row>
            </div>
        </Card>
    );
}
