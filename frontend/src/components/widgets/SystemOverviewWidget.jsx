// SystemOverviewWidget — superuser-only dashboard card showing user and request
// counts at a glance. Gives the superuser a quick picture of system health.
import { useEffect, useState } from "react";
import { Card, Col, Row, Spin, Statistic, Typography, theme, message } from "antd";
import { TeamOutlined, FileTextOutlined, CheckCircleOutlined, StopOutlined } from "@ant-design/icons";
import { collection, getCountFromServer, query, where } from "firebase/firestore";
import { db } from "../../config/firebaseConfig";

const { Text } = Typography;

// Roles we count individually — anything else falls into the "unknown" bucket
// computed as (total users) - (sum of known role counts)
const ROLES = ["superuser", "admin", "front_desk", "faculty", "new_hire"];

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
                const usersCol = collection(db, "users");

                // Run every count query in parallel. getCountFromServer is an aggregation
                // query — it returns just the count without pulling the underlying docs,
                // so the cost is ~1 read per query regardless of collection size.
                const [
                    totalUsersAgg,
                    inactiveUsersAgg,
                    requestsAgg,
                    travelAgg,
                    ...roleAggs
                ] = await Promise.all([
                    getCountFromServer(usersCol),
                    getCountFromServer(query(usersCol, where("isActive", "==", false))),
                    getCountFromServer(collection(db, "requests")),
                    getCountFromServer(collection(db, "travel_authorization_request")),
                    ...ROLES.map((role) =>
                        getCountFromServer(query(usersCol, where("role", "==", role)))
                    ),
                ]);

                const totalUsers = totalUsersAgg.data().count;
                const inactiveUsers = inactiveUsersAgg.data().count;
                // Match the previous semantic: any user without isActive=false is "active"
                const activeUsers = totalUsers - inactiveUsers;
                const totalRequests = requestsAgg.data().count + travelAgg.data().count;

                const roleCounts = {};
                let knownRoleSum = 0;
                ROLES.forEach((role, i) => {
                    const count = roleAggs[i].data().count;
                    knownRoleSum += count;
                    if (count > 0) roleCounts[role] = count;
                });
                // Surface anyone whose role is missing or not in the known list
                const unknown = totalUsers - knownRoleSum;
                if (unknown > 0) roleCounts.unknown = unknown;

                setStats({
                    totalUsers,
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
