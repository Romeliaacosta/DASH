// Inventory.jsx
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
  Select,
  Drawer,
  Descriptions,
} from "antd";
import {
  SearchOutlined,
  PlusOutlined,
  DeleteOutlined,
  EditOutlined,
} from "@ant-design/icons";
import { useAuth } from "../contexts/AuthContext";

const { Title, Text } = Typography;
const { TextArea } = Input;

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

const CATEGORY_OPTIONS = [
  "Office Supplies",
  "Electronics",
  "Furniture",
  "Cleaning",
  "Miscellaneous",
];

const LOCATION_OPTIONS = [
  "Front Desk",
  "Storage Room",
  "Office",
  "Lab",
  "Back Room",
];

export default function Inventory() {
  const { token } = theme.useToken();
  const { user, loading: authLoading } = useAuth();

  const [inventoryData, setInventoryData] = useState([]);
  const [checkoutHistory, setCheckoutHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [categoryFilter, setCategoryFilter] = useState("All");

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [checkoutDrawerOpen, setCheckoutDrawerOpen] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [editingItem, setEditingItem] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);
  const [checkoutLoading, setCheckoutLoading] = useState(false);

  const [addForm] = Form.useForm();
  const [editForm] = Form.useForm();
  const [checkoutForm] = Form.useForm();

  const buildUrl = (path) => `${API_BASE_URL}${path}`;

  const safeJson = async (response) => {
    try {
      return await response.json();
    } catch {
      return {};
    }
  };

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
    const quantity = Number(item?.quantity ?? 0);

    if (quantity <= 0 || item?.status === "Out of Stock") return "Out of Stock";
    if (quantity <= 5 || item?.status === "Low Stock") return "Low Stock";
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

  const formatTimestamp = (value) => {
    if (!value) return "Unknown";

    if (typeof value === "string") {
      const parsed = new Date(value);
      return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString();
    }

    if (value?.seconds) {
      return new Date(value.seconds * 1000).toLocaleString();
    }

    return "Unknown";
  };

  const fetchInventory = async () => {
    try {
      setLoading(true);

      const headers = await getAuthHeaders();
      const response = await fetch(buildUrl("/api/inventory"), {
        method: "GET",
        headers,
      });

      const data = await safeJson(response);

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

  const fetchCheckoutHistory = async () => {
    try {
      setHistoryLoading(true);

      const headers = await getAuthHeaders();
      const response = await fetch(buildUrl("/api/inventory/checkout-history"), {
        method: "GET",
        headers,
      });

      const data = await safeJson(response);

      if (!response.ok) {
        message.error(data.detail || data.message || "Failed to load checkout history");
        setCheckoutHistory([]);
        return;
      }

      setCheckoutHistory(Array.isArray(data.data) ? data.data : []);
    } catch (error) {
      console.error("Fetch checkout history failed:", error);
      message.error(error.message || "Failed to load checkout history");
      setCheckoutHistory([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      setInventoryData([]);
      setCheckoutHistory([]);
      setLoading(false);
      setHistoryLoading(false);
      return;
    }

    fetchInventory();
    fetchCheckoutHistory();
  }, [authLoading, user]);

  const lowStockItems = useMemo(
    () => inventoryData.filter((item) => getItemStatus(item) === "Low Stock"),
    [inventoryData]
  );

  const outOfStockItems = useMemo(
    () => inventoryData.filter((item) => getItemStatus(item) === "Out of Stock"),
    [inventoryData]
  );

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

      const matchesCategory =
        categoryFilter === "All" || item.category === categoryFilter;

      return matchesSearch && matchesStatus && matchesCategory;
    });
  }, [inventoryData, searchText, statusFilter, categoryFilter]);

  const checkoutQuantity = Form.useWatch("quantity", checkoutForm) || 0;
  const projectedRemaining =
    selectedItem ? Number(selectedItem.quantity) - Number(checkoutQuantity || 0) : null;

  const isCheckoutInvalid =
    !selectedItem ||
    !checkoutQuantity ||
    Number(checkoutQuantity) <= 0 ||
    Number(checkoutQuantity) > Number(selectedItem.quantity);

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

      const data = await safeJson(response);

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

      const data = await safeJson(response);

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

      const data = await safeJson(response);

      if (!response.ok) {
        message.error(data.detail || data.message || "Failed to delete item");
        return;
      }

      message.success("Item deleted");
      await fetchInventory();
      await fetchCheckoutHistory();
    } catch (error) {
      console.error("Delete item failed:", error);
      message.error(error.message || "Failed to delete item");
    } finally {
      setDeletingId(null);
    }
  };

  const openCheckoutDrawer = (item) => {
    setSelectedItem(item);
    checkoutForm.setFieldsValue({
      quantity: 1,
      checkedOutBy: user?.email || "",
      notes: "",
    });
    setCheckoutDrawerOpen(true);
  };

  const closeCheckoutDrawer = () => {
    setCheckoutDrawerOpen(false);
    setSelectedItem(null);
    checkoutForm.resetFields();
  };

  const handleCheckout = async (values) => {
    if (!selectedItem) return;

    const quantity = Number(values.quantity);

    if (quantity <= 0) {
      message.error("Checkout quantity must be greater than 0");
      return;
    }

    if (quantity > Number(selectedItem.quantity)) {
      message.error("Cannot checkout more than available stock");
      return;
    }

    try {
      setCheckoutLoading(true);

      const headers = await getAuthHeaders(true);
      const response = await fetch(
        buildUrl(`/api/inventory/${selectedItem.id}/checkout`),
        {
          method: "PATCH",
          headers,
          body: JSON.stringify({
            quantity,
            checkedOutBy: values.checkedOutBy?.trim() || user?.email || "Unknown",
            notes: values.notes?.trim() || "",
          }),
        }
      );

      const data = await safeJson(response);

      if (!response.ok) {
        message.error(data.detail || data.message || "Checkout failed");
        return;
      }

      const remainingQuantity =
        data?.data?.quantity ?? Number(selectedItem.quantity) - quantity;

      message.success(
        `Checked out ${quantity} ${selectedItem.itemName}. Remaining stock: ${remainingQuantity}.`
      );

      closeCheckoutDrawer();
      await fetchInventory();
      await fetchCheckoutHistory();
    } catch (error) {
      console.error("Checkout failed:", error);
      message.error(error.message || "Checkout failed");
    } finally {
      setCheckoutLoading(false);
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
      render: (_, record) => {
        const outOfStock = getItemStatus(record) === "Out of Stock";

        return (
          <Space wrap>
            <Button icon={<EditOutlined />} onClick={() => openEditModal(record)}>
              Edit
            </Button>

            <Button onClick={() => openCheckoutDrawer(record)} disabled={outOfStock}>
              Checkout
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
        );
      },
    },
  ];

  const checkoutHistoryColumns = [
    {
      title: "Item",
      dataIndex: "itemName",
      key: "itemName",
    },
    {
      title: "Qty",
      dataIndex: "quantity",
      key: "quantity",
    },
    {
      title: "Checked Out By",
      dataIndex: "checkedOutBy",
      key: "checkedOutBy",
      render: (value) => value || "Unknown",
    },
    {
      title: "Notes",
      dataIndex: "notes",
      key: "notes",
      render: (value) => value || "—",
    },
    {
      title: "When",
      dataIndex: "timestamp",
      key: "timestamp",
      render: (value) => formatTimestamp(value),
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

          <Select
            value={categoryFilter}
            onChange={setCategoryFilter}
            style={{ width: 180 }}
          >
            <Select.Option value="All">All Categories</Select.Option>
            {CATEGORY_OPTIONS.map((cat) => (
              <Select.Option key={cat} value={cat}>
                {cat}
              </Select.Option>
            ))}
          </Select>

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

      {!user && (
        <Alert
          message="You must be logged in to manage inventory."
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
        />
      )}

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

      <Card title="Recent Checkouts" style={{ marginTop: 16 }}>
        <Table
          columns={checkoutHistoryColumns}
          dataSource={checkoutHistory}
          rowKey="id"
          loading={historyLoading}
          pagination={{ pageSize: 5 }}
        />
      </Card>

      <Drawer
        title={`Checkout: ${selectedItem?.itemName || ""}`}
        open={checkoutDrawerOpen}
        onClose={closeCheckoutDrawer}
        width={420}
        destroyOnClose
      >
        {selectedItem && (
          <>
            <Descriptions
              column={1}
              size="small"
              bordered
              style={{ marginBottom: 16 }}
            >
              <Descriptions.Item label="Category">
                {selectedItem.category}
              </Descriptions.Item>
              <Descriptions.Item label="Location">
                {selectedItem.location}
              </Descriptions.Item>
              <Descriptions.Item label="Current Stock">
                {selectedItem.quantity}
              </Descriptions.Item>
              <Descriptions.Item label="Stock After Checkout">
                {projectedRemaining ?? selectedItem.quantity}
              </Descriptions.Item>
            </Descriptions>

            {isCheckoutInvalid && (
              <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 16 }}
                message={
                  !checkoutQuantity || Number(checkoutQuantity) <= 0
                    ? "Enter a valid checkout quantity."
                    : "Checkout quantity cannot exceed available stock."
                }
              />
            )}

            <Form
              form={checkoutForm}
              layout="vertical"
              onFinish={handleCheckout}
              initialValues={{
                quantity: 1,
                checkedOutBy: user?.email || "",
                notes: "",
              }}
            >
              <Form.Item
                name="quantity"
                label="Quantity"
                rules={[{ required: true, message: "Please enter a quantity" }]}
              >
                <InputNumber
                  min={1}
                  max={Number(selectedItem.quantity)}
                  style={{ width: "100%" }}
                />
              </Form.Item>

              <Form.Item
                name="checkedOutBy"
                label="Checked Out By"
                rules={[
                  { required: true, message: "Please enter who checked out the item" },
                  { whitespace: true, message: "This field cannot be empty" },
                ]}
              >
                <Input />
              </Form.Item>

              <Form.Item name="notes" label="Notes">
                <TextArea rows={4} placeholder="Optional notes" />
              </Form.Item>

              <Space direction="vertical" style={{ width: "100%" }}>
                <Text>
                  Current stock: <strong>{selectedItem.quantity}</strong>
                </Text>
                <Text>
                  After checkout: <strong>{projectedRemaining ?? selectedItem.quantity}</strong>
                </Text>

                <Button
                  type="primary"
                  htmlType="submit"
                  loading={checkoutLoading}
                  disabled={isCheckoutInvalid}
                  block
                >
                  Confirm Checkout
                </Button>
              </Space>
            </Form>
          </>
        )}
      </Drawer>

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
            rules={[{ required: true, message: "Please select a category" }]}
          >
            <Select placeholder="Select category">
              {CATEGORY_OPTIONS.map((cat) => (
                <Select.Option key={cat} value={cat}>
                  {cat}
                </Select.Option>
              ))}
            </Select>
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
            rules={[{ required: true, message: "Please select a location" }]}
          >
            <Select placeholder="Select location">
              {LOCATION_OPTIONS.map((loc) => (
                <Select.Option key={loc} value={loc}>
                  {loc}
                </Select.Option>
              ))}
            </Select>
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
            rules={[{ required: true, message: "Please select a category" }]}
          >
            <Select placeholder="Select category">
              {CATEGORY_OPTIONS.map((cat) => (
                <Select.Option key={cat} value={cat}>
                  {cat}
                </Select.Option>
              ))}
            </Select>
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
            rules={[{ required: true, message: "Please select a location" }]}
          >
            <Select placeholder="Select location">
              {LOCATION_OPTIONS.map((loc) => (
                <Select.Option key={loc} value={loc}>
                  {loc}
                </Select.Option>
              ))}
            </Select>
          </Form.Item>

          <Button type="primary" htmlType="submit" loading={submitting} block>
            Update
          </Button>
        </Form>
      </Modal>
    </div>
  );
}