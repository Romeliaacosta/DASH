import { useState, useEffect } from "react";
import { useNavigate, useParams } from 'react-router-dom';
import { db, auth } from "../config/firebaseConfig.js";
import { collection, getDocs, query, where } from "firebase/firestore";
import { Table, Tag, Input, Button, Typography, message } from "antd";
import { SearchOutlined } from "@ant-design/icons";
import { FORM_CONFIGS } from "../config/formConfigs";

const { Title } = Typography;

const Requests = () => {
  //get request type from url to filter for each sidebar page
  const { type } = useParams();
  const navigate = useNavigate();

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
      message.error("Failed to load requests.");
      setData([]);
    } finally {
      setLoading(false);
    }
  };

  
  useEffect(() => {
    console.log("Filtering for type:", type);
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

  return (
    <div style={{ padding: 16 }}>
      <Typography.Title level={3} style={{ marginBottom: 24 }}>
        Requests
      </Typography.Title>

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