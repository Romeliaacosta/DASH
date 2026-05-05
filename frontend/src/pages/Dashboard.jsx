import { useNavigate } from "react-router-dom";
import { Row, Col, Typography, Button, Grid, theme } from "antd";
import { PlusOutlined } from "@ant-design/icons";

import { useAuth } from "../contexts/AuthContext";
import { roleConfig } from "../config/roleConfig";
import StatsWidget from "../components/widgets/StatsWidget";
import RecentRequestsWidget from "../components/widgets/RecentRequestsWidget";
import MyTasksWidget from "../components/widgets/MyTasksWidget";
import AccountBalanceWidget from "../components/widgets/AccountBalanceWidget";
import OnboardingChecklistWidget from "../components/widgets/OnboardingChecklistWidget";
import SystemOverviewWidget from "../components/widgets/SystemOverviewWidget";
import AuditLogWidget from "../components/widgets/AuditLogWidget";
import DashboardMetricsWidget from "../components/widgets/DashboardMetricsWidget";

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

// Maps widget key → component and how wide it should span on large screens.
// Each widget is self-contained and handles its own data fetching.
const WIDGET_MAP = {
  systemOverview:     { Component: SystemOverviewWidget,     span: 24 },
  auditLog:           { Component: AuditLogWidget,            span: 24 },
  stats:              { Component: StatsWidget,              span: 24 },
  metric:             { Component: DashboardMetricsWidget,   span: 24 },
  recentRequests:     { Component: RecentRequestsWidget,     span: 24 },
  myTasks:            { Component: MyTasksWidget,            span: 24 },
  accountBalance:     { Component: AccountBalanceWidget,     span: 24 },
  onboardingChecklist:{ Component: OnboardingChecklistWidget, span: 24 },
};

export default function Dashboard() {
  const navigate = useNavigate();
  const { token } = theme.useToken();
  const screens = Grid.useBreakpoint();
  const { user, role } = useAuth();
  const firstName =
    user?.displayName?.split(" ")[0] || user?.email?.split("@")[0] || "Guest";

  const widgets = roleConfig[role]?.dashboardWidgets || [];
  //if a user's role isn't loaded and widgets is an empty array
  if (role && widgets.length === 0) {
  return (
    <div style={{ padding: 40, textAlign: 'center' }}>
      <Text type="secondary">
        We couldn't find any dashboard settings for your account level. 
        Please contact support to make sure your profile is set up correctly.
      </Text>
    </div>
  );
}

  return (
    <div style={{ padding: 16 }}>
      {/* Header — stacks on xs so the greeting doesn't get squeezed by the button */}
      <Row gutter={[16, 8]} align="middle" justify="space-between" wrap>
        <Col xs={24} sm="auto" style={{ minWidth: 0 }}>
          <Title level={screens.sm ? 3 : 4} style={{ margin: 0, color: token.colorText }}>
            {getGreeting()}, {firstName}
          </Title>
          <Text type="secondary">{getDateLabel()}</Text>
        </Col>

        {/* New hires cannot create requests — hide the button for them */}
        {role !== "new_hire" && (
          <Col xs={24} sm="auto">
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => navigate("/new-request")}
              block={!screens.sm}
            >
              New Request
            </Button>
          </Col>
        )}
      </Row>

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
