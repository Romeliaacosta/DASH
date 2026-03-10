import { Card, Typography, Row, Col, Tag, Space, Input, Button, Table } from "antd";
import { SearchOutlined, PlusOutlined } from "@ant-design/icons";

const { Title, Text } = Typography;

const inventoryData = [
  {
    key: "1",
    itemName: "Laptop",
    category: "Electronics",
    quantity: 12,
    status: "In Stock",
    location: "Main Office",
  },
  {
    key: "2",
    itemName: "Projector",
    category: "Electronics",
    quantity: 2,
    status: "Low Stock",
    location: "Conference Room",
  },
  {
    key: "3",
    itemName: "Printer Paper",
    category: "Office Supplies",
    quantity: 0,
    status: "Out of Stock",
    location: "Storage Room",
  },
];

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
          : "red";

      return <Tag color={color}>{status}</Tag>;
    },
  },
  {
    title: "Location",
    dataIndex: "location",
    key: "location",
  },
];

export default function Inventory() {
  return (
    <div style={{ padding: 16 }}>
      <Row justify="space-between" align="middle" style={{ marginBottom: 24 }}>
        <Col>
          <Title level={3} style={{ margin: 0 }}>
            Inventory
          </Title>
          <Text type="secondary">
            View and manage inventory items
          </Text>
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
        <Table
          columns={columns}
          dataSource={inventoryData}
          pagination={{ pageSize: 8 }}
        />
      </Card>
    </div>
  );
}