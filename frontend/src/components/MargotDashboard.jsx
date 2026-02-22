import { useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { Card, Row, Col, Typography, Button, Tag, Spin, Progress, Divider, Space, theme } from "antd";
import { PlusOutlined } from "@ant-design/icons";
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

const stats = [
  { label: "Under Review", value: 18, color: "#3b82f6" },
  { label: "Pending Info", value: 5, color: "#f59e0b" },
  { label: "Approved Today", value: 7, color: "#22c55e" },
  { label: "Account Alerts", value: 2, color: "#ef4444" },
];

const delegatedTasks = [
  { title: "Offer Letters Batch #13", progress: 80 },
  { title: "PO Delivery Confirmations", progress: 40 },
];

const statusColors = {
  "Under Review": { color: "#6366f1", background: "rgba(99, 102, 241, 0.15)", border: "rgba(99, 102, 241, 0.3)" },
  "Pending Info": { color: "#fbbf24", background: "rgba(251, 191, 36, 0.15)", border: "rgba(251, 191, 36, 0.3)" },
  "Submitted": { color: "#38bdf8", background: "rgba(56, 189, 248, 0.15)", border: "rgba(56, 189, 248, 0.3)" },
};

function StatCard({ label, value, color }) {
  const { token } = theme.useToken();

  return (
    <Card size="small" styles={{ body: { padding: 24 } }}>
      <div style={{
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: color,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: "#fff",
        fontSize: 16,
      }}>
        ●
      </div>
      <Text type="secondary" style={{ display: "block", marginTop: 16, fontSize: 13 }}>{label}</Text>
      <Title level={2} style={{ margin: "8px 0 0", color: token.colorText }}>{value}</Title>
    </Card>
  );
}

function StatusPill({ status }) {
  const style = statusColors[status] || { color: "#94a3b8", background: "rgba(148, 163, 184, 0.15)", border: "rgba(148, 163, 184, 0.3)" };

  return (
    <Tag
      style={{
        color: style.color,
        backgroundColor: style.background,
        border: `1px solid ${style.border}`,
        borderRadius: 20,
        fontSize: 12,
        fontWeight: 600,
      }}
    >
      {status}
    </Tag>
  );
}

function RequestRow({ r }) {
  const { token } = theme.useToken();

  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 0" }}>
      <Space size={12} align="start">
        <Tag
          style={{
            color: "#38bdf8",
            backgroundColor: "rgba(56, 189, 248, 0.1)",
            border: "1px solid rgba(56, 189, 248, 0.3)",
            borderRadius: 4,
            fontSize: 12,
          }}
        >
          {r.id}
        </Tag>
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

export default function MargotDashboard() {
  const navigate = useNavigate();
  const { token } = theme.useToken();
  const { user } = useAuth();

  const firstName = user?.displayName?.split(" ")[0] || user?.email?.split("@")[0] || "Guest";

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("http://127.0.0.1:8000/api/test-firebase")
      .then((res) => res.json())
      .then((data) => {
        if (data.status === "success") {
          const formatted = data.data.map((item) => ({
            id: item.id,
            title: item.formType,
            meta: `${item.requesterName} • Due ${new Date(item.dueDate).toLocaleDateString()}`,
            status: item.status === "open" ? "Under Review" : item.status,
          }));
          setRequests(formatted);
        }
        setLoading(false);
      })
      .catch((err) => {
        console.error("Error fetching data:", err);
        setLoading(false);
      });
  }, []);

  return (
    <div style={{ padding: 16 }}>
      {/* Header with Greeting and New Request Button */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <Title level={3} style={{ margin: 0, color: token.colorText }}>
            {getGreeting()}, {firstName}
          </Title>
          <Text type="secondary">{getDateLabel()}</Text>
        </div>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          size="large"
          onClick={() => navigate("/new-request")}
        >
          New Request
        </Button>
      </div>

      {/* Stats */}
      <Row gutter={[16, 16]} style={{ marginTop: 32 }}>
        {stats.map((s) => (
          <Col span={6} key={s.label}>
            <StatCard {...s} />
          </Col>
        ))}
      </Row>

      {/* Requests & Tasks Grid */}
      <Row gutter={[16, 16]} style={{ marginTop: 32 }}>
        {/* Requests Needing Attention */}
        <Col span={12}>
          <Card
            title="Requests Needing Attention"
            extra={
              <Button type="link" onClick={() => navigate("/requests")}>
                View All
              </Button>
            }
          >
            {loading ? (
              <div style={{ textAlign: "center", padding: 24 }}>
                <Spin />
              </div>
            ) : requests.length > 0 ? (
              requests.map((r, i) => (
                <div key={r.id}>
                  <RequestRow r={r} />
                  {i < requests.length - 1 && <Divider style={{ margin: 0 }} />}
                </div>
              ))
            ) : (
              <Text type="secondary">No requests needing attention</Text>
            )}
          </Card>
        </Col>

        {/* Delegated Tasks */}
        <Col span={12}>
          <Card title="Delegated Tasks">
            <Space direction="vertical" size={16} style={{ width: "100%" }}>
              {delegatedTasks.map((t) => (
                <Card key={t.title} size="small">
                  <Text strong style={{ fontSize: 13 }}>{t.title}</Text>
                  <br />
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    {t.progress}% complete
                  </Text>
                  <Progress
                    percent={t.progress}
                    showInfo={false}
                    strokeColor={token.colorPrimary}
                    trailColor={token.colorBorder}
                    style={{ marginTop: 8 }}
                  />
                </Card>
              ))}
            </Space>
          </Card>
        </Col>
      </Row>
    </div>
  );
}
