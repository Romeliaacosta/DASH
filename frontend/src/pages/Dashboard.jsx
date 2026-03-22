import { useNavigate } from "react-router-dom";
import { Row, Col, Typography, Button, theme } from "antd";
import { PlusOutlined } from "@ant-design/icons";

import { useAuth } from "../contexts/AuthContext";
import { roleConfig } from "../config/roleConfig";
import StatsWidget from "../components/widgets/StatsWidget";
import RecentRequestsWidget from "../components/widgets/RecentRequestsWidget";
import MyTasksWidget from "../components/widgets/MyTasksWidget";
import AccountBalanceWidget from "../components/widgets/AccountBalanceWidget";
import OnboardingChecklistWidget from "../components/widgets/OnboardingChecklistWidget";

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

{/*TODO: ask margo about when these statuses change and if we are keeping them all*/}
const IN_PROGRESS_STATUSES = ["submitted", "under_review", "pending_info", "submitted_for_processing"];


{/*TODO: make const or something so requests component can use it*/}
function getStatusColor(status) {
  const s = (status || "").toString().trim().toLowerCase();
  if (IN_PROGRESS_STATUSES.includes(s)) return "blue";
  if (s === "under_review") return "orange";
  if (s === "pending_info") return "purple";
  if (s === "approved") return "green";
  if (s === "submitted_for_processing") return "cyan";
  if (s === "completed") return "green";
  if (s === "rejected") return "volcano";
  return "default";
}

function StatusPill({ status }) {
  const s = (status || "unknown").toString().trim().toUpperCase();
  return <Tag color={getStatusColor(status)}>{s}</Tag>;
}

function RequestRow({ r }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", padding: "12px 0" }}>
      <Space size={12}>
        <Tag style={{ borderRadius: 6, marginInlineEnd: 0 }}>{r.id}</Tag>
        <div>
          <Text strong style={{ fontSize: 13 }}>{FORM_CONFIGS[r.request_type]?.label || "Request"}</Text>
          <br />
          <Text type="secondary" style={{ fontSize: 12 }}>
            {(r.requester || "Unknown")}{r.dueDate ? ` • Due ${r.dueDate}` : ""}
          </Text>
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

export default function Dashboard() {
  const navigate = useNavigate();
  const { token } = theme.useToken();
  const { user, role } = useAuth();
  const firstName =
    user?.displayName?.split(" ")[0] || user?.email?.split("@")[0] || "Guest";

  const widgets = roleConfig[role]?.dashboardWidgets || [];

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

        {/* New hires cannot create requests — hide the button for them */}
        {role !== "new_hire" && (
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => navigate("/new-request")}
          >
            New Request
          </Button>
        )}
      </div>

      {/* Role-specific widgets — driven entirely by roleConfig.dashboardWidgets */}
      <Row gutter={[16, 16]} style={{ marginTop: 32 }}>
        {widgets.map((key) => {
          const entry = WIDGET_MAP[key];
          if (!entry) return null;
          const { Component, span } = entry;
          return (
            <Col xs={24} lg={span} key={key}>
              <Component />
            </Col>
          );
        })}
      </Row>
    </div>
  );
}
