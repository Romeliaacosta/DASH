import { useState, useEffect } from "react";
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { db } from "../config/firebaseConfig.js";
import { collection, getDocs, query, where } from "firebase/firestore";
import { Table, Tag, Input, Button, Typography, Alert, Card, Tooltip, theme } from "antd";
import { SearchOutlined, PlusOutlined, InfoCircleOutlined } from "@ant-design/icons";
import { useFormConfigs } from '../hooks/useFormConfigs';
import { useAuth } from "../contexts/AuthContext";
import { useThemeMode, STATUS_COLORS, DUE_DATE_COLORS } from '../contexts/ThemeContext';
import { formatStatus } from '../utils/statusHelpers';

const { Title } = Typography;

// Pages where the New Request button doesn't apply — no submittable form or backend endpoint
// exists for these request types yet.
const NO_NEW_REQUEST_TYPES = new Set(["offer_letter", "reconcilliation"]);

// URL params that don't map 1:1 to a FORM_CONFIGS key need a readable display name
const TYPE_DISPLAY_NAMES = {
  reimbursement:   "Reimbursement",
  reconcilliation: "Reconciliation",
};

// Some type pages need a fully custom title instead of auto-appending "Requests"
const TYPE_FULL_TITLES = {
  offer_letter:          "Offer Letters",
  travel_authorization:  "Travel Authorization Requests",
};

// Maps URL params to the correct FORM_CONFIGS key for the New Request button pre-selection.
// Only needed when the sidebar route param differs from the FORM_CONFIGS key
// (e.g. /requests/reimbursement groups two subtypes, so we default to reimbursement_travel).
const DEFAULT_FORM_TYPE = {
  reimbursement: "reimbursement_travel",
};

// Some sidebar pages aggregate multiple request_type values (e.g. "reimbursement" covers
// both reimbursement_travel and reimbursement_other). When a mapping exists here, we use
// Firestore's "in" operator instead of "==" so all subtypes appear on the same page.
// All other URL params match their Firestore request_type value directly.
const TYPE_QUERY_MAP = {
  reimbursement: ["reimbursement_travel", "reimbursement_other"],
};

const STATUS_TOOLTIP_MAP={
        submitted: "Request has been submitted and is awaiting review",
        under_review: "Request is currently being reviewed by an administrator",
        pending_info: "Additional information requested from submitter",
        approved: "Request has been approved",
        rejected: "Request has been denied",
        submitted_for_processing: "Request is being processed",
        completed: "Request has been fully processed and closed",
        updated_by_requester: "Request has been updated by the requester",
};

