import { useEffect, useState } from "react";
import {
  Card,
  Typography,
  Row,
  Col,
  Tag,
  Space,
  Input,
  Button,
  Table,
  Spin,
} from "antd";
import { SearchOutlined, PlusOutlined } from "@ant-design/icons";

const { Title, Text } = Typography;

const columns = [
  {
    title: "Item Name",
    dataIndex: "itemName",
    key: "itemName",
  },
  {
    title: "Category",
    dataIndex: "category",
    key: "category",
  },
  {
    title: "Quantity",
    dataIndex: "quantity",
    key: "quantity",
  },
  {
    title: "Status",
    dataIndex: "status",
    key: "status",
    render: (status) => {
      const color =
        status === "In Stock"
          ? "green"
          : status === "Low Stock"
          ? "orange"
          : status === "Out of Stock"
          ? "red"
          : "default";

      return <Tag color={color}>{status || "Unknown"}</Tag>;
    },
  },
  {
    title: "Location",
    dataIndex: "location",
    key: "location",
  },
];

export default function Inventory() {
  const [inventoryData, setInventoryData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("http://127.0.0.1:8000/api/inventory")
      .then((res) => res.json())
      .then((data) => {
        if (data.status === "success") {
          setInventoryData(data.data || []);
        } else {
          console.error("Inventory API error:", data.message);
          setInventoryData([]);
        }
      })
      .catch((err) => {
        console.error("Inventory fetch failed:", err);
        setInventoryData([]);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  return (
    <div style={{ padding: 16 }}>
      <Row justify="space-between" align="middle" style={{ marginBottom: 24 }}>
        <Col>
          <Title level={3} style={{ margin: 0 }}>
            Inventory
          </Title>
          <Text type="secondary">View and manage inventory items</Text>
        </Col>

        <Col>
          <Space>
            <Input
              placeholder="Search inventory"
              prefix={<SearchOutlined />}
              style={{ width: 250 }}
            />
            <Button type="primary" icon={<PlusOutlined />}>
              Add Item
            </Button>
          </Space>
        </Col>
      </Row>

      <Card>
        {loading ? (
          <Spin />
        ) : (
          <Table
            columns={columns}
            dataSource={inventoryData}
            rowKey="id"
            pagination={{ pageSize: 8 }}
          />
        )}
      </Card>
    </div>
  );
}