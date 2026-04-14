import { useEffect, useMemo, useState } from "react";
import {
  Card,
  Typography,
  Row,
  Space,
  Input,
  Button,
  Table,
  Spin,
  Modal,
  Form,
  InputNumber,
  message,
  Alert,
  Tag,
  Popconfirm,
  theme,
} from "antd";
import {
  SearchOutlined,
  PlusOutlined,
  DeleteOutlined,
  EditOutlined,
} from "@ant-design/icons";
import { useAuth } from "../contexts/AuthContext";

const { Title } = Typography;
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

export default function Inventory() {
  const { token } = theme.useToken();
  const { user, loading: authLoading } = useAuth();

  const [inventoryData, setInventoryData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [editingItem, setEditingItem] = useState(null);

  const [addForm] = Form.useForm();
  const [editForm] = Form.useForm();

  const buildUrl = (path) => `${API_BASE_URL}${path}`;

  const getAuthHeaders = async (includeJson = false) => {
    if (!user) {
      throw new Error("You must be logged in.");
    }

    const firebaseToken = await user.getIdToken();

    return {
      ...(includeJson ? { "Content-Type": "application/json" } : {}),
      Authorization: `Bearer ${firebaseToken}`,
    };
  };

  const normalizeFormValues = (values) => ({
    itemName: values.itemName?.trim(),
    category: values.category?.trim(),
    quantity: Number(values.quantity),
    location: values.location?.trim(),
  });

  const getItemStatus = (item) => {
    const quantity = Number(item.quantity);

    if (quantity <= 0 || item.status === "Out of Stock") return "Out of Stock";
    if (quantity <= 5 || item.status === "Low Stock") return "Low Stock";
    return "In Stock";
  };

  const getRowStyle = (record) => {
    const status = getItemStatus(record);

    if (status === "Out of Stock") {
      return {
        backgroundColor: token.colorErrorBg,
        borderLeft: `4px solid ${token.colorError}`,
      };
    }

    if (status === "Low Stock") {
      return {
        backgroundColor: token.colorWarningBg,
        borderLeft: `4px solid ${token.colorWarning}`,
      };
    }

    return {};
  };

  const fetchInventory = async () => {
    try {
      setLoading(true);

      const headers = await getAuthHeaders();

      const response = await fetch(buildUrl("/api/inventory"), {
        method: "GET",
        headers,
      });

      const data = await response.json();

      if (!response.ok) {
        message.error(data.detail || data.message || "Failed to load inventory");
        setInventoryData([]);
        return;
      }

      setInventoryData(Array.isArray(data.data) ? data.data : []);
    } catch (error) {
      console.error("Fetch inventory failed:", error);
      message.error(error.message || "Failed to load inventory");
      setInventoryData([]);
    } finally {
      setLoading(false);
    }
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps -- fetchInventory depends on user which is already in deps
  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      setInventoryData([]);
      setLoading(false);
      return;
    }

    fetchInventory();
  }, [authLoading, user]);

  const lowStockItems = useMemo(() => {
    return inventoryData.filter((item) => getItemStatus(item) === "Low Stock");
  }, [inventoryData]);

  const outOfStockItems = useMemo(() => {
    return inventoryData.filter((item) => getItemStatus(item) === "Out of Stock");
  }, [inventoryData]);

  const filteredData = useMemo(() => {
    const search = searchText.trim().toLowerCase();

    return inventoryData.filter((item) => {
      const matchesSearch =
        !search ||
        item.itemName?.toLowerCase().includes(search) ||
        item.category?.toLowerCase().includes(search) ||
        item.location?.toLowerCase().includes(search);

      const matchesStatus =
        statusFilter === "All" || getItemStatus(item) === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [inventoryData, searchText, statusFilter]);

  const handleAddItem = async (values) => {
    try {
      setSubmitting(true);

      const payload = normalizeFormValues(values);
      const headers = await getAuthHeaders(true);

      const response = await fetch(buildUrl("/api/inventory"), {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        message.error(data.detail || data.message || "Failed to add item");
        return;
      }

      message.success("Item added");
      addForm.resetFields();
      setIsAddModalOpen(false);
      await fetchInventory();
    } catch (error) {
      console.error("Add item failed:", error);
      message.error(error.message || "Failed to add item");
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    editForm.setFieldsValue({
      itemName: item.itemName,
      category: item.category,
      quantity: item.quantity,
      location: item.location,
    });
    setIsEditModalOpen(true);
  };

  const handleEditItem = async (values) => {
    if (!editingItem) return;

    try {
      setSubmitting(true);

      const payload = normalizeFormValues(values);
      const headers = await getAuthHeaders(true);

      const response = await fetch(buildUrl(`/api/inventory/${editingItem.id}`), {
        method: "PATCH",
        headers,
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        message.error(data.detail || data.message || "Failed to update item");
        return;
      }

      message.success("Item updated");
      editForm.resetFields();
      setEditingItem(null);
      setIsEditModalOpen(false);
      await fetchInventory();
    } catch (error) {
      console.error("Update item failed:", error);
      message.error(error.message || "Failed to update item");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteItem = async (id) => {
    try {
      setDeletingId(id);

      const headers = await getAuthHeaders();

      const response = await fetch(buildUrl(`/api/inventory/${id}`), {
        method: "DELETE",
        headers,
      });

      const data = await response.json();

      if (!response.ok) {
        message.error(data.detail || data.message || "Failed to delete item");
        return;
      }

      message.success("Item deleted");
      await fetchInventory();
    } catch (error) {
      console.error("Delete item failed:", error);
      message.error(error.message || "Failed to delete item");
    } finally {
      setDeletingId(null);
    }
  };

  const columns = [
    {
      title: "Item",
      dataIndex: "itemName",
      key: "itemName",
    },
    {
      title: "Category",
      dataIndex: "category",
      key: "category",
    },
    {
      title: "Qty",
      dataIndex: "quantity",
      key: "quantity",
      sorter: (a, b) => Number(a.quantity) - Number(b.quantity),
    },
    {
      title: "Status",
      key: "status",
      render: (_, record) => {
        const status = getItemStatus(record);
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
    {
      title: "Actions",
      key: "actions",
      render: (_, record) => (
        <Space>
          <Button icon={<EditOutlined />} onClick={() => openEditModal(record)}>
            Edit
          </Button>

          <Popconfirm
            title="Delete item?"
            description={`Are you sure you want to delete ${record.itemName}?`}
            onConfirm={() => handleDeleteItem(record.id)}
            okText="Yes"
            cancelText="No"
          >
            <Button
              danger
              icon={<DeleteOutlined />}
              loading={deletingId === record.id}
            >
              Delete
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  if (authLoading || loading) {
    return (
      <div style={{ padding: 16 }}>
        <Card>
          <Spin />
        </Card>
      </div>
    );
  }

  return (
    <div style={{ padding: 16 }}>
      <Row justify="space-between" align="middle" style={{ marginBottom: 20 }}>
        <Title level={3} style={{ margin: 0 }}>
          Inventory
        </Title>

        <Space wrap>
          <Input
            placeholder="Search"
            prefix={<SearchOutlined />}
            style={{ width: 220 }}
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />

          <Button
            type={statusFilter === "All" ? "primary" : "default"}
            onClick={() => setStatusFilter("All")}
          >
            All
          </Button>

          <Button
            type={statusFilter === "Low Stock" ? "primary" : "default"}
            onClick={() => setStatusFilter("Low Stock")}
          >
            Low
          </Button>

          <Button
            type={statusFilter === "Out of Stock" ? "primary" : "default"}
            onClick={() => setStatusFilter("Out of Stock")}
          >
            Out
          </Button>

          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setIsAddModalOpen(true)}
            disabled={!user}
          >
            Add
          </Button>
        </Space>
      </Row>

      {(lowStockItems.length > 0 || outOfStockItems.length > 0) && (
        <Alert
          message={`Low stock: ${lowStockItems.length} • Out of stock: ${outOfStockItems.length}`}
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
        />
      )}

      <Card>
        <Table
          columns={columns}
          dataSource={filteredData}
          rowKey="id"
          pagination={{ pageSize: 8 }}
          onRow={(record) => ({
            style: getRowStyle(record),
          })}
        />
      </Card>

      <Modal
        open={isAddModalOpen}
        onCancel={() => {
          setIsAddModalOpen(false);
          addForm.resetFields();
        }}
        footer={null}
        title="Add Item"
        destroyOnClose
      >
        <Form form={addForm} layout="vertical" onFinish={handleAddItem}>
          <Form.Item
            name="itemName"
            label="Name"
            rules={[
              { required: true, message: "Please enter the item name" },
              { whitespace: true, message: "Item name cannot be empty" },
            ]}
          >
            <Input />
          </Form.Item>

          <Form.Item
            name="category"
            label="Category"
            rules={[
              { required: true, message: "Please enter the category" },
              { whitespace: true, message: "Category cannot be empty" },
            ]}
          >
            <Input />
          </Form.Item>

          <Form.Item
            name="quantity"
            label="Quantity"
            rules={[{ required: true, message: "Please enter the quantity" }]}
          >
            <InputNumber min={0} style={{ width: "100%" }} />
          </Form.Item>

          <Form.Item
            name="location"
            label="Location"
            rules={[
              { required: true, message: "Please enter the location" },
              { whitespace: true, message: "Location cannot be empty" },
            ]}
          >
            <Input />
          </Form.Item>

          <Button type="primary" htmlType="submit" loading={submitting} block>
            Save
          </Button>
        </Form>
      </Modal>

      <Modal
        open={isEditModalOpen}
        onCancel={() => {
          setIsEditModalOpen(false);
          setEditingItem(null);
          editForm.resetFields();
        }}
        footer={null}
        title="Edit Item"
        destroyOnClose
      >
        <Form form={editForm} layout="vertical" onFinish={handleEditItem}>
          <Form.Item
            name="itemName"
            label="Name"
            rules={[
              { required: true, message: "Please enter the item name" },
              { whitespace: true, message: "Item name cannot be empty" },
            ]}
          >
            <Input />
          </Form.Item>

          <Form.Item
            name="category"
            label="Category"
            rules={[
              { required: true, message: "Please enter the category" },
              { whitespace: true, message: "Category cannot be empty" },
            ]}
          >
            <Input />
          </Form.Item>

          <Form.Item
            name="quantity"
            label="Quantity"
            rules={[{ required: true, message: "Please enter the quantity" }]}
          >
            <InputNumber min={0} style={{ width: "100%" }} />
          </Form.Item>

          <Form.Item
            name="location"
            label="Location"
            rules={[
              { required: true, message: "Please enter the location" },
              { whitespace: true, message: "Location cannot be empty" },
            ]}
          >
            <Input />
          </Form.Item>

          <Button type="primary" htmlType="submit" loading={submitting} block>
            Update
          </Button>
        </Form>
      </Modal>
    </div>
  );
}
