// MyTasksWidget — surfaces requests that need staff action right now.
// Only shown to admin and front_desk (configured in roleConfig.dashboardWidgets).
//
// "Needs action" means:
//   - "submitted"     → brand new, hasn't been touched yet
//   - "pending_info"  → waiting on more info from the requester
//
// Note: front_desk can review for completeness and assist with submissions,
// but final approval stays with admin unless explicitly delegated.
import { useEffect, useState } from "react";
import { Badge, Button, Card, Divider, Space, Spin, Tag, Typography, message } from "antd";
import { CheckSquareOutlined } from "@ant-design/icons";
import { collection, getCountFromServer, getDocs, limit, orderBy, query, where } from "firebase/firestore";
import { useNavigate } from "react-router-dom";

import { db } from "../../config/firebaseConfig";
import { useFormConfigs } from "../../hooks/useFormConfigs";
import { useThemeMode, STATUS_COLORS } from "../../contexts/ThemeContext";
import { formatStatus } from "../../utils/statusHelpers";

const { Text } = Typography;

// Statuses that mean "someone on staff needs to do something with this"
const ACTION_STATUSES = ["submitted", "pending_info"];

// We pull from both collections — same pattern as the other widgets
const COLLECTIONS = ["requests", "travel_authorization_request"];

// A single task row with a direct link to review the request
function TaskRow({ r, userMap, formLabel}) {
  const navigate = useNavigate();
  const { isDark } = useThemeMode();
  const palette = isDark ? STATUS_COLORS.dark : STATUS_COLORS.light;
  const color = palette[r.status] || palette._default;

  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "12px 0",
      }}
    >
      <Space size={12}>
        <Tag style={{ borderRadius: 6, marginInlineEnd: 0 }}>{r.id}</Tag>
        <div>
          <Text strong style={{ fontSize: 16 }}>
            {formLabel}
          </Text>
          <br />
          <Text type="secondary" style={{ fontSize: 13 }}>
            {userMap[r.requester] || "Unknown"}
          </Text>
        </div>
      </Space>

      <Space>
        {isDark && color
          ? <Tag style={{ color, borderColor: color, background: "transparent" }}>
              {formatStatus(r.status)}
            </Tag>
          : <Tag color={color}>{formatStatus(r.status)}</Tag>
        }
        <Button
          size="small"
          type="link"
          onClick={() => navigate(`/requests/detail/${r.id}`)}
        >
          Review
        </Button>
      </Space>
    </div>
  );
}

export default function MyTasksWidget() {
  const { formConfigs: FORM_CONFIGS} = useFormConfigs();
  const [tasks, setTasks] = useState([]);
  // The true count across both collections — driven by an aggregation query
  // so the badge stays accurate even when more action items exist than we render
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [userMap, setUserMap] = useState({});

  // uid → "First Last" lookup so the widget shows names instead of raw UIDs
  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const snapshot = await getDocs(collection(db, "users"));
        const map = {};
        snapshot.docs.forEach((d) => {
          const { firstName, lastName } = d.data();
          if (firstName || lastName) {
            map[d.id] = [firstName, lastName].filter(Boolean).join(" ");
          }
        });
        setUserMap(map);
      } catch (err) {
        console.error("MyTasksWidget user fetch error:", err);
        message.warning("System error: Could not check for pending tasks. Please try again later.");
        setTasks([]);
      }
    };
    fetchUsers();
  }, []);

  useEffect(() => {
    const fetchTasks = async () => {
      setLoading(true);
      try {
        // We need two things: (1) the docs to render and (2) the true count
        // for the badge. Pull both in parallel — the doc query is limited to
        // 10 per collection (we only render 5), and the count query is a
        // cheap aggregation that bills as ~1 read regardless of result size.
        const docQueries = COLLECTIONS.map((colName) =>
          getDocs(
            query(
              collection(db, colName),
              where("status", "in", ACTION_STATUSES),
              orderBy("submitted_at", "desc"),
              limit(10)
            )
          )
        );
        const countQueries = COLLECTIONS.map((colName) =>
          getCountFromServer(
            query(
              collection(db, colName),
              where("status", "in", ACTION_STATUSES)
            )
          )
        );

        const [docSnaps, countSnaps] = await Promise.all([
          Promise.all(docQueries),
          Promise.all(countQueries),
        ]);

        const all = docSnaps.flatMap((snap) =>
          snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }))
        );

        // Merge across the two collections so the most recent action items
        // bubble to the top of the rendered list
        all.sort(
          (a, b) =>
            (b.submitted_at?.toDate?.() || 0) -
            (a.submitted_at?.toDate?.() || 0)
        );

        const total = countSnaps.reduce((sum, snap) => sum + snap.data().count, 0);

        setTasks(all);
        setTotalCount(total);
      } catch (err) {
        console.error("MyTasksWidget fetch error:", err);
        setTasks([]);
        setTotalCount(0);
      } finally {
        setLoading(false);
      }
    };

    fetchTasks();
  }, []);

  return (
    <Card
      title={
        <Space>
          <CheckSquareOutlined />
          Needs Action
          {/* Badge shows the true count at a glance — backed by an aggregation
              query so it stays accurate even when more items exist than we render */}
          {!loading && totalCount > 0 && <Badge count={totalCount} />}
        </Space>
      }
    >
      {loading ? (
        <Spin />
      ) : tasks.length > 0 ? (
        // Show up to 5 — if there are more they'll still be visible on /requests
        tasks.slice(0, 5).map((r, i) => (
          <div key={r.id}>
            <TaskRow r={r} userMap={userMap} formLabel={FORM_CONFIGS[r.request_type]?.label || "Request"}/>
            {i < Math.min(4, tasks.length - 1) && (
              <Divider style={{ margin: 0 }} />
            )}
          </div>
        ))
      ) : (
        <Text type="secondary">You're all caught up! No requests need your attention right now.</Text>
      )}
    </Card>
  );
}
