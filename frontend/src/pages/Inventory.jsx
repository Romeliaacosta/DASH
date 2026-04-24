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
  // Common supply types
  "Pens",
  "Notebooks",
  "Paper",
  "Markers",
  "Folders",

  // Broader groupings
  "Office Supplies",
  "Electronics",
  "Furniture",
  "Cleaning",

  // Asset-tracked
  "Laptop",
  "iPad",

  "Miscellaneous",
  "Other",
];

const LOCATION_OPTIONS = [
  "Front Desk",
  "Storage Room",
  "Office",
  "Lab",
  "Back Room",
];

const ASSET_TRACKED_CATEGORIES = ["Laptop", "iPad"];

const LOW_STOCK_PERCENTAGE = 0.2; // 20%

export default function Inventory() {
  const { token } = theme.useToken();
  const { user, loading: authLoading } = useAuth();

  const [inventoryData, setInventoryData] = useState([]);
  const [checkoutHistory, setCheckoutHistory] = useState([]);
  const [deviceAssets, setDeviceAssets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [assetLoading, setAssetLoading] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [categoryFilter, setCategoryFilter] = useState("All");

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [checkoutDrawerOpen, setCheckoutDrawerOpen] = useState(false);
  const [checkinDrawerOpen, setCheckinDrawerOpen] = useState(false);
  const [assetModalOpen, setAssetModalOpen] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [editingItem, setEditingItem] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);
  const [selectedAssetParent, setSelectedAssetParent] = useState(null);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkinLoading, setCheckinLoading] = useState(false);

  const [addCategory, setAddCategory] = useState("");
  const [editCategory, setEditCategory] = useState("");

  const [addForm] = Form.useForm();
  const [editForm] = Form.useForm();
  const [checkoutForm] = Form.useForm();
  const [checkinForm] = Form.useForm();
  const [assetForm] = Form.useForm();

  const buildUrl = (path) => `${API_BASE_URL}${path}`;

  const isAssetTrackedCategory = (category) =>
    ASSET_TRACKED_CATEGORIES.includes(category);

  const getAuthHeaders = async (includeJson = false) => {
    if (!user) {
      throw new Error("You must be logged in.");
    }

    const firebaseToken = await user.getIdToken(true);

    return {
      ...(includeJson ? { "Content-Type": "application/json" } : {}),
      Authorization: `Bearer ${firebaseToken}`,
    };
  };

 const normalizeFormValues = (values) => ({
  itemName: values.itemName?.trim(),
  category:
    values.category === "Other"
      ? values.customCategory?.trim()
      : values.category,
  quantity: Number(values.quantity),
  location: values.location,
});

  const normalizeInventoryItem = (item) => {
    const quantity = Number(
      item.quantity ?? item.total_quantity ?? 0
    );
    const checkedOut = Number(item.checked_out_quantity ?? 0);
    const available = Number(
      item.available_quantity ?? Math.max(quantity - checkedOut, 0)
    );

    return {
      ...item,
      itemName: item.itemName || item.name || "Unnamed Item",
      quantity,
      total_quantity: Number(item.total_quantity ?? quantity),
      checked_out_quantity: checkedOut,
      available_quantity: available,
      tracking_type:
        item.tracking_type ||
        (isAssetTrackedCategory(item.category) ? "asset" : "quantity"),
    };
  };

