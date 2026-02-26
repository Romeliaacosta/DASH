import { useNavigate } from "react-router-dom";
import { useEffect, useState, useMemo } from "react";
import {
  Card,
  Row,
  Col,
  Typography,
  Button,
  Tag,
  Spin,
  Progress,
  Divider,
  Space,
  Avatar,
  theme,
} from "antd";
import {
  PlusOutlined,
  EyeOutlined,
  ClockCircleOutlined,
  InfoCircleOutlined,
  CheckCircleOutlined,
  AlertOutlined,
} from "@ant-design/icons";
import { useAuth } from "../contexts/AuthContext";

const { Title, Text } = Typography;

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function getDateLabel() {
  return new Date().toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

const delegatedTasks = [
  { title: "Offer Letters Batch #13", progress: 80, subtitle: "8 of 10 complete" },
  { title: "PO Delivery Confirmations", progress: 40, subtitle: "2 of 5 complete" },
];

const statusColors = {
  "Under Review": { color: "#6366f1", background: "rgba(99,102,241,0.15)", border: "rgba(99,102,241,0.3)" },
  "Pending Info": { color: "#fbbf24", background: "rgba(251,191,36,0.15)", border: "rgba(251,191,36,0.3)" },
  Approved: { color: "#22c55e", background: "rgba(34,197,94,0.15)", border: "rgba(34,197,94,0.3)" },
  Submitted: { color: "#38bdf8", background: "rgba(56,189,248,0.15)", border: "rgba(56,189,248,0.3)" },
};

function StatusPill({ status }) {
  const style =
    statusColors[status] || {
      color: "#94a3b8",
      background: "rgba(148,163,184,0.15)",
      border: "rgba(148,163,184,0.3)",
    };

  return (
    <Tag
      style={{
        color: style.color,
        backgroundColor: style.background,
        border: `1px solid ${style.border}`,
        borderRadius: 20,
        fontSize: 12,
        fontWeight: 600,
        marginInlineEnd: 0,
      }}
    >
      {status}
    </Tag>
  );
}

function RequestRow({ r }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", padding: "12px 0" }}>
      <Space size={12}>
        <Tag style={{ borderRadius: 6, marginInlineEnd: 0 }}>{r.id}</Tag>
        <div>
          <Text strong style={{ fontSize: 13 }}>{r.title}</Text>
          <br />
          <Text type="secondary" style={{ fontSize: 12 }}>{r.meta}</Text>
        </div>
      </Space>
      <StatusPill status={r.status} />
    </div>
  );
}

function StatCard({ label, value, icon, color, loading }) {
  const { token } = theme.useToken();

  return (
    <Card size="small" styles={{ body: { padding: 24 } }}>
      <Avatar
        shape="square"
        size={40}
        style={{ borderRadius: 12, backgroundColor: color }}
        icon={icon}
      />
      <Text type="secondary" style={{ display: "block", marginTop: 16 }}>
        {label}
      </Text>
      <Title level={2} style={{ margin: "8px 0 0", color: token.colorText }}>
        {loading ? <Spin size="small" /> : value}
      </Title>
    </Card>
  );
}

export default function MargotDashboard() {
  const navigate = useNavigate();
  const { token } = theme.useToken();
  const { user } = useAuth();

  const firstName =
    user?.displayName?.split(" ")[0] || user?.email?.split("@")[0] || "Guest";

  const [statsData, setStatsData] = useState({
    underReview: 0,
    pendingInfo: 0,
    approvedToday: 0,
    accountAlerts: 0,
  });
  const [loadingStats, setLoadingStats] = useState(true);

  const [requests, setRequests] = useState([]);
  const [loadingRequests, setLoadingRequests] = useState(true);

  // Fetch stats
  useEffect(() => {
    fetch("/api/dashboard-stats", { cache: "no-store" })
      .then((res) => res.json())
      .then((json) => {
        if (json.status === "success" && json.data) {
          setStatsData({
            underReview: json.data.underReview ?? 0,
            pendingInfo: json.data.pendingInfo ?? 0,
            approvedToday: json.data.approvedToday ?? 0,
            accountAlerts: json.data.accountAlerts ?? 0,
          });
        }
      })
      .catch((err) => console.error("Stats error:", err))
      .finally(() => setLoadingStats(false));
  }, []);

  // Fetch requests
  useEffect(() => {
    fetch("/api/test-firebase", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (data.status === "success") {
          const formatted = (data.data || []).map((item) => ({
            id: item.id,
            title: item.formType || "Request",
            meta: `${item.requesterName || "Unknown"} • Due ${
              item.dueDate ? new Date(item.dueDate).toLocaleDateString() : "N/A"
            }`,
            status:
              item.status === "open"
                ? "Under Review"
                : item.status === "pending"
                ? "Pending Info"
                : item.status === "approved"
                ? "Approved"
                : item.status || "Submitted",
          }));
          setRequests(formatted);
        }
      })
      .catch((err) => console.error("Requests error:", err))
      .finally(() => setLoadingRequests(false));
  }, []);

  const stats = useMemo(
    () => [
      { label: "Under Review", value: statsData.underReview, color: "#3b82f6", icon: <ClockCircleOutlined /> },
      { label: "Pending Info", value: statsData.pendingInfo, color: "#f59e0b", icon: <InfoCircleOutlined /> },
      { label: "Approved Today", value: statsData.approvedToday, color: "#22c55e", icon: <CheckCircleOutlined /> },
      { label: "Account Alerts", value: statsData.accountAlerts, color: "#ef4444", icon: <AlertOutlined /> },
    ],
    [statsData]
  );

  return (
    <div style={{ padding: 16 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <div>
          <Title level={3} style={{ margin: 0, color: token.colorText }}>
            {getGreeting()}, {firstName}
          </Title>
          <Text type="secondary">{getDateLabel()}</Text>
        </div>

        <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate("/new-request")}>
          New Request
        </Button>
      </div>

      {/* Stats */}
      <Row gutter={[16, 16]} style={{ marginTop: 32 }}>
        {stats.map((s) => (
          <Col xs={24} sm={12} lg={6} key={s.label}>
            <StatCard {...s} loading={loadingStats} />
          </Col>
        ))}
      </Row>

      {/* Requests + Tasks */}
      <Row gutter={[16, 16]} style={{ marginTop: 32 }}>
        <Col xs={24} lg={12}>
          <Card
            title="Requests Needing Attention"
            extra={
              <Button type="link" icon={<EyeOutlined />} onClick={() => navigate("/requests")}>
                View All
              </Button>
            }
          >
            {loadingRequests ? (
              <Spin />
            ) : requests.length > 0 ? (
              requests.map((r, i) => (
                <div key={r.id}>
                  <RequestRow r={r} />
                  {i < requests.length - 1 && <Divider style={{ margin: 0 }} />}
                </div>
              ))
            ) : (
              <Text type="secondary">No requests found</Text>
            )}
          </Card>
        </Col>

        <Col xs={24} lg={12}>
          <Card title="Delegated Tasks">
            <Space direction="vertical" size={16} style={{ width: "100%" }}>
              {delegatedTasks.map((t) => (
                <Card key={t.title} size="small">
                  <Text strong>{t.title}</Text>
                  <br />
                  <Text type="secondary">{t.subtitle}</Text>
                  <Progress percent={t.progress} showInfo={false} strokeColor={token.colorPrimary} style={{ marginTop: 8 }} />
                </Card>
              ))}
            </Space>
          </Card>
        </Col>
      </Row>
    </div>
  );
}