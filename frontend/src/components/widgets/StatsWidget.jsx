// StatsWidget — shows Open / Needs Info / Closed request counts.
// Admin and front_desk see numbers for ALL requests in the system.
// Faculty and new_hire see counts scoped to only their own submissions.
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Avatar, Card, Col, Row, Spin, Typography, theme } from "antd";
import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  ExclamationCircleOutlined,
} from "@ant-design/icons";
import { collection, getDocs, query, where } from "firebase/firestore";

import { useAuth } from "../../contexts/AuthContext";
import { db } from "../../config/firebaseConfig";

const { Title, Text } = Typography;

// Actively moving through the pipeline — someone on staff is handling it
const OPEN_STATUSES = ["submitted", "under_review", "submitted_for_processing"];

// Blocked waiting on the faculty to provide more information
const NEEDS_INFO_STATUSES = ["pending_info"];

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
            if (isLimitedRole && user?.uid) {
              // Filter by Firebase UID — the backend stores uid in the requester field,
              // not displayName
              return getDocs(
                query(
                  collection(db, colName),
                  where("requester", "==", user.uid)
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
  }, [role, user?.uid]);

  // Compute the three counts from whatever requests we fetched
  const stats = useMemo(() => {
    let open = 0;
    let needsInfo = 0;
    let closed = 0;

    for (const r of requests) {
      const s = (r.status || "").toLowerCase().trim();

      // Actively in the pipeline — staff is handling it
      if (OPEN_STATUSES.includes(s)) open++;

      // Blocked — admin asked for more info and is waiting on the faculty to respond
      if (NEEDS_INFO_STATUSES.includes(s)) needsInfo++;

      // Terminal state — approved, completed, or rejected
      if (s === "completed" || s === "rejected" || s === "approved") closed++;
    }

    return [
      { label: "Open", value: open, color: "#22c55e", hoverBg: "#16a34a", filterKey: "open", icon: <ClockCircleOutlined /> },
      { label: "Needs Info", value: needsInfo, color: "#8b5cf6", hoverBg: "#7c3aed", filterKey: "needsInfo", icon: <ExclamationCircleOutlined /> },
      { label: "Closed", value: closed, color: "#3b82f6", hoverBg: "#2563eb", filterKey: "closed", icon: <CheckCircleOutlined /> },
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
