// StatsWidget — shows Open / Needs Info / Closed request counts.
// Admin and front_desk see numbers for ALL requests in the system.
// Faculty and new_hire see counts scoped to only their own submissions.
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Avatar, Card, Col, Row, Spin, Typography, theme } from "antd";
import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  ExclamationCircleOutlined,
} from "@ant-design/icons";
import { collection, getCountFromServer, query, where } from "firebase/firestore";

import { useAuth } from "../../contexts/AuthContext";
import { db } from "../../config/firebaseConfig";

const { Title, Text } = Typography;

// Actively moving through the pipeline — someone on staff is handling it
const OPEN_STATUSES = ["submitted", "under_review", "submitted_for_processing"];

// Blocked waiting on the faculty to provide more information
const NEEDS_INFO_STATUSES = ["pending_info"];

// Terminal states — what we count under "Closed"
const CLOSED_STATUSES = ["completed", "rejected", "approved"];

// We pull from both collections since travel authorizations live separately
const COLLECTIONS = ["requests", "travel_authorization_request"];

// Single stat card — icon, label, and a big number.
// Clicking navigates to /requests filtered by the matching status group.
function StatCard({ label, value, icon, color, hoverBg, filterKey, loading }) {
  const { token } = theme.useToken();
  const navigate = useNavigate();
  const [hovered, setHovered] = useState(false);

  return (
    <Card
      size="small"
      style={{
        cursor: "pointer",
        backgroundColor: hovered ? hoverBg : undefined,
        transition: "background-color 0.25s ease",
      }}
      styles={{ body: { padding: 24 } }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={() => navigate(`/requests?filter=${filterKey}`)}
    >
      <Avatar
        shape="square"
        size={40}
        style={{
          borderRadius: 12,
          backgroundColor: hovered ? "#fff" : color,
          color: hovered ? color : "#fff",
          transition: "background-color 0.25s ease, color 0.25s ease",
        }}
        icon={icon}
      />
      <Text
        style={{
          display: "block",
          marginTop: 16,
          fontSize: 16,
          color: hovered ? "rgba(255,255,255,0.85)" : token.colorTextSecondary,
          transition: "color 0.25s ease",
        }}
      >
        {label}
      </Text>
      <Title
        level={2}
        style={{
          margin: "8px 0 0",
          color: hovered ? "#fff" : token.colorText,
          transition: "color 0.25s ease",
        }}
      >
        {loading ? <Spin size="small" /> : value}
      </Title>
    </Card>
  );
}

// Build the count query for one collection + one status group, optionally
// scoped to a single requester for limited roles. Wrapping this here keeps
// the useEffect body readable.
function buildCountQuery(colName, statuses, scopedUid) {
  const constraints = [where("status", "in", statuses)];
  if (scopedUid) constraints.push(where("requester", "==", scopedUid));
  return query(collection(db, colName), ...constraints);
}

export default function StatsWidget() {
  const { role, user } = useAuth();
  const [counts, setCounts] = useState({ open: 0, needsInfo: 0, closed: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchCounts = async () => {
      setLoading(true);
      try {
        // Faculty and new_hire should only see their own requests on the dashboard,
        // not the whole department's queue — this matches the access model in roleConfig
        const isLimitedRole = role === "faculty" || role === "new_hire";
        const scopedUid = isLimitedRole && user?.uid ? user.uid : null;

        // Six aggregation queries — three status groups across two collections.
        // Each one returns a count without pulling docs, so this stays cheap
        // even as the request volume grows.
        const aggregations = await Promise.all(
          COLLECTIONS.flatMap((colName) => [
            getCountFromServer(buildCountQuery(colName, OPEN_STATUSES, scopedUid)),
            getCountFromServer(buildCountQuery(colName, NEEDS_INFO_STATUSES, scopedUid)),
            getCountFromServer(buildCountQuery(colName, CLOSED_STATUSES, scopedUid)),
          ])
        );

        // Sum across the two collections, keeping the per-status-group totals
        let open = 0, needsInfo = 0, closed = 0;
        aggregations.forEach((agg, i) => {
          const groupIndex = i % 3; // 0 = open, 1 = needsInfo, 2 = closed
          const count = agg.data().count;
          if (groupIndex === 0) open += count;
          else if (groupIndex === 1) needsInfo += count;
          else closed += count;
        });

        setCounts({ open, needsInfo, closed });
      } catch (err) {
        console.error("StatsWidget fetch error:", err);
        setCounts({ open: 0, needsInfo: 0, closed: 0 });
      } finally {
        setLoading(false);
      }
    };

    fetchCounts();
  }, [role, user?.uid]);

  const stats = [
    { label: "Open", value: counts.open, color: "#22c55e", hoverBg: "#16a34a", filterKey: "open", icon: <ClockCircleOutlined /> },
    { label: "Needs Info", value: counts.needsInfo, color: "#8b5cf6", hoverBg: "#7c3aed", filterKey: "needsInfo", icon: <ExclamationCircleOutlined /> },
    { label: "Closed", value: counts.closed, color: "#3b82f6", hoverBg: "#2563eb", filterKey: "closed", icon: <CheckCircleOutlined /> },
  ];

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
