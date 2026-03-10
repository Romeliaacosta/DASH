// StatsWidget — shows the Open / Pending Review / Closed request counts.
// Admin and front_desk see numbers for ALL requests in the system.
// Faculty and new_hire see counts scoped to only their own submissions.
import { useEffect, useMemo, useState } from "react";
import { Avatar, Card, Col, Row, Spin, Typography, theme } from "antd";
import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  InfoCircleOutlined,
} from "@ant-design/icons";
import { collection, getDocs, query, where } from "firebase/firestore";

import { useAuth } from "../../contexts/AuthContext";
import { db } from "../../config/firebaseConfig";

const { Title, Text } = Typography;

// Any request in one of these statuses counts as "open" (still in progress)
const IN_PROGRESS_STATUSES = [
  "submitted",
  "under_review",
  "pending_info",
  "submitted_for_processing",
];

// We pull from both collections since travel authorizations live separately
const COLLECTIONS = ["requests", "travel_authorization_request"];

// Single stat card — icon, label, and a big number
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

export default function StatsWidget() {
  const { role, user } = useAuth();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchRequests = async () => {
      setLoading(true);
      try {
        // Faculty and new_hire should only see their own requests on the dashboard,
        // not the whole department's queue — this matches the access model in roleConfig
        const isLimitedRole = role === "faculty" || role === "new_hire";

        const snapshots = await Promise.all(
          COLLECTIONS.map((colName) => {
            if (isLimitedRole && user?.displayName) {
              // Filter by display name — this relies on the requester field matching
              // how the name was stored when the request was submitted
              return getDocs(
                query(
                  collection(db, colName),
                  where("requester", "==", user.displayName)
                )
              );
            }
            return getDocs(collection(db, colName));
          })
        );

        const all = snapshots.flatMap((snap) =>
          snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }))
        );
        setRequests(all);
      } catch (err) {
        console.error("StatsWidget fetch error:", err);
        setRequests([]);
      } finally {
        setLoading(false);
      }
    };

    fetchRequests();
  }, [role, user?.displayName]);

  // Compute the three counts from whatever requests we fetched
  const stats = useMemo(() => {
    let open = 0;
    let pendingReview = 0;
    let closed = 0;

    for (const r of requests) {
      const s = (r.status || "").toLowerCase().trim();

      // "Open" includes everything still moving through the pipeline
      if (IN_PROGRESS_STATUSES.includes(s)) open++;

      // "Pending Review" is a subset of open — specifically waiting on staff review
      if (s === "under_review") pendingReview++;

      // "Closed" means the request reached a terminal state (good or bad)
      if (s === "completed" || s === "rejected" || s === "approved") closed++;
    }

    return [
      { label: "Open", value: open, color: "#22c55e", icon: <ClockCircleOutlined /> },
      { label: "Pending Review", value: pendingReview, color: "#f59e0b", icon: <InfoCircleOutlined /> },
      { label: "Closed", value: closed, color: "#ef4444", icon: <CheckCircleOutlined /> },
    ];
  }, [requests]);

  return (
    <Row gutter={[16, 16]}>
      {stats.map((s) => (
        <Col xs={24} sm={12} lg={8} key={s.label}>
          <StatCard {...s} loading={loading} />
        </Col>
      ))}
    </Row>
  );
}
