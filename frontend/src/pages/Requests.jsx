import { useState, useEffect } from "react";
import { useNavigate, useParams } from 'react-router-dom';
import { db, auth } from "../config/firebaseConfig.js";
import { collection, getDocs, query, where } from "firebase/firestore";
import { Table, Tag, Input, Button, Typography, message } from "antd";
import { SearchOutlined } from "@ant-design/icons";
import { FORM_CONFIGS } from "../config/formConfigs";

const { Title } = Typography;

const Requests = () => {
  const navigate = useNavigate();

  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [tableParams, setTableParams] = useState({
    pagination: { current: 1, pageSize: 10 },
  });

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
      let q;

      //if type is in url then filter firebase query
      if(type){
        q = query(requestsRef, where("request_type", "==", type));
      } else{
        q = query(requestsRef);
      }

      const querySnapshot = await getDocs(q);
      const allResults = querySnapshot.docs.map((doc) =>({
        id: doc.id,
        ...doc.data(),
        originCollection: "requests",
      }));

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
  }, [type]);

  const handleAction = async(action, requestId, message) => {
    try {
      const currentUser = auth.currentUser;
      const token = await currentUser.getIdToken();

      await fetch(`http://localhost:8000/api/requests/${requestId}/${action}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ message }),
      });
      setSelectedRequest(null); //close the modal
      fetchData(); //refresh the table
    } catch (error) {
      console.error('Error updating request status: ', error);
    }
  };

  const makeSearchFilter = (dataIndex) => ({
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
    onFilter: (value, record) =>
      (record?.[dataIndex] || "").toString().toLowerCase().includes(value.toLowerCase()),
  });

  const columns = [
    {
      title: "ID",
      dataIndex: "id",
      key: "id",
      width: "15%",
    },
    {
      title: "Type",
      dataIndex: "request_type",
      key: "request_type",
      render: (request_type) => FORM_CONFIGS[request_type]?.label || "Request",
      ...makeSearchFilter("request_type"),
    },
    {
      title: "Requester",
      dataIndex: "requester",
      key: "requester",
      // Resolve stored UID to a display name; show "—" when uid is missing or unknown
      render: (uid) => userMap[uid] || (uid ? "—" : "—"),
      ...makeSearchFilter("requester"),
    },
    {
      title: "Assignee",
      dataIndex: "assignee",
      key: "assignee",
      render: (uid) => userMap[uid] || (uid ? "—" : "—"),
      ...makeSearchFilter("assignee"),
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
      ],
      onFilter: (value, record) => (record.status || "") === value,
      render: (status) => {
        const color =
          status === "submitted"                  ? "blue"
          : status === "under_review"             ? "orange"
          : status === "pending_info"             ? "purple"
          : status === "approved"                 ? "green"
          : status === "submitted_for_processing" ? "cyan"
          : status === "completed"                ? "green"
          : status === "rejected"                 ? "volcano"
          : "default";

        return <Tag color={color}>{(status || "unknown").toUpperCase()}</Tag>;
      },
    },
    {
      title: "Due By",
      dataIndex: "dueDate",
      key: "dueDate",
      render: (dueDate, record) => {
        if (!dueDate) return "No Date";

        // Convert Firebase Timestamp -> JS Date
        const date = dueDate?.toDate ? dueDate.toDate() : new Date(dueDate);

        // Terminal statuses — request is resolved so urgency no longer applies
        const terminalStatuses = new Set(["approved", "completed", "rejected", "submitted_for_processing"]);
        if (terminalStatuses.has(record.status)) {
          return <Tag color="default">{date.toLocaleDateString()}</Tag>;
        }

        const diffInDays = Math.ceil((date.getTime() - Date.now()) / (1000 * 3600 * 24));

        let color = "green";
        if (diffInDays < 0) color = "volcano";
        else if (diffInDays <= 3) color = "orange";

        return <Tag color={color}>{date.toLocaleDateString()}</Tag>;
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

      <Table
        columns={columns}
        dataSource={data}
        rowKey={(record) => `${record.originCollection}_${record.id}`}
        loading={loading}
        pagination={tableParams.pagination}
        onChange={(pagination) => setTableParams({ pagination })}
        onRow={(record) => ({
          onClick: () => {
          // We remove the extra 'requests/' segment so the URL becomes /requests/RT1
          console.log("Navigating to:", `/requests/detail/${record.id}`);
          navigate(`/requests/detail/${record.id}`);
        },
          style: { cursor: "pointer" },
        })}
        scroll={{ x: 800 }}
      />
    </div>
  );
};

export default Requests;
