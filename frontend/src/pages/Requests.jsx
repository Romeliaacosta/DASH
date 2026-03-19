import { useState, useEffect } from "react";
import { useNavigate, useParams } from 'react-router-dom';
import { db } from "../config/firebaseConfig.js";
import { collection, getDocs, query, where } from "firebase/firestore";
import { Table, Tag, Input, Button, Typography } from "antd";
import { SearchOutlined, PlusOutlined } from "@ant-design/icons";
import { FORM_CONFIGS } from "../config/formConfigs";
import { useAuth } from "../contexts/AuthContext";

const { Title } = Typography;

const Requests = () => {
  //get request type from url to filter for each sidebar page
  const { type } = useParams();
  const navigate = useNavigate();
  const { role, user } = useAuth();

  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tableParams, setTableParams] = useState({
    pagination: { current: 1, pageSize: 10 },
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const requestsRef = collection(db, "requests");
      let q;

      // Faculty only see their own submissions — admin and front_desk see everything
      const isFaculty = role === "faculty";

      if (type && isFaculty && user?.displayName) {
        q = query(requestsRef,
          where("request_type", "==", type),
          where("requester", "==", user.displayName)
        );
      } else if (type) {
        q = query(requestsRef, where("request_type", "==", type));
      } else if (isFaculty && user?.displayName) {
        q = query(requestsRef, where("requester", "==", user.displayName));
      } else {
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
  }, [type, role, user?.displayName]);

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
      ...makeSearchFilter("requester"),
    },
    {
      title: "Assignee",
      dataIndex: "assignee",
      key: "assignee",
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
      render: (dueDate) => {
        if (!dueDate) return "No Date";

        // Convert Firebase Timestamp -> JS Date
        const date = dueDate?.toDate ? dueDate.toDate() : new Date(dueDate);
        const now = new Date();

        const diffInTime = date.getTime() - now.getTime();
        const diffInDays = Math.ceil(diffInTime / (1000 * 3600 * 24));

        let color = "green";
        if (diffInDays < 0) color = "volcano";
        else if (diffInDays <= 3) color = "orange";

        return <Tag color={color}>{date.toLocaleDateString()}</Tag>;
      },
    },
  ];

  // Use the form config label for type pages (e.g. "Purchase Order Requests"),
  // fall back to "Requests" on the main /requests page
  const pageTitle = type
    ? `${FORM_CONFIGS[type]?.label || type} Requests`
    : "Requests";

  return (
    <div style={{ padding: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 24 }}>
        <Title level={3} style={{ margin: 0 }}>
          {pageTitle}
        </Title>

        {/* When on a type-specific page the button passes the type to NewRequest
            so the form dropdown is pre-selected for that request type */}
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => navigate("/new-request", { state: { defaultType: type ?? null } })}
        >
          New Request
        </Button>
      </div>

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
      />
    </div>
  );
};

export default Requests;