const getItemStatus = (item) => {
  const available = Number(item.available_quantity ?? item.quantity ?? 0);
  const total = Number(item.total_quantity ?? item.quantity ?? 0);

  if (available <= 0 || item.status === "Out of Stock") return "Out of Stock";

  const lowStockLimit = Math.ceil(total * LOW_STOCK_PERCENTAGE);

  if (available <= lowStockLimit || item.status === "Low Stock") {
    return "Low Stock";
  }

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

      const data = await response.json();

      if (!response.ok) {
        message.error(data.detail || data.message || "Failed to load inventory");
        setInventoryData([]);
        return;
      }

      const rows = Array.isArray(data.data) ? data.data : [];
      setInventoryData(rows.map(normalizeInventoryItem));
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

      const data = await response.json();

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

  const fetchDeviceAssets = async () => {
    try {
      setAssetLoading(true);

      const headers = await getAuthHeaders();

      const response = await fetch(buildUrl("/api/inventory/assets"), {
        method: "GET",
        headers,
      });

      const data = await response.json();

      if (!response.ok) {
        setDeviceAssets([]);
        return;
      }

      setDeviceAssets(Array.isArray(data.data) ? data.data : []);
    } catch (error) {
      console.error("Fetch device assets failed:", error);
      setDeviceAssets([]);
    } finally {
      setAssetLoading(false);
    }
  };

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      setInventoryData([]);
      setCheckoutHistory([]);
      setDeviceAssets([]);
      setLoading(false);
      return;
    }

    fetchInventory();
    fetchCheckoutHistory();
    fetchDeviceAssets();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- fetch functions depend on user which is already in deps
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

      const matchesCategory =
        categoryFilter === "All" || item.category === categoryFilter;

      return matchesSearch && matchesStatus && matchesCategory;
    });
  }, [inventoryData, searchText, statusFilter, categoryFilter]);

  const checkoutQuantity = Form.useWatch("quantity", checkoutForm) || 0;
  const projectedRemaining =
    selectedItem ? Number(selectedItem.available_quantity) - Number(checkoutQuantity || 0) : null;
  const isCheckoutInvalid =
    !selectedItem ||
    !checkoutQuantity ||
    checkoutQuantity <= 0 ||
    checkoutQuantity > Number(selectedItem.available_quantity);

  const checkinQuantity = Form.useWatch("quantity", checkinForm) || 0;
  const projectedAfterCheckin =
    selectedItem ? Number(selectedItem.available_quantity) + Number(checkinQuantity || 0) : null;
  const isCheckinInvalid =
    !selectedItem ||
    !checkinQuantity ||
    checkinQuantity <= 0 ||
    checkinQuantity > Number(selectedItem.checked_out_quantity || 0);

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
      setAddCategory("");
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

  const isKnownCategory = CATEGORY_OPTIONS.includes(item.category);
  setEditCategory(isKnownCategory ? item.category : "Other");

  editForm.setFieldsValue({
    itemName: item.itemName,
    category: isKnownCategory ? item.category : "Other",
    customCategory: isKnownCategory ? "" : item.category,
    quantity: item.total_quantity ?? item.quantity,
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
      setEditCategory("");
      setEditingItem(null);
      setIsEditModalOpen(false);
      await fetchInventory();
      await fetchDeviceAssets();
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
      await fetchCheckoutHistory();
      await fetchDeviceAssets();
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
      checkedOutTo: "",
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

    if (quantity > Number(selectedItem.available_quantity)) {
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
            checkedOutTo: values.checkedOutTo?.trim() || "Unknown",
            notes: values.notes?.trim() || "",
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        message.error(data.detail || data.message || "Checkout failed");
        return;
      }

      const remainingQuantity =
        data?.data?.available_quantity ??
        Number(selectedItem.available_quantity) - quantity;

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

  const openCheckinDrawer = (item) => {
    setSelectedItem(item);
    checkinForm.setFieldsValue({
      quantity: 1,
      checkedInBy: user?.email || "",
      notes: "",
    });
    setCheckinDrawerOpen(true);
  };

  const closeCheckinDrawer = () => {
    setCheckinDrawerOpen(false);
    setSelectedItem(null);
    checkinForm.resetFields();
  };

  const handleCheckin = async (values) => {
    if (!selectedItem) return;

    const quantity = Number(values.quantity);

    if (quantity <= 0) {
      message.error("Check-in quantity must be greater than 0");
      return;
    }

    if (quantity > Number(selectedItem.checked_out_quantity || 0)) {
      message.error("Cannot check in more than currently checked out");
      return;
    }

    try {
      setCheckinLoading(true);

      const headers = await getAuthHeaders(true);

      const response = await fetch(
        buildUrl(`/api/inventory/${selectedItem.id}/checkin`),
        {
          method: "PATCH",
          headers,
          body: JSON.stringify({
            quantity,
            checkedInBy: values.checkedInBy?.trim() || user?.email || "Unknown",
            notes: values.notes?.trim() || "",
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        message.error(data.detail || data.message || "Check-in failed");
        return;
      }

      message.success(`Checked in ${quantity} ${selectedItem.itemName}.`);
      closeCheckinDrawer();
      await fetchInventory();
    } catch (error) {
      console.error("Check-in failed:", error);
      message.error(error.message || "Check-in failed");
    } finally {
      setCheckinLoading(false);
    }
  };

  const openAssetModal = (item) => {
    setSelectedAssetParent(item);
    assetForm.setFieldsValue({
      barcode: "",
      assetTag: "",
      serialNumber: "",
      notes: "",
    });
    setAssetModalOpen(true);
  };

  const closeAssetModal = () => {
    setAssetModalOpen(false);
    setSelectedAssetParent(null);
    assetForm.resetFields();
  };

  const handleCreateAsset = async (values) => {
    if (!selectedAssetParent) return;

    try {
      setSubmitting(true);

      const headers = await getAuthHeaders(true);

      const response = await fetch(buildUrl("/api/inventory/assets"), {
        method: "POST",
        headers,
        body: JSON.stringify({
          inventory_id: selectedAssetParent.id,
          asset_tag: values.assetTag?.trim(),
          barcode: values.barcode?.trim() || values.assetTag?.trim(),
          serial_number: values.serialNumber?.trim() || "",
          notes: values.notes?.trim() || "",
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        message.error(data.detail || data.message || "Failed to create asset");
        return;
      }

      message.success("Asset created");
      closeAssetModal();
      await fetchDeviceAssets();
    } catch (error) {
      console.error("Create asset failed:", error);
      message.error(error.message || "Failed to create asset");
    } finally {
      setSubmitting(false);
    }
  };

  const handleAssetCheckout = async (record) => {
    try {
      const headers = await getAuthHeaders(true);

      const response = await fetch(buildUrl("/api/inventory/assets/checkout"), {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          asset_tag: record.asset_tag,
          checked_out_by: user?.email || "Unknown",
          checked_out_to: window.prompt("Who is this asset checked out to?") || "Unknown",
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        message.error(data.detail || data.message || "Asset checkout failed");
        return;
      }

      message.success(`Checked out asset ${record.asset_tag}`);
      await fetchInventory();
      await fetchDeviceAssets();
      await fetchCheckoutHistory();
    } catch (error) {
      console.error("Asset checkout failed:", error);
      message.error(error.message || "Asset checkout failed");
    }
  };

  const handleAssetCheckin = async (record) => {
    try {
      const headers = await getAuthHeaders(true);

      const response = await fetch(buildUrl("/api/inventory/assets/checkin"), {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          asset_tag: record.asset_tag,
          checked_in_by: user?.email || "Unknown",
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        message.error(data.detail || data.message || "Asset check-in failed");
        return;
      }

      message.success(`Checked in asset ${record.asset_tag}`);
      await fetchInventory();
      await fetchDeviceAssets();
    } catch (error) {
      console.error("Asset check-in failed:", error);
      message.error(error.message || "Asset check-in failed");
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
      title: "Tracking",
      dataIndex: "tracking_type",
      key: "tracking_type",
      render: (value) => (
        <Tag color={value === "asset" ? "blue" : "green"}>
          {value === "asset" ? "Asset" : "Quantity"}
        </Tag>
      ),
    },
    {
      title: "Available",
      dataIndex: "available_quantity",
      key: "available_quantity",
      sorter: (a, b) => Number(a.available_quantity) - Number(b.available_quantity),
    },
    {
      title: "Checked Out",
      dataIndex: "checked_out_quantity",
      key: "checked_out_quantity",
      sorter: (a, b) => Number(a.checked_out_quantity) - Number(b.checked_out_quantity),
    },
    {
      title: "Total",
      dataIndex: "total_quantity",
      key: "total_quantity",
      sorter: (a, b) => Number(a.total_quantity) - Number(b.total_quantity),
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
        const isAssetItem = record.tracking_type === "asset";

        return (
          <Space wrap>
            <Button icon={<EditOutlined />} onClick={() => openEditModal(record)}>
              Edit
            </Button>

            {!isAssetItem && (
              <>
                <Button onClick={() => openCheckoutDrawer(record)}>Checkout</Button>
                <Button onClick={() => openCheckinDrawer(record)}>Check In</Button>
              </>
            )}

            {isAssetItem && (
              <Button onClick={() => openAssetModal(record)}>Add Asset</Button>
            )}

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
      title: "Asset Tag",
      dataIndex: "assetTag",
      key: "assetTag",
      render: (value) => value || "—",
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
      title: "Checked Out To",
      dataIndex: "checked_out_to",
      key: "checked_out_to",
       render: (value) => value || "—",
     },
    {
      title: "Checked Out To",
      dataIndex: "checkedOutTo",
      key: "checkedOutTo",
      render: (value) => value || "—",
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

  const assetColumns = [
    {
      title: "Item",
      dataIndex: "item_name",
      key: "item_name",
    },
    {
      title: "Category",
      dataIndex: "category",
      key: "category",
    },
    {
      title: "Asset Tag",
      dataIndex: "asset_tag",
      key: "asset_tag",
    },
    {
      title: "Barcode",
      dataIndex: "barcode",
      key: "barcode",
      render: (value) => value || "—",
    },
    {
      title: "Serial Number",
      dataIndex: "serial_number",
      key: "serial_number",
      render: (value) => value || "—",
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      render: (value) => (
        <Tag color={value === "checked_out" ? "red" : "green"}>
          {value || "available"}
        </Tag>
      ),
    },
    {
      title: "Checked Out By",
      dataIndex: "checked_out_by",
      key: "checked_out_by",
      render: (value) => value || "—",
    },
    {
      title: "Checked Out To",
      dataIndex: "checked_out_to",
      key: "checked_out_to",
      render: (value) => value || "—",
    },
    {
      title: "Actions",
      key: "actions",
      render: (_, record) =>
        record.status === "checked_out" ? (
          <Button onClick={() => handleAssetCheckin(record)}>Check In</Button>
        ) : (
          <Button onClick={() => handleAssetCheckout(record)}>Checkout</Button>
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

      <Card title="Inventory Items">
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

      <Card title="Device Assets" style={{ marginTop: 16 }}>
        <Table
          columns={assetColumns}
          dataSource={deviceAssets}
          rowKey="id"
          loading={assetLoading}
          pagination={{ pageSize: 5 }}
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
            <Descriptions column={1} size="small" bordered style={{ marginBottom: 16 }}>
              <Descriptions.Item label="Category">
                {selectedItem.category}
              </Descriptions.Item>
              <Descriptions.Item label="Location">
                {selectedItem.location}
              </Descriptions.Item>
              <Descriptions.Item label="Current Available">
                {selectedItem.available_quantity}
              </Descriptions.Item>
              <Descriptions.Item label="Stock After Checkout">
                {projectedRemaining ?? selectedItem.available_quantity}
              </Descriptions.Item>
            </Descriptions>

            {isCheckoutInvalid && (
              <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 16 }}
                message={
                  !checkoutQuantity || checkoutQuantity <= 0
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
                checkedOutTo: "",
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
                  max={Number(selectedItem.available_quantity)}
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

              <Form.Item
                name="checkedOutTo"
                label="Checked Out To"
                rules={[
                  { required: true, message: "Please enter who received the item" },
                  { whitespace: true, message: "This field cannot be empty" },
                ]}
              >
                <Input placeholder="Example: Student name or staff member" />
              </Form.Item>

              <Form.Item name="notes" label="Notes">
                <TextArea rows={4} placeholder="Optional notes" />
              </Form.Item>

              <Space direction="vertical" style={{ width: "100%" }}>
                <Text>
                  Current available: <strong>{selectedItem.available_quantity}</strong>
                </Text>
                <Text>
                  After checkout: <strong>{projectedRemaining ?? selectedItem.available_quantity}</strong>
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

      <Drawer
        title={`Check In: ${selectedItem?.itemName || ""}`}
        open={checkinDrawerOpen}
        onClose={closeCheckinDrawer}
        width={420}
        destroyOnClose
      >
        {selectedItem && (
          <>
            <Descriptions column={1} size="small" bordered style={{ marginBottom: 16 }}>
              <Descriptions.Item label="Category">
                {selectedItem.category}
              </Descriptions.Item>
              <Descriptions.Item label="Location">
                {selectedItem.location}
              </Descriptions.Item>
              <Descriptions.Item label="Currently Checked Out">
                {selectedItem.checked_out_quantity}
              </Descriptions.Item>
              <Descriptions.Item label="Available After Check-In">
                {projectedAfterCheckin ?? selectedItem.available_quantity}
              </Descriptions.Item>
            </Descriptions>

            {isCheckinInvalid && (
              <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 16 }}
                message={
                  !checkinQuantity || checkinQuantity <= 0
                    ? "Enter a valid check-in quantity."
                    : "Check-in quantity cannot exceed currently checked out quantity."
                }
              />
            )}

            <Form
              form={checkinForm}
              layout="vertical"
              onFinish={handleCheckin}
              initialValues={{
                quantity: 1,
                checkedInBy: user?.email || "",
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
                  max={Number(selectedItem.checked_out_quantity || 0)}
                  style={{ width: "100%" }}
                />
              </Form.Item>

              <Form.Item
                name="checkedInBy"
                label="Checked In By"
                rules={[
                  { required: true, message: "Please enter who checked in the item" },
                  { whitespace: true, message: "This field cannot be empty" },
                ]}
              >
                <Input />
              </Form.Item>

              <Form.Item name="notes" label="Notes">
                <TextArea rows={4} placeholder="Optional notes" />
              </Form.Item>

              <Button
                type="primary"
                htmlType="submit"
                loading={checkinLoading}
                disabled={isCheckinInvalid}
                block
              >
                Confirm Check-In
              </Button>
            </Form>
          </>
        )}
      </Drawer>

      <Modal
        open={assetModalOpen}
        onCancel={closeAssetModal}
        footer={null}
        title={`Add Asset${selectedAssetParent ? ` - ${selectedAssetParent.itemName}` : ""}`}
        destroyOnClose
      >
        <Form form={assetForm} layout="vertical" onFinish={handleCreateAsset}>
          <Form.Item
            name="assetTag"
            label="Asset Tag"
            rules={[
              { required: true, message: "Please enter the asset tag" },
              { whitespace: true, message: "Asset tag cannot be empty" },
            ]}
          >
            <Input placeholder="LAP-001 or IPD-001" />
          </Form.Item>

          <Form.Item
            name="barcode"
            label="Barcode"
            rules={[
              { required: true, message: "Please enter the barcode" },
              { whitespace: true, message: "Barcode cannot be empty" },
            ]}
          >
            <Input placeholder="Barcode value" />
          </Form.Item>

          <Form.Item name="serialNumber" label="Serial Number">
            <Input placeholder="Optional serial number" />
          </Form.Item>

          <Form.Item name="notes" label="Notes">
            <TextArea rows={3} placeholder="Optional notes" />
          </Form.Item>

          <Button type="primary" htmlType="submit" loading={submitting} block>
            Save Asset
          </Button>
        </Form>
      </Modal>

      <Modal
        open={isAddModalOpen}
        onCancel={() => {
          setIsAddModalOpen(false);
          setAddCategory("");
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
            <Select
              placeholder="Select category"
              onChange={(value) => setAddCategory(value)}
            >
              {CATEGORY_OPTIONS.map((cat) => (
                <Select.Option key={cat} value={cat}>
                  {cat}
                </Select.Option>
              ))}
            </Select>
          </Form.Item>

          {addCategory === "Other" && (
            <Form.Item
              name="customCategory"
              label="New Item Type"
              rules={[
                { required: true, message: "Please enter the new item type" },
                { whitespace: true, message: "Item type cannot be empty" },
              ]}
            >
              <Input placeholder="Example: Pens, Notebooks, Chargers" />
            </Form.Item>
          )}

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
          setEditCategory("");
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
            <Select
              placeholder="Select category"
              onChange={(value) => setEditCategory(value)}
            >
              {CATEGORY_OPTIONS.map((cat) => (
                <Select.Option key={cat} value={cat}>
                  {cat}
                </Select.Option>
              ))}
            </Select>
          </Form.Item>

          {editCategory === "Other" && (
            <Form.Item
              name="customCategory"
              label="New Item Type"
              rules={[
                { required: true, message: "Please enter the new item type" },
                { whitespace: true, message: "Item type cannot be empty" },
              ]}
            >
              <Input placeholder="Example: Pens, Notebooks, Chargers" />
            </Form.Item>
          )}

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