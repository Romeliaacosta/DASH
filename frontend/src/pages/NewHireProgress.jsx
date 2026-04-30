/*this page is for margot or admin users to be able to view the progress of any new hires as they
check off tasks on their page */
import { useEffect, useState } from "react";
import { Card, Table, Tag, Progress, Typography, Space, Input, message } from "antd";
import { SearchOutlined, CheckCircleOutlined, ClockCircleOutlined, DashboardOutlined } from "@ant-design/icons";
import { collection, query, where, getDocs } from "firebase/firestore";
import { db } from "../config/firebaseConfig.js";

const { Title, Text } = Typography;

export default function NewHireProgress() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState("");

  useEffect(() => {
    const fetchNewHires = async () => {
      try {
        //querying for users who are tagged as 'new_hire'
        const q = query(collection(db, "users"), where("role", "==", "new_hire"), where("isActive", "==", true));
        const querySnapshot = await getDocs(q);
        
        const data = querySnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
        
        setUsers(data);
      } catch (err) {
        console.error("Error fetching onboarding data:", err);
        message.error("We couldn't load the onboarding progress list. Please try refreshing the page.");
      } finally {
        setLoading(false);
      }
    };

    fetchNewHires();
  }, []);

  const columns = [
    {
      title: "New Hire",
      dataIndex: "displayName",
      key: "name",
      render: (text, record) => (
        <Space direction="vertical" size={0}>
          <Text strong>{text || record.email}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>{record.email}</Text>
        </Space>
      ),
    },
    {
      title: "Sign Offer",
      dataIndex: ["onboardingStatus", "signOffer"],
      key: "signOffer",
      width: 150,
      render: (val) => val 
        ? <Tag color="green" icon={<CheckCircleOutlined />}>Complete</Tag> 
        : <Tag color="default" icon={<ClockCircleOutlined />}>Pending</Tag>
    },
    {
      title: "HR Documents",
      dataIndex: ["onboardingStatus", "submitDocs"],
      key: "submitDocs",
      width: 150,
      render: (val) => val 
        ? <Tag color="green" icon={<CheckCircleOutlined />}>Complete</Tag> 
        : <Tag color="default" icon={<ClockCircleOutlined />}>Pending</Tag>
    },
    {
      title: "Overall Progress",
      key: "progress",
      render: (_, record) => {
        const status = record.onboardingStatus || {};
        const doneCount = [status.signOffer, status.submitDocs].filter(Boolean).length;
        const pct = Math.round((doneCount / 2) * 100);
        
        return <Progress percent={pct} size="small" status={pct === 100 ? "success" : "active"} />;
      }
    }
  ];

  const filteredUsers = users.filter(u => 
    (u.displayName || u.email || "").toLowerCase().includes(searchText.toLowerCase())
  );

  return (
    <div style={{ padding: 24 }}>
      <Title level={3}>
        <Space>
            <DashboardOutlined />
            New Hire Onboarding Tracker
        </Space>
      </Title>
      
      <Card>
        <Space style={{ marginBottom: 16 }}>
          <Input
            placeholder="Search new hires..."
            prefix={<SearchOutlined />}
            onChange={e => setSearchText(e.target.value)}
            style={{ width: 300 }}
          />
        </Space>

        <Table 
          columns={columns} 
          dataSource={filteredUsers} 
          rowKey="id" 
          loading={loading}
          pagination={{ pageSize: 10 }}
          scroll={{ x:800 }}
          //if query worked but there are no new hires
          locale ={{emptyText: searchText ? "No new hires match your search." : "No new hires are currently in the onboarding process."}}
        />
      </Card>
    </div>
  );
}
