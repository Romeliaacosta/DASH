// RecentRequestsWidget — shows the last 5 requests as a quick overview.
// Admin and front_desk see all requests across the department.
// Faculty and new_hire only see their own submissions.
import { useEffect, useState } from "react";
import { Button, Card, Divider, Space, Spin, Tag, Typography } from "antd";
import { EyeOutlined } from "@ant-design/icons";
import { collection, getDocs, query, where } from "firebase/firestore";
import { useNavigate } from "react-router-dom";

import { useAuth } from "../../contexts/AuthContext";
import { db } from "../../config/firebaseConfig";
import { FORM_CONFIGS } from "../../config/formConfigs";

const { Text } = Typography;

// We pull from both collections since travel authorizations live in their own collection
const COLLECTIONS = ["requests", "travel_authorization_request"];

// Map each status to a color — keeping this consistent with the Requests page
function getStatusColor(status) {
  const s = (status || "").toLowerCase().trim();
  if (s === "approved" || s === "completed") return "green";
  if (s === "rejected") return "volcano";
  if (s === "under_review") return "orange";
  if (s === "pending_info") return "purple";
  if (s === "submitted_for_processing") return "cyan";
  return "blue"; // default covers "submitted" and anything unexpected
}

// A single row showing the request ID, type, requester, due date, and status
function RequestRow({ r }) {
  return (
    <div
      style={{ display: "flex", justifyContent: "space-between", padding: "12px 0" }}
    >
      <Space size={12}>
        <Tag style={{ borderRadius: 6, marginInlineEnd: 0 }}>{r.id}</Tag>
        <div>
          {/* Look up the human-readable label from formConfigs, fall back to "Request" */}
          <Text strong style={{ fontSize: 13 }}>
            {FORM_CONFIGS[r.request_type]?.label || "Request"}
          </Text>
          <br />
          <Text type="secondary" style={{ fontSize: 12 }}>
            {r.requester || "Unknown"}
            {r.dueDate ? ` • Due ${r.dueDate}` : ""}
          </Text>
        </div>
      </Space>
      <Tag color={getStatusColor(r.status)}>
        {(r.status || "unknown").toUpperCase()}
      </Tag>
    </div>
  );
}

export default function RecentRequestsWidget() {
  const navigate = useNavigate();
  const { role, user } = useAuth();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchRequests = async () => {
      setLoading(true);
      try {
        // Limit the view to the user's own requests for faculty and new_hire
        const isLimitedRole = role === "faculty" || role === "new_hire";

        const snapshots = await Promise.all(
          COLLECTIONS.map((colName) => {
            if (isLimitedRole && user?.displayName) {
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

        setRequests(all);
      } catch (err) {
        console.error("RecentRequestsWidget fetch error:", err);
        setRequests([]);
      } finally {
        setLoading(false);
      }
    };

    fetchRequests();
  }, [role, user?.displayName]);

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
            <RequestRow r={r} />
            {/* Divider between rows but not after the last one */}
            {i < recent.length - 1 && <Divider style={{ margin: 0 }} />}
          </div>
        ))
      ) : (
        <Text type="secondary">No requests found</Text>
      )}
    </Card>
  );
}