const Requests = () => {
  //get request type from url to filter for each sidebar page
  const { formConfigs: FORM_CONFIGS} = useFormConfigs();
  const { type } = useParams();
  const {search } = useLocation();
  const navigate = useNavigate();
  const { role, user } = useAuth();
  const { isDark } = useThemeMode();
  const { token } = theme.useToken();
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tableParams, setTableParams] = useState({
    pagination: { current: 1, pageSize: 10 },
  });
  const queryParams = new URLSearchParams(search);
  const activeFilter = queryParams.get('filter');

  // uid → "First Last" lookup built once on mount from the users collection.
  // Keeps Requester/Assignee columns readable — the backend stores UIDs, not names.
  // The users collection is expected to stay under ~100 docs so a full fetch is fine.
  const [userMap, setUserMap] = useState({});

  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const snapshot = await getDocs(collection(db, "users"));
        const map = {};
        snapshot.docs.forEach((doc) => {
          const { firstName, lastName } = doc.data();
          if (firstName || lastName) {
            map[doc.id] = [firstName, lastName].filter(Boolean).join(" ");
          }
        });
        setUserMap(map);
      } catch (err) {
        console.error("Failed to fetch users for name lookup:", err);
      }
    };
    fetchUsers();
  }, []); // runs once — user list doesn't change during a session

  const fetchData = async () => {
    setLoading(true);
    try {
      const requestsRef = collection(db, "requests");
      let q = requestsRef;

      //notification filter logic
      if (activeFilter === 'actionRequired') {
        if (role === 'faculty') {
            q = query(requestsRef, where("requester", "==", user.uid), where("status", "in", ["approved", "rejected", "pending_info"]));
        } else if (role === 'front_desk') {
            q = query(requestsRef, where("assignee", "==", user.uid), where("status", "in", ["submitted", "under_review", "updated_by_requester"]));
        }
      } else if (activeFilter === 'assignedMe' && user?.uid) {
          //only show items assigned to the current user
          q = query(requestsRef, where("assignee", "==", user.uid));
      } else if (activeFilter === 'myRequests' && user?.uid) {
          //faculty view
          q = query(requestsRef, where("requester", "==", user.uid));
      } else if (activeFilter === 'pending') {
            q = query(requestsRef, where("status", "in", ["submitted", "under_review", "pending_info", "updated_by_requester"]));
      } else if (activeFilter === 'open') {
          const openStatuses = ["submitted", "under_review", "submitted_for_processing"];
          if (role === "faculty" && user?.uid) {
              const uidSnap = await getDocs(query(requestsRef, where("requester", "==", user.uid)));
              const filtered = uidSnap.docs
                  .map((doc) => ({ id: doc.id, ...doc.data(), originCollection: "requests" }))
                  .filter((r) => openStatuses.includes(r.status));
              setData(filtered);
              setLoading(false);
              return;
          }
          q = query(requestsRef, where("status", "in", openStatuses));
      } else if (activeFilter === 'needsInfo') {
          if (role === "faculty" && user?.uid) {
              const uidSnap = await getDocs(query(requestsRef, where("requester", "==", user.uid)));
              const filtered = uidSnap.docs
                  .map((doc) => ({ id: doc.id, ...doc.data(), originCollection: "requests" }))
                  .filter((r) => r.status === "pending_info");
              setData(filtered);
              setLoading(false);
              return;
          }
          q = query(requestsRef, where("status", "==", "pending_info"));
      } else if (activeFilter === 'closed') {
          const closedStatuses = ["completed", "rejected", "approved"];
          if (role === "faculty" && user?.uid) {
              const uidSnap = await getDocs(query(requestsRef, where("requester", "==", user.uid)));
              const filtered = uidSnap.docs
                  .map((doc) => ({ id: doc.id, ...doc.data(), originCollection: "requests" }))
                  .filter((r) => closedStatuses.includes(r.status));
              setData(filtered);
              setLoading(false);
              return;
          }
          q = query(requestsRef, where("status", "in", closedStatuses));
      } else {
          const isFaculty = role === "faculty";
          const typeValues = type ? (TYPE_QUERY_MAP[type] ?? [type]) : null;

          if (typeValues && isFaculty && user?.uid) {
              const uidSnap = await getDocs(query(requestsRef, where("requester", "==", user.uid)));
              const filtered = uidSnap.docs
                  .map((doc) => ({ id: doc.id, ...doc.data(), originCollection: "requests" }))
                  .filter((r) => typeValues.includes(r.request_type));
              setData(filtered);
              return;
          } else if (typeValues) {
              q = query(requestsRef, where("request_type", typeValues.length > 1 ? "in" : "==", typeValues.length > 1 ? typeValues : typeValues[0]));
          } else if (isFaculty && user?.uid) {
              q = query(requestsRef, where("requester", "==", user.uid));
          }
      }

      const querySnapshot = await getDocs(q);
      let allResults = querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
        originCollection: "requests",
      }));

      //overdue filter for notifications
      if (activeFilter === 'overdue') {
        const now = new Date();
        allResults = allResults.filter((r) => {
          // Convert Firebase timestamp to JS Date for comparison
          const date = r.dueDate?.toDate ? r.dueDate.toDate() : new Date(r.dueDate);
          // Only keep it if the date is in the past and it isn't already "completed/approved"
          const isResolved = ["approved", "completed", "rejected"].includes(r.status);
          return date < now && !isResolved;
        });
      }

      setData(allResults);

    } catch (error) {
      console.error("Firebase fetch failed: ", error);
      setData([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- fetchData's deps are listed directly to avoid infinite re-renders
  }, [type, role, user?.uid, activeFilter]);

  const makeSearchFilter = (dataIndex, customMap= null, isType = false) => ({
    filterDropdown: ({ setSelectedKeys, selectedKeys, confirm }) => (
      <>
        <Input
          autoFocus
          placeholder="Type search text here"
          value={selectedKeys[0]}
          onChange={(e) => {
            setSelectedKeys(e.target.value ? [e.target.value] : []);
            confirm({ closeDropdown: false });
          }}
          onPressEnter={() => confirm()}
          onBlur={() => confirm()}
        />
        <Button onClick={() => confirm()} type="primary" style={{ marginTop: 8 }}>
          Search
        </Button>
      </>
    ),
    filterIcon: () => <SearchOutlined />,
    onFilter: (value, record) => {
      let textToSearch = "";
      if (customMap){
        textToSearch = customMap[record[dataIndex]] || "";
      } else if(isType){
        const typeKey = record[dataIndex];
        textToSearch = FORM_CONFIGS[typeKey]?.label || typeKey || "";
      } else {
        textToSearch = record[dataIndex] || "";
      }
      return textToSearch.toString().toLowerCase().includes(value.toLowerCase());
    },
  });

  const columns = [
    {
      title: "ID",
      dataIndex: "id",
      key: "id",
      width: "15%",
      ...makeSearchFilter("id"),
    },
    {
      title: "Type",
      dataIndex: "request_type",
      key: "request_type",
      filters: Object.keys(FORM_CONFIGS).map(key => ({
        text: FORM_CONFIGS[key]?.label || key,
        value: key
      })),
      onFilter: (value, record) => (record.request_type || "") === value,
       render: (request_type, record) => (
        <div>
          <div>{FORM_CONFIGS[request_type]?.label || "Request"}</div>
        {/* the AI summary with Tooltip */}
          {record.summary && (
            <Tooltip title={record.summary} placement="bottomLeft">
              <div style={{
                fontSize: "0.75rem",
                color: token.colorTextTertiary,
                marginTop: 2,
                fontStyle: "italic",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                maxWidth: 320,
                cursor: "default",
              }}>
                {record.summary}
              </div>
            </Tooltip>
          )}
        </div>
      ),
    },
    {
      title: "Requester",
      dataIndex: "requester",
      key: "requester",
      // Resolve stored UID to a display name; show "—" when uid is missing or unknown
      render: (uid) => userMap[uid] || (uid ? "—" : "—"),
      ...makeSearchFilter("requester", userMap),
    },
    {
      title: "Assignee",
      dataIndex: "assignee",
      key: "assignee",
      render: (uid) => userMap[uid] || (uid ? "—" : "—"),
      ...makeSearchFilter("assignee", userMap),
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      filters: [
        { text: "Submitted", value: "submitted" },
        { text: "Under Review", value: "under_review" },
        { text: "Pending Info", value: "pending_info" },
        { text: "Approved", value: "approved" },
        { text: "Submitted for Processing", value: "submitted_for_processing" },
        { text: "Completed", value: "completed" },
        { text: "Rejected", value: "rejected" },
        { text: "Updated by Requester", value: "updated_by_requester" },
      ],
      onFilter: (value, record) => (record.status || "") === value,
      render: (status) => {
        const palette = isDark ? STATUS_COLORS.dark : STATUS_COLORS.light;
        const color = palette[status] || palette._default;
        const tip = STATUS_TOOLTIP_MAP[status] ?? status;
        return isDark && color
          ? <Tooltip title={tip}><Tag style={{ color, borderColor: color, background: "transparent" }}>{formatStatus(status)}</Tag></Tooltip>
          : <Tooltip title={tip}><Tag color={color}>{formatStatus(status)}</Tag></Tooltip>;
      },
    },
    {
      title: "Due By",
      dataIndex: "dueDate",
      key: "dueDate",
      sorter: (a, b) => {
        const dateA = a.dueDate?.toDate ? a.dueDate.toDate() : new Date(a.dueDate || 0);
        const dateB = b.dueDate?.toDate ? b.dueDate.toDate() : new Date(b.dueDate || 0);
        return dateA - dateB;
      },
      render: (dueDate, record) => {
          if (!dueDate) return "No Date";
          const date = dueDate?.toDate ? dueDate.toDate() : new Date(dueDate);
          const palette = isDark ? DUE_DATE_COLORS.dark : DUE_DATE_COLORS.light;
          const terminalStatuses = new Set(["approved", "completed", "rejected", "submitted_for_processing"]);

          if (terminalStatuses.has(record.status)) {
              const color = palette.resolved;
              return isDark
                ? <Tooltip title="Request resolved, no due date urgency"><Tag style={{ color, borderColor: color, background: "transparent" }}>{date.toLocaleDateString()}</Tag></Tooltip>
                : <Tooltip title="Request resolved, no due date urgency"><Tag color={color}>{date.toLocaleDateString()}</Tag></Tooltip>
          }

          const diffInDays = Math.ceil((date.getTime() - Date.now()) / (1000 * 3600 * 24));
          const urgency = diffInDays < 0 ? "overdue" : diffInDays <= 3 ? "soon" : "safe";
          const color = palette[urgency];
          const dueTip = urgency === "overdue" ? "Overdue - past due date" : urgency === "soon" ? "Due within 3 days" : "On track - more than 3 days until due";

          return isDark
            ? <Tooltip title={dueTip}><Tag style={{ color, borderColor: color, background: "transparent" }}>{date.toLocaleDateString()}</Tag></Tooltip>
            : <Tooltip title={dueTip}><Tag color={color}>{date.toLocaleDateString()}</Tag></Tooltip>;
      },
    },
  ];

  // Use a full custom title when defined, otherwise build one from the FORM_CONFIGS
  // label or the display name map (handles URL params that don't match a config key)
  const pageTitle = type
    ? TYPE_FULL_TITLES[type] ?? `${FORM_CONFIGS[type]?.label || TYPE_DISPLAY_NAMES[type] || type} Requests`
    : "Requests";

  const showNewRequestButton = !NO_NEW_REQUEST_TYPES.has(type);

  return (
    <div style={{ padding: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 24 }}>
        <Title level={3} style={{ margin: 0 }}>
          {pageTitle}
        </Title>

        {/* Some pages (e.g. Offer Letters) don't have a submittable form — hide the button there.
            When shown, pass the mapped default type so the form dropdown is pre-selected. */}
        {showNewRequestButton && (
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => navigate("/new-request", { state: { defaultType: DEFAULT_FORM_TYPE[type] ?? type ?? null } })}
          >
            New Request
          </Button>
        )}
      </div>

      {/*alert for notifications*/}
      {activeFilter === 'actionRequired' && role === 'faculty' && (
        <Alert
          message="Recent Updates"
          description="Showing your requests that have been recently approved, rejected, or need more info."
          type="warning"
          showIcon
          closable
          onClose={() => navigate('/requests')}
          style={{ marginBottom: 20 }}
        />
      )}
      {activeFilter === 'actionRequired' && role === 'front_desk' && (
        <Alert
          message="Action Required"
          description="Showing only tasks assigned to you that require immediate attention."
          type="warning"
          showIcon
          closable
          onClose={() => navigate('/requests')}
          style={{ marginBottom: 20 }}
        />
      )}
      {activeFilter === 'assignedMe' && (
        <Alert
          message="Viewing items assigned to you"
          description="These are your pending tasks."
          type="info"
          showIcon
          closable
          onClose={() => navigate('/requests')}
          style={{ marginBottom: 20 }}
        />
      )}
      {activeFilter === 'overdue' && (
        <Alert
          message="Overdue Requests"
          description="These requests have passed their due date and require immediate attention."
          type="error" // Use "error" for Red color
          showIcon
          closable
          onClose={() => navigate('/requests')}
          style={{ marginBottom: 20 }}
        />
      )}
      {activeFilter === 'pending' && (
          <Alert
              message="Viewing All Pending Requests"
              description="Showing all items currently requiring attention from the team."
              type="warning"
              showIcon
              closable
              onClose={() => navigate('/requests')}
              style={{ marginBottom: 20 }}
          />
      )}
      {activeFilter === 'open' && (
        <Alert
          message={<span style={{ color: "#22c55e", fontWeight: 600 }}>Open Requests</span>}
          description="Showing requests that are actively moving through the pipeline."
          showIcon
          icon={<InfoCircleOutlined style={{ color: "#22c55e" }} />}
          closable
          onClose={() => navigate('/requests')}
          style={{ marginBottom: 20, backgroundColor: "rgba(34,197,94,0.12)", borderColor: "#22c55e" }}
        />
      )}
      {activeFilter === 'needsInfo' && (
        <Alert
          message={<span style={{ color: "#8b5cf6", fontWeight: 600 }}>Needs Info</span>}
          description="Showing requests waiting on additional information from the requester."
          showIcon
          icon={<InfoCircleOutlined style={{ color: "#8b5cf6" }} />}
          closable
          onClose={() => navigate('/requests')}
          style={{ marginBottom: 20, backgroundColor: "rgba(139,92,246,0.12)", borderColor: "#8b5cf6" }}
        />
      )}
      {activeFilter === 'closed' && (
        <Alert
          message={<span style={{ color: "#3b82f6", fontWeight: 600 }}>Closed Requests</span>}
          description="Showing requests that have been completed, approved, or rejected."
          showIcon
          icon={<InfoCircleOutlined style={{ color: "#3b82f6" }} />}
          closable
          onClose={() => navigate('/requests')}
          style={{ marginBottom: 20, backgroundColor: "rgba(59,130,246,0.12)", borderColor: "#3b82f6" }}
        />
      )}

      <Card style={{ borderRadius: '8px' }} styles={{ body: { padding: 0 } }}>
        <Table
          columns={columns}
          dataSource={data}
          rowKey={(record) => `${record.originCollection}_${record.id}`}
          loading={loading}
          pagination={tableParams.pagination}
          onChange={(pagination) => setTableParams({ pagination })}
          onRow={(record) => ({
            onClick: () => navigate(`/requests/detail/${record.id}`),
            style: { cursor: "pointer" },
          })}
          scroll={{ x: 800 }}
          //if table is empty
          locale={{emptyText: "It looks like there are no requests!"}}
        />
      </Card>
    </div>
  );
};

export default Requests;
