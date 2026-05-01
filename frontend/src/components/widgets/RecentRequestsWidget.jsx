// RecentRequestsWidget — shows the last 5 requests as a quick overview.
// Admin and front_desk see all requests across the department.
// Faculty and new_hire only see their own submissions.
import { useEffect, useState } from "react";
import { Button, Card, Divider, Space, Spin, Tag, Typography, message } from "antd";
import { EyeOutlined } from "@ant-design/icons";
import { collection, getDocs, query, where } from "firebase/firestore";
import { useNavigate } from "react-router-dom";

import { useAuth } from "../../contexts/AuthContext";
import { useThemeMode, STATUS_COLORS } from "../../contexts/ThemeContext";
import { db } from "../../config/firebaseConfig";
import { useFormConfigs } from "../../hooks/useFormConfigs";
import { formatStatus } from "../../utils/statusHelpers";

const { Text } = Typography;

// We pull from both collections since travel authorizations live in their own collection
const COLLECTIONS = ["requests", "travel_authorization_request"];

// A single row showing the type, requester, due date, and status
function RequestRow({ r, userMap, formLabel}) {
  const navigate = useNavigate();
  const { isDark } = useThemeMode();
  const palette = isDark ? STATUS_COLORS.dark : STATUS_COLORS.light;
  const color = palette[r.status] || palette._default;

  return (
    <div
      style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 0" }}
    >
      <Space size={12}>
        <Tag style={{ borderRadius: 6, marginInlineEnd: 0 }}>{r.id}</Tag>
        <div>
          {/* Look up the human-readable label from formConfigs, fall back to "Request" */}
          <Text strong style={{ fontSize: 16 }}>
            {formLabel}
          </Text>
          <br />
          <Text type="secondary" style={{ fontSize: 13 }}>
            {userMap[r.requester] || "Unknown"}
            {r.dueDate ? ` • Due ${r.dueDate}` : ""}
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
          View
        </Button>
      </Space>
    </div>
  );
}

export default function RecentRequestsWidget() {
  const { formConfigs: FORM_CONFIGS} = useFormConfigs();
  const navigate = useNavigate();
  const { role, user } = useAuth();
  const [requests, setRequests] = useState([]);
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
        console.error("RecentRequestsWidget user fetch error:", err);
        message.error("We're having trouble loading your recent requests feed.");
        setRequests([]);
      }
    };
    fetchUsers();
  }, []);

  useEffect(() => {
    const fetchRequests = async () => {
      setLoading(true);
      try {
        // Limit the view to the user's own requests for faculty and new_hire
        const isLimitedRole = role === "faculty" || role === "new_hire";

        const snapshots = await Promise.all(
          COLLECTIONS.map((colName) => {
            if (isLimitedRole && user?.uid) {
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

        // Flatten both collections and normalize the due date field
        const all = snapshots.flatMap((snap) =>
          snap.docs.map((doc) => {
            const d = doc.data();

            // Firestore timestamps come back as objects with a .toDate() method
            let dueDateText = "";
            const due = d?.dueDate;
            if (due?.toDate) dueDateText = due.toDate().toLocaleDateString();
            else if (typeof due === "string") dueDateText = due;

            return { id: doc.id, ...d, dueDate: dueDateText };
          })
        );

        // Sort by submission date so the widget shows the most recent first
        all.sort(
          (a, b) =>
            (b.submitted_at?.toDate?.() || 0) -
            (a.submitted_at?.toDate?.() || 0)
        );

        setRequests(all);
      } catch (err) {
        console.error("RecentRequestsWidget fetch error:", err);
        setRequests([]);
      } finally {
        setLoading(false);
      }
    };

    fetchRequests();
  }, [role, user?.uid]);

  // Only show the 5 most recent — the full list is one click away on /requests
  const recent = requests.slice(0, 5);

  return (
    <Card
      title="Recent Requests"
      extra={
        <Button
          type="link"
          icon={<EyeOutlined />}
          onClick={() => navigate("/requests")}
        >
          View All
        </Button>
      }
    >
      {loading ? (
        <Spin />
      ) : recent.length > 0 ? (
        recent.map((r, i) => (
          <div key={r.id}>
            <RequestRow r={r} userMap={userMap} formLabel={FORM_CONFIGS[r.request_type]?.label || "Request"}/>
            {/* Divider between rows but not after the last one */}
            {i < recent.length - 1 && <Divider style={{ margin: 0 }} />}
          </div>
        ))
      ) : (
        <Text type="secondary">No requests found. If you just submitted one, try refreshing in a few seconds.</Text>
      )}
    </Card>
  );
}
