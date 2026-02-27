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
} from "@ant-design/icons";

import { useAuth } from "../contexts/AuthContext";
import { db } from "../firebaseConfig";
import { collection, getDocs } from "firebase/firestore";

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

function getStatusColor(status) {
  const s = (status || "").toString().trim().toUpperCase();
  if (s === "OPEN") return "green";
  if (s === "PENDING_REVIEW") return "orange";
  if (s === "CLOSED") return "volcano";
  return "default";
}

function StatusPill({ status }) {
  const s = (status || "unknown").toString().trim().toUpperCase();
  return <Tag color={getStatusColor(s)}>{s}</Tag>;
}

function RequestRow({ r }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", padding: "12px 0" }}>
      <Space size={12}>
        <Tag style={{ borderRadius: 6, marginInlineEnd: 0 }}>{r.id}</Tag>
        <div>
          <Text strong style={{ fontSize: 13 }}>{r.formType || "Request"}</Text>
          <br />
          <Text type="secondary" style={{ fontSize: 12 }}>
            {(r.requesterName || "Unknown")}{r.dueDate ? ` • Due ${r.dueDate}` : ""}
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

export default function MargotDashboard() {
  const navigate = useNavigate();
  const { token } = theme.useToken();
  const { user } = useAuth();

  const firstName =
    user?.displayName?.split(" ")[0] || user?.email?.split("@")[0] || "Guest";

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);

 
  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const collectionNames = ["requests", "travel_authorization_request"];

        const snapshots = await Promise.all(
          collectionNames.map((colName) => getDocs(collection(db, colName)))
        );

        const allResults = snapshots.flatMap((snapshot, index) =>
          snapshot.docs.map((doc) => {
            const d = doc.data();

          
            let dueDateText = "";
            const due = d?.dueDate;
            if (due?.toDate) dueDateText = due.toDate().toLocaleDateString();
            else if (typeof due === "string") dueDateText = due;

            return {
              id: doc.id,
              ...d,
              dueDate: dueDateText,
              originCollection: collectionNames[index],
            };
          })
        );

        setRequests(allResults);
      } catch (error) {
        console.error("Firebase fetch failed:", error);
        setRequests([]);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  
const stats = useMemo(() => {
  let open = 0;
  let pendingReview = 0;
  let closed = 0;

  for (const r of requests) {
    const s = (r.status || "").toString().trim().toUpperCase();

    if (s === "OPEN") open++;
    if (s === "PENDING_REVIEW") pendingReview++;
    if (s === "CLOSED") closed++;
  }

  console.log("DASHBOARD COUNTS:", { open, pendingReview, closed });

  return [
    { label: "Open", value: open, color: "#22c55e", icon: <ClockCircleOutlined /> },
    { label: "Pending Review", value: pendingReview, color: "#f59e0b", icon: <InfoCircleOutlined /> },
    { label: "Closed", value: closed, color: "#ef4444", icon: <CheckCircleOutlined /> },
  ];
}, [requests]);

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
            <StatCard {...s} loading={loading} />
          </Col>
        ))}
      </Row>

      {/* Recent Requests */}
      <Row gutter={[16, 16]} style={{ marginTop: 32 }}>
        <Col xs={24}>
          <Card
            title="Recent Requests"
            extra={
              <Button type="link" icon={<EyeOutlined />} onClick={() => navigate("/requests")}>
                View All
              </Button>
            }
          >
            {loading ? (
              <Spin />
            ) : requests.length > 0 ? (
              requests.slice(0, 5).map((r, i) => (
                <div key={r.id}>
                  <RequestRow r={r} />
                  {i < Math.min(4, requests.length - 1) && <Divider style={{ margin: 0 }} />}
                </div>
              ))
            ) : (
              <Text type="secondary">No requests found</Text>
            )}
          </Card>
        </Col>
      </Row>
    </div>
  );
}