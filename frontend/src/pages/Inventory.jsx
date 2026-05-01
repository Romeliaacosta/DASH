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
  DatePicker,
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
  "Pens",
  "Notebooks",
  "Paper",
  "Markers",
  "Folders",
  "Office Supplies",
  "Electronics",
  "Furniture",
  "Cleaning",
  "Laptop",
  "iPad",
  "Miscellaneous",
  "Other",
];

const ITEM_NAME_OPTIONS = [
  "Pens",
  "Post-it Notes",
  "Staplers",
  "Laptop",
  "iPad",
  "Markers",
  "Folders",
  "Paper",
  "Notebooks",
  "Monitor",
  "Keyboard",
  "Mouse",
  "Charger",
];

const LOCATION_OPTIONS = [
  "Front Desk",
  "Storage Room",
  "Office",
  "Lab",
  "Back Room",
];

const ASSET_TRACKED_CATEGORIES = ["Laptop", "iPad"];
const LOW_STOCK_PERCENTAGE = 0.2;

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
  const [assetCheckoutModalOpen, setAssetCheckoutModalOpen] = useState(false);
  const [assetCheckinModalOpen, setAssetCheckinModalOpen] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [editingItem, setEditingItem] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);
  const [selectedAssetParent, setSelectedAssetParent] = useState(null);
  const [selectedAsset, setSelectedAsset] = useState(null);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkinLoading, setCheckinLoading] = useState(false);
  const [assetActionLoading, setAssetActionLoading] = useState(false);

  const [addCategory, setAddCategory] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [userOptions, setUserOptions] = useState([]);

  const [addForm] = Form.useForm();
  const [editForm] = Form.useForm();
  const [checkoutForm] = Form.useForm();
  const [checkinForm] = Form.useForm();
  const [assetForm] = Form.useForm();
  const [assetCheckoutForm] = Form.useForm();
  const [assetCheckinForm] = Form.useForm();

  const buildUrl = (path) => `${API_BASE_URL}${path}`;

  const allCategoryOptions = useMemo(() => {
  const normalizeCategory = (cat) =>
    String(cat || "").trim();

  const existingCategories = inventoryData
    .map((item) => normalizeCategory(item.category))
    .filter((cat) => cat.length > 0);

  return [...new Set([...CATEGORY_OPTIONS, ...existingCategories])];
}, [inventoryData]);

  const isAssetTrackedCategory = (category) =>
    ASSET_TRACKED_CATEGORIES.includes(category);

  const getDisplayName = () => {
    return user?.displayName || user?.email || "Unknown";
  };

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
    const quantity = Number(item.quantity ?? item.total_quantity ?? 0);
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

  const normalizeCheckoutHistoryItem = (record) => ({
    ...record,
    itemName: record.itemName || record.item_name || record.name || "Unnamed Item",
    assetTag: record.assetTag || record.asset_tag || "",
    quantity: Number(record.quantity ?? 1),
    checkedOutBy:
      record.checkedOutBy || record.checked_out_by || record.checked_out_by_name || "Unknown",
    checkedOutTo: record.checkedOutTo || record.checked_out_to || "",
    expectedReturnDate:
      record.expectedReturnDate || record.expected_return_date || "",
    checkedIn: Boolean(record.checkedIn ?? record.checked_in ?? false),
    notes: record.notes || record.comments || "",
    condition: record.condition || "",
    timestamp: record.timestamp || record.checked_out_at || record.created_at || "",
  });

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

  const getUserDisplayName = (u) => {
    const fullName =
      u?.firstName && u?.lastName ? `${u.firstName} ${u.lastName}` : "";

    return (
      u?.name ||
      u?.displayName ||
      u?.fullName ||
      fullName ||
      u?.email ||
      "Unknown"
    );
  };

  const formatPersonName = (value) => {
    if (!value) return "Unknown";

    const text = String(value).trim();
    const normalizedText = text.toLowerCase();

    const matchedUser = userOptions.find((u) => {
      const possibleValues = [
        u?.name,
        u?.displayName,
        u?.fullName,
        u?.firstName && u?.lastName ? `${u.firstName} ${u.lastName}` : "",
        u?.email,
        u?.uid,
        u?.id,
      ]
        .filter(Boolean)
        .map((v) => String(v).trim().toLowerCase());

      return possibleValues.includes(normalizedText);
    });

    if (matchedUser) {
      return getUserDisplayName(matchedUser);
    }

    return text;
  };

  const isOverdueDate = (value) => {
    if (!value) return false;
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return false;
    return parsed < new Date();
  };

  const formatStatusLabel = (value) => {
    if (value === "checked_out") return "Checked Out";
    if (value === "available") return "Available";
    return value || "Available";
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
        message.error("We couldn't grab the inventory list. The backend might be down—please try again later.");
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
        message.error("The checkout logs are taking a break. We can't see recent history right now.");
        setCheckoutHistory([]);
        return;
      }

      const rows = Array.isArray(data.data) ? data.data : [];
      setCheckoutHistory(rows.map(normalizeCheckoutHistoryItem));
    } catch (error) {
      console.error("Fetch checkout history failed:", error);
      message.error(error.message || "Failed to load checkout history");
      setCheckoutHistory([]);
    } finally {
      setHistoryLoading(false);
    }
  };
  const fetchUserOptions = async () => {
  try {
    const headers = await getAuthHeaders();

   const response = await fetch(buildUrl("/api/users"), {
      method: "GET",
      headers,
    });

    const data = await response.json();

    if (!response.ok) {
      setUserOptions([]);
      return;
    }

    const rows = Array.isArray(data.data) ? data.data : Array.isArray(data) ? data : [];
const staffFacultyUsers = rows.filter((u) =>
  ["staff", "faculty", "front_desk", "front desk", "admin", "superuser"].includes(
    String(u.role || "").toLowerCase()
  )
);

setUserOptions(staffFacultyUsers.length ? staffFacultyUsers : rows);
  } catch (error) {
    console.error("Fetch users failed:", error);
    setUserOptions([]);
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
    fetchUserOptions();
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
    
  const normalizeItemName = (name) => {
  let n = String(name || "").trim().toLowerCase();

  // handle common plural endings
  if (n.endsWith("ies")) return n.slice(0, -3) + "y";   // batteries → battery
  if (n.endsWith("es")) return n.slice(0, -2);          // boxes → box
  if (n.endsWith("s")) return n.slice(0, -1);           // pens → pen

  return n;
};

const duplicateItem = inventoryData.some(
  (item) => normalizeItemName(item.itemName) === normalizeItemName(payload.itemName)
);

      if (duplicateItem) {
        message.error("Item already exists. Please use the existing item or choose a different name.");
        return;
      }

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

    const isKnownCategory = allCategoryOptions.includes(item.category);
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
      checkedOutBy: getDisplayName(),
      checkedOutTo: "",
      expectedReturnDate: null,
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
            checkedOutBy: values.checkedOutBy?.trim() || getDisplayName(),
            checkedOutTo: values.checkedOutTo?.trim() || "Unknown",
            expectedReturnDate: values.expectedReturnDate?.toISOString() || "",
            notes: values.notes?.trim() || "",
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        message.error("We couldn't process this checkout. Please make sure the quantity is still available.");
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
      checkedInBy: getDisplayName(),
      returnedBy: "",
      condition: "",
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
            checkedInBy: values.checkedInBy?.trim() || getDisplayName(),
            returnedBy: values.returnedBy?.trim() || "",
            condition: values.condition || "",
            notes: values.notes?.trim() || "",
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        message.error("Oops! We couldn't check that back in. Try again in a few seconds.");
        return;
      }

      message.success(`Checked in ${quantity} ${selectedItem.itemName}.`);
      closeCheckinDrawer();
      await fetchInventory();
      await fetchCheckoutHistory();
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

  const handleDeleteAsset = async (assetId) => {
    try {
      setAssetActionLoading(true);

      const headers = await getAuthHeaders();

      const response = await fetch(buildUrl(`/api/inventory/assets/${assetId}`), {
        method: "DELETE",
        headers,
      });

      const data = await response.json();

      if (!response.ok) {
        message.error(data.detail || data.message || "Failed to delete asset");
        return;
      }

      message.success("Asset deleted");
      await fetchInventory();
      await fetchDeviceAssets();
    } catch (error) {
      console.error("Delete asset failed:", error);
      message.error(error.message || "Failed to delete asset");
    } finally {
      setAssetActionLoading(false);
    }
  };

  const openAssetCheckoutModal = (record) => {
    setSelectedAsset(record);
    assetCheckoutForm.setFieldsValue({
      checkedOutBy: getDisplayName(),
      checkedOutTo: "",
      expectedReturnDate: null,
      notes: "",
    });
    setAssetCheckoutModalOpen(true);
  };

  const closeAssetCheckoutModal = () => {
    setAssetCheckoutModalOpen(false);
    setSelectedAsset(null);
    assetCheckoutForm.resetFields();
  };

  const handleAssetCheckout = async (values) => {
    if (!selectedAsset) return;

    try {
      setAssetActionLoading(true);

      const headers = await getAuthHeaders(true);

      const response = await fetch(buildUrl("/api/inventory/assets/checkout"), {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          asset_tag: selectedAsset.asset_tag,
          checked_out_by: values.checkedOutBy?.trim() || getDisplayName(),
          checked_out_to: values.checkedOutTo?.trim() || "Unknown",
          expected_return_date: values.expectedReturnDate?.toISOString() || "",
          notes: values.notes?.trim() || "",
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        message.error("System error: We couldn't assign this asset. The record might be currently locked.");
        return;
      }

      message.success(`Checked out asset ${selectedAsset.asset_tag}`);
      closeAssetCheckoutModal();
      await fetchInventory();
      await fetchDeviceAssets();
      await fetchCheckoutHistory();
    } catch (error) {
      console.error("Asset checkout failed:", error);
      message.error(error.message || "Asset checkout failed");
    } finally {
      setAssetActionLoading(false);
    }
  };

  const openAssetCheckinModal = (record) => {
    setSelectedAsset(record);
    assetCheckinForm.setFieldsValue({
      checkedInBy: getDisplayName(),
      returnedBy: "",
      condition: "",
      notes: "",
    });
    setAssetCheckinModalOpen(true);
  };

  const closeAssetCheckinModal = () => {
    setAssetCheckinModalOpen(false);
    setSelectedAsset(null);
    assetCheckinForm.resetFields();
  };

  const handleAssetCheckin = async (values) => {
    if (!selectedAsset) return;

    try {
      setAssetActionLoading(true);

      const headers = await getAuthHeaders(true);

      const response = await fetch(buildUrl("/api/inventory/assets/checkin"), {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          asset_tag: selectedAsset.asset_tag,
          checked_in_by: values.checkedInBy?.trim() || getDisplayName(),
          returned_by: values.returnedBy?.trim() || "",
          condition: values.condition || "",
          notes: values.notes?.trim() || "",
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        message.error(data.detail || data.message || "Asset check-in failed");
        return;
      }

      message.success(`Checked in asset ${selectedAsset.asset_tag}`);
      closeAssetCheckinModal();
      await fetchInventory();
      await fetchDeviceAssets();
      await fetchCheckoutHistory();
    } catch (error) {
      console.error("Asset check-in failed:", error);
      message.error(error.message || "Asset check-in failed");
    } finally {
      setAssetActionLoading(false);
    }
  };

  const getColumnSearchProps = (dataIndex, label) => ({
    filterDropdown: ({ setSelectedKeys, selectedKeys, confirm, clearFilters }) => (
      <div style={{ padding: 8 }}>
        <Input
          placeholder={`Search ${label || dataIndex}`}
          value={selectedKeys[0]}
          onChange={(e) =>
            setSelectedKeys(e.target.value ? [e.target.value] : [])
          }
          onPressEnter={() => confirm()}
          style={{ marginBottom: 8, display: "block" }}
        />
        <Space>
          <Button type="primary" size="small" onClick={() => confirm()}>
            Search
          </Button>
          <Button
            size="small"
            onClick={() => {
              clearFilters?.();
              confirm();
            }}
          >
            Reset
          </Button>
        </Space>
      </div>
    ),
    filterIcon: (filtered) => (
      <SearchOutlined style={{ color: filtered ? token.colorPrimary : undefined }} />
    ),
    onFilter: (value, record) =>
      String(record[dataIndex] || "")
        .toLowerCase()
        .includes(String(value).toLowerCase()),
  });

  const columns = [
    {
      title: "Item",
      dataIndex: "itemName",
      key: "itemName",
      sorter: (a, b) => String(a.itemName).localeCompare(String(b.itemName)),
      ...getColumnSearchProps("itemName", "Item"),
    },
    {
      title: "Category",
      dataIndex: "category",
      key: "category",
      ...getColumnSearchProps("category", "Category"),
      filters: allCategoryOptions.map((cat) => ({ text: cat, value: cat })),
      onFilter: (value, record) => record.category === value,
      sorter: (a, b) => String(a.category).localeCompare(String(b.category)),
    },
    {
      title: "Tracking",
      dataIndex: "tracking_type",
      key: "tracking_type",
      filters: [
        { text: "Asset", value: "asset" },
        { text: "Quantity", value: "quantity" },
      ],
      onFilter: (value, record) => record.tracking_type === value,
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
      filters: [
        { text: "In Stock", value: "In Stock" },
        { text: "Low Stock", value: "Low Stock" },
        { text: "Out of Stock", value: "Out of Stock" },
      ],
      onFilter: (value, record) => getItemStatus(record) === value,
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
      ...getColumnSearchProps("location", "Location"),
      filters: LOCATION_OPTIONS.map((loc) => ({ text: loc, value: loc })),
      onFilter: (value, record) => record.location === value,
      sorter: (a, b) => String(a.location).localeCompare(String(b.location)),
    },
    {
      title: "Actions",
      key: "actions",
      render: (_, record) => {
        const isAssetItem = record.tracking_type === "asset";
        const isCheckedOut = Number(record.checked_out_quantity || 0) > 0;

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

            {isCheckedOut ? (
              <Button
                danger
                icon={<DeleteOutlined />}
                loading={deletingId === record.id}
                onClick={() =>
                  message.warning(
                    "This item cannot be deleted while it is currently checked out. Check it in first, then delete it."
                  )
                }
              >
                Delete
              </Button>
            ) : (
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
            )}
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
      sorter: (a, b) => String(a.itemName).localeCompare(String(b.itemName)),
      ...getColumnSearchProps("itemName", "Item"),
    },
    {
      title: "Asset Tag",
      dataIndex: "assetTag",
      key: "assetTag",
      render: (value) => value || "—",
      sorter: (a, b) => String(a.assetTag || "").localeCompare(String(b.assetTag || "")),
      ...getColumnSearchProps("assetTag", "Asset Tag"),
    },
    {
      title: "Qty",
      dataIndex: "quantity",
      key: "quantity",
      sorter: (a, b) => Number(a.quantity) - Number(b.quantity),
    },
    {
      title: "Checked Out By",
      dataIndex: "checkedOutBy",
      key: "checkedOutBy",
      render: (value) => formatPersonName(value),
      sorter: (a, b) => String(a.checkedOutBy || "").localeCompare(String(b.checkedOutBy || "")),
      ...getColumnSearchProps("checkedOutBy", "Checked Out By"),
    },
    {
      title: "Checked Out To",
      dataIndex: "checkedOutTo",
      key: "checkedOutTo",
      render: (value) => (value ? formatPersonName(value) : "—"),
      sorter: (a, b) => String(a.checkedOutTo || "").localeCompare(String(b.checkedOutTo || "")),
      ...getColumnSearchProps("checkedOutTo", "Checked Out To"),
    },
    {
      title: "Returned By",
      dataIndex: "returnedBy",
      key: "returnedBy",
      render: (value) => value || "—",
      sorter: (a, b) => String(a.returnedBy || "").localeCompare(String(b.returnedBy || "")),
      ...getColumnSearchProps("returnedBy", "Returned By"),
    },
    {
      title: "Expected Return",
      dataIndex: "expectedReturnDate",
      key: "expectedReturnDate",
      render: (value) =>
        value ? (
          <Tag color={isOverdueDate(value) ? "red" : "blue"}>
            {formatTimestamp(value)}
          </Tag>
        ) : "—",
    },
    {
      title: "Status",
      key: "checkedIn",
      filters: [
        { text: "Returned", value: "returned" },
        { text: "Checked Out", value: "checked_out" },
        { text: "Overdue", value: "overdue" },
      ],
      onFilter: (value, record) => {
        if (value === "returned") return Boolean(record.checkedIn);
        if (value === "overdue") return !record.checkedIn && isOverdueDate(record.expectedReturnDate);
        return !record.checkedIn && !isOverdueDate(record.expectedReturnDate);
      },
      render: (_, record) =>
        record.checkedIn ? (
          <Tag color="green">Returned</Tag>
        ) : isOverdueDate(record.expectedReturnDate) ? (
          <Tag color="red">Overdue</Tag>
        ) : (
          <Tag color="orange">Checked Out</Tag>
        ),
    },
    {
      title: "Condition",
      dataIndex: "condition",
      key: "condition",
      render: (value) => value || "—",
      sorter: (a, b) => String(a.condition || "").localeCompare(String(b.condition || "")),
      ...getColumnSearchProps("condition", "Condition"),
    },
    {
      title: "Notes",
      dataIndex: "notes",
      key: "notes",
      render: (value) => value || "—",
      sorter: (a, b) => String(a.notes || "").localeCompare(String(b.notes || "")),
      ...getColumnSearchProps("notes", "Notes"),
    },
    {
      title: "When",
      dataIndex: "timestamp",
      key: "timestamp",
      render: (value) => formatTimestamp(value),
      sorter: (a, b) => new Date(a.timestamp || 0) - new Date(b.timestamp || 0),
    },
  ];

  const assetColumns = [
    {
      title: "Item",
      dataIndex: "item_name",
      key: "item_name",
      sorter: (a, b) => String(a.item_name).localeCompare(String(b.item_name)),
      ...getColumnSearchProps("item_name", "Item"),
    },
    {
      title: "Category",
      dataIndex: "category",
      key: "category",
      ...getColumnSearchProps("category", "Category"),
      filters: allCategoryOptions.map((cat) => ({ text: cat, value: cat })),
      onFilter: (value, record) => record.category === value,
    },
    {
      title: "Asset Tag",
      dataIndex: "asset_tag",
      key: "asset_tag",
      sorter: (a, b) => String(a.asset_tag).localeCompare(String(b.asset_tag)),
      ...getColumnSearchProps("asset_tag", "Asset Tag"),
    },
    {
      title: "Barcode",
      dataIndex: "barcode",
      key: "barcode",
      render: (value) => value || "—",
      sorter: (a, b) => String(a.barcode || "").localeCompare(String(b.barcode || "")),
      ...getColumnSearchProps("barcode", "Barcode"),
    },
    {
      title: "Serial Number",
      dataIndex: "serial_number",
      key: "serial_number",
      render: (value) => value || "—",
      sorter: (a, b) => String(a.serial_number || "").localeCompare(String(b.serial_number || "")),
      ...getColumnSearchProps("serial_number", "Serial Number"),
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      filters: [
        { text: "Available", value: "available" },
        { text: "Checked Out", value: "checked_out" },
      ],
      onFilter: (value, record) => record.status === value,
      render: (value) => (
        <Tag color={value === "checked_out" ? "red" : "green"}>
          {formatStatusLabel(value)}
        </Tag>
      ),
    },
    {
      title: "Checked Out By",
      dataIndex: "checked_out_by",
      key: "checked_out_by",
      render: (value) => formatPersonName(value),
      sorter: (a, b) => String(a.checked_out_by || "").localeCompare(String(b.checked_out_by || "")),
      ...getColumnSearchProps("checked_out_by", "Checked Out By"),
    },
    {
      title: "Checked Out To",
      dataIndex: "checked_out_to",
      key: "checked_out_to",
      render: (value) => (value ? formatPersonName(value) : "—"),
      sorter: (a, b) => String(a.checked_out_to || "").localeCompare(String(b.checked_out_to || "")),
      ...getColumnSearchProps("checked_out_to", "Checked Out To"),
    },
    {
      title: "Expected Return",
      dataIndex: "expected_return_date",
      key: "expected_return_date",
      render: (value) =>
        value ? (
          <Tag color={isOverdueDate(value) ? "red" : "blue"}>
            {formatTimestamp(value)}
          </Tag>
        ) : "—",
    },
    {
      title: "Condition",
      dataIndex: "condition",
      key: "condition",
      render: (value) => value || "—",
      sorter: (a, b) => String(a.condition || "").localeCompare(String(b.condition || "")),
      ...getColumnSearchProps("condition", "Condition"),
    },
    {
      title: "Checkout Notes",
      dataIndex: "checkout_notes",
      key: "checkout_notes",
      render: (value) => value || "—",
      sorter: (a, b) => String(a.checkout_notes || "").localeCompare(String(b.checkout_notes || "")),
      ...getColumnSearchProps("checkout_notes", "Checkout Notes"),
    },
    {
      title: "Check-In Notes",
      dataIndex: "checkin_notes",
      key: "checkin_notes",
      render: (value) => value || "—",
      sorter: (a, b) => String(a.checkin_notes || "").localeCompare(String(b.checkin_notes || "")),
      ...getColumnSearchProps("checkin_notes", "Check-In Notes"),
    },
    {
      title: "Actions",
      key: "actions",
      render: (_, record) => (
        <Space wrap>
          {record.status === "checked_out" ? (
            <Button onClick={() => openAssetCheckinModal(record)}>Check In</Button>
          ) : (
            <Button onClick={() => openAssetCheckoutModal(record)}>Checkout</Button>
          )}

          {record.status === "checked_out" ? (
            <Button
              danger
              icon={<DeleteOutlined />}
              onClick={() => message.warning("This asset cannot be deleted while it is checked out. Check it in first, then delete it.")}
            >
              Delete
            </Button>
          ) : (
            <Popconfirm
              title="Delete asset?"
              description={`Are you sure you want to delete ${record.asset_tag}?`}
              onConfirm={() => handleDeleteAsset(record.id)}
              okText="Yes"
              cancelText="No"
            >
              <Button danger icon={<DeleteOutlined />} loading={assetActionLoading}>
                Delete
              </Button>
            </Popconfirm>
          )}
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

          <Select
            value={categoryFilter}
            onChange={setCategoryFilter}
            style={{ width: 180 }}
          >
            <Select.Option value="All">All Categories</Select.Option>
            {allCategoryOptions.map((cat) => (
              <Select.Option key={cat} value={cat}>
                {cat}
              </Select.Option>
            ))}
          </Select>

          <Button type={statusFilter === "All" ? "primary" : "default"} onClick={() => setStatusFilter("All")}>
            All
          </Button>

          <Button type={statusFilter === "Low Stock" ? "primary" : "default"} onClick={() => setStatusFilter("Low Stock")}>
            Low
          </Button>

          <Button type={statusFilter === "Out of Stock" ? "primary" : "default"} onClick={() => setStatusFilter("Out of Stock")}>
            Out
          </Button>

          <Button type="primary" icon={<PlusOutlined />} onClick={() => setIsAddModalOpen(true)} disabled={!user}>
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
          scroll={{ x: "max-content" }}
        />
      </Card>

      <Card title="Recent Checkouts" style={{ marginTop: 16 }}>
        <Table
          columns={checkoutHistoryColumns}
          dataSource={checkoutHistory}
          rowKey="id"
          loading={historyLoading}
          pagination={{ pageSize: 5 }}
          scroll={{ x: "max-content" }}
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
              <Descriptions.Item label="Category">{selectedItem.category}</Descriptions.Item>
              <Descriptions.Item label="Location">{selectedItem.location}</Descriptions.Item>
              <Descriptions.Item label="Current Available">{selectedItem.available_quantity}</Descriptions.Item>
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
                checkedOutBy: getDisplayName(),
                checkedOutTo: "",
                expectedReturnDate: null,
                notes: "",
              }}
            >
              <Form.Item name="quantity" label="Quantity" rules={[{ required: true, message: "Please enter a quantity" }]}>
                <InputNumber min={1} max={Number(selectedItem.available_quantity)} style={{ width: "100%" }} />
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
  rules={[{ required: true, message: "Please select who received the item" }]}
>
  <Select
    showSearch
    placeholder="Select staff/faculty"
    optionFilterProp="children"
  >
    {userOptions.map((u) => (
      <Select.Option
        key={u.uid || u.id || u.email}
        value={getUserDisplayName(u)}
      >
        {getUserDisplayName(u)}
      </Select.Option>
    ))}
  </Select>
</Form.Item>

              <Form.Item
                name="expectedReturnDate"
                label="Expected Return Date"
                rules={[{ required: true, message: "Please select an expected return date" }]}
              >
                <DatePicker style={{ width: "100%" }} disabledDate={(current) => current && current.valueOf() < new Date().setHours(0, 0, 0, 0)} />
              </Form.Item>

              <Form.Item name="notes" label="Notes">
                <TextArea rows={4} placeholder="Optional notes" />
              </Form.Item>

              <Space direction="vertical" style={{ width: "100%" }}>
                <Text>Current available: <strong>{selectedItem.available_quantity}</strong></Text>
                <Text>After checkout: <strong>{projectedRemaining ?? selectedItem.available_quantity}</strong></Text>

                <Button type="primary" htmlType="submit" loading={checkoutLoading} disabled={isCheckoutInvalid} block>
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
              <Descriptions.Item label="Category">{selectedItem.category}</Descriptions.Item>
              <Descriptions.Item label="Location">{selectedItem.location}</Descriptions.Item>
              <Descriptions.Item label="Currently Checked Out">{selectedItem.checked_out_quantity}</Descriptions.Item>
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
                checkedInBy: getDisplayName(),
                returnedBy: "",
                condition: "",
                notes: "",
              }}
            >
              <Form.Item name="quantity" label="Quantity" rules={[{ required: true, message: "Please enter a quantity" }]}>
                <InputNumber min={1} max={Number(selectedItem.checked_out_quantity || 0)} style={{ width: "100%" }} />
              </Form.Item>

              <Form.Item
                name="checkedInBy"
                label="Checked In By"
                rules={[
                  { required: true, message: "Please enter who checked in the item" },
                  { whitespace: true, message: "This field cannot be empty" },
                ]}
              >
                <Select showSearch placeholder="Select staff member" optionFilterProp="children">
                  {userOptions.map((u) => (
                    <Select.Option key={u.uid || u.id || u.email} value={getUserDisplayName(u)}>
                      {getUserDisplayName(u)}
                    </Select.Option>
                  ))}
                </Select>
              </Form.Item>

              <Form.Item
                name="returnedBy"
                label="Returned By"
                rules={[
                  { required: true, message: "Please enter who returned the item" },
                  { whitespace: true, message: "This field cannot be empty" },
                ]}
              >
                <Select showSearch placeholder="Select person returning item" optionFilterProp="children">
                  {userOptions.map((u) => (
                    <Select.Option key={u.uid || u.id || u.email} value={getUserDisplayName(u)}>
                      {getUserDisplayName(u)}
                    </Select.Option>
                  ))}
                </Select>
              </Form.Item>

              <Form.Item name="condition" label="Returned Condition">
                <Select placeholder="Select condition">
                  <Select.Option value="Good">Good</Select.Option>
                  <Select.Option value="Damaged">Damaged</Select.Option>
                  <Select.Option value="Needs Repair">Needs Repair</Select.Option>
                </Select>
              </Form.Item>

              <Form.Item name="notes" label="Notes / Comments">
                <TextArea rows={4} placeholder="Condition notes or comments" />
              </Form.Item>

              <Button type="primary" htmlType="submit" loading={checkinLoading} disabled={isCheckinInvalid} block>
                Confirm Check-In
              </Button>
            </Form>
          </>
        )}
      </Drawer>

      <Modal
        open={assetCheckoutModalOpen}
        onCancel={closeAssetCheckoutModal}
        footer={null}
        title={`Asset Checkout${selectedAsset ? ` - ${selectedAsset.asset_tag}` : ""}`}
        destroyOnClose
      >
        {selectedAsset && (
          <>
            <Descriptions column={1} size="small" bordered style={{ marginBottom: 16 }}>
              <Descriptions.Item label="Item">{selectedAsset.item_name}</Descriptions.Item>
              <Descriptions.Item label="Asset Tag">{selectedAsset.asset_tag}</Descriptions.Item>
              <Descriptions.Item label="Barcode">{selectedAsset.barcode || "—"}</Descriptions.Item>
              <Descriptions.Item label="Current Status">{formatStatusLabel(selectedAsset.status)}</Descriptions.Item>
            </Descriptions>

            <Form
              form={assetCheckoutForm}
              layout="vertical"
              onFinish={handleAssetCheckout}
              initialValues={{
                checkedOutBy: getDisplayName(),
                checkedOutTo: "",
                expectedReturnDate: null,
                notes: "",
              }}
            >
              <Form.Item
                name="checkedOutBy"
                label="Checked Out By"
                rules={[
                  { required: true, message: "Please enter who checked out the asset" },
                  { whitespace: true, message: "This field cannot be empty" },
                ]}
              >
                <Input />
              </Form.Item>

             <Form.Item
  name="checkedOutTo"
  label="Checked Out To"
  rules={[{ required: true, message: "Please select who received the asset" }]}
>
  <Select
    showSearch
    placeholder="Select staff/faculty"
    optionFilterProp="children"
  >
    {userOptions.map((u) => (
      <Select.Option
        key={u.uid || u.id || u.email}
        value={getUserDisplayName(u)}
      >
        {getUserDisplayName(u)}
      </Select.Option>
    ))}
  </Select>
</Form.Item>

              <Form.Item
                name="expectedReturnDate"
                label="Expected Return Date"
                rules={[{ required: true, message: "Please select an expected return date" }]}
              >
                <DatePicker style={{ width: "100%" }} disabledDate={(current) => current && current.valueOf() < new Date().setHours(0, 0, 0, 0)} />
              </Form.Item>

              <Form.Item name="notes" label="Comments">
                <TextArea rows={4} placeholder="Optional checkout comments" />
              </Form.Item>

              <Button type="primary" htmlType="submit" loading={assetActionLoading} block>
                Confirm Asset Checkout
              </Button>
            </Form>
          </>
        )}
      </Modal>

      <Modal
        open={assetCheckinModalOpen}
        onCancel={closeAssetCheckinModal}
        footer={null}
        title={`Asset Check-In${selectedAsset ? ` - ${selectedAsset.asset_tag}` : ""}`}
        destroyOnClose
      >
        {selectedAsset && (
          <>
            <Descriptions column={1} size="small" bordered style={{ marginBottom: 16 }}>
              <Descriptions.Item label="Item">{selectedAsset.item_name}</Descriptions.Item>
              <Descriptions.Item label="Asset Tag">{selectedAsset.asset_tag}</Descriptions.Item>
              <Descriptions.Item label="Checked Out To">{selectedAsset.checked_out_to || "—"}</Descriptions.Item>
              <Descriptions.Item label="Expected Return">
                {selectedAsset.expected_return_date ? formatTimestamp(selectedAsset.expected_return_date) : "—"}
              </Descriptions.Item>
            </Descriptions>

            <Form
              form={assetCheckinForm}
              layout="vertical"
              onFinish={handleAssetCheckin}
              initialValues={{
                checkedInBy: getDisplayName(),
                condition: "",
                notes: "",
              }}
            >
              <Form.Item
                name="checkedInBy"
                label="Checked In By"
                rules={[
                  { required: true, message: "Please enter who checked in the asset" },
                  { whitespace: true, message: "This field cannot be empty" },
                ]}
              >
              <Select showSearch placeholder="Select staff member" optionFilterProp="children">
                {userOptions.map((u) => (
                  <Select.Option key={u.uid || u.id || u.email} value={getUserDisplayName(u)}>
                    {getUserDisplayName(u)}
                  </Select.Option>
                ))}
              </Select>
              </Form.Item>

              <Form.Item
                name="returnedBy"
                label="Returned By"
                rules={[
                  { required: true, message: "Please enter who returned the asset" },
                  { whitespace: true, message: "This field cannot be empty" },
                ]}
              >
              <Select showSearch placeholder="Select person returning item" optionFilterProp="children">
                {userOptions.map((u) => (
                  <Select.Option key={u.uid || u.id || u.email} value={getUserDisplayName(u)}>
                    {getUserDisplayName(u)}
                  </Select.Option>
                ))}
              </Select>
              </Form.Item>

              <Form.Item
                name="condition"
                label="Returned Condition"
                rules={[{ required: true, message: "Please select the returned condition" }]}
              >
                <Select placeholder="Select condition">
                  <Select.Option value="Good">Good</Select.Option>
                  <Select.Option value="Damaged">Damaged</Select.Option>
                  <Select.Option value="Needs Repair">Needs Repair</Select.Option>
                </Select>
              </Form.Item>

              <Form.Item name="notes" label="Comments">
                <TextArea rows={4} placeholder="Condition notes or comments" />
              </Form.Item>

              <Button type="primary" htmlType="submit" loading={assetActionLoading} block>
                Confirm Asset Check-In
              </Button>
            </Form>
          </>
        )}
      </Modal>

      <Modal open={assetModalOpen} onCancel={closeAssetModal} footer={null} title={`Add Asset${selectedAssetParent ? ` - ${selectedAssetParent.itemName}` : ""}`} destroyOnClose>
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
  rules={[{ required: true, message: "Please select or enter the item name" }]}
>
  <Select
    showSearch
    allowClear
    placeholder="Select existing item name"
    optionFilterProp="children"
  >
    {[
  ...new Set([
    ...ITEM_NAME_OPTIONS,
    ...inventoryData.map((item) => item.itemName).filter(Boolean),
  ]),
].map((name) => (
      <Select.Option key={name} value={name}>
        {name}
      </Select.Option>
    ))}
  </Select>
</Form.Item>

          <Form.Item name="category" label="Category" rules={[{ required: true, message: "Please select a category" }]}>
            <Select placeholder="Select category" onChange={(value) => setAddCategory(value)}>
              {allCategoryOptions.map((cat) => (
                <Select.Option key={cat} value={cat}>{cat}</Select.Option>
              ))}
            </Select>
          </Form.Item>

          {addCategory === "Other" && (
            <Form.Item
              name="customCategory"
              label="New Category"
              rules={[
                { required: true, message: "Please enter the new category" },
                { whitespace: true, message: "Category cannot be empty" },
              ]}
            >
              <Input placeholder="Example: Pens, Notebooks, Chargers" />
            </Form.Item>
          )}

          <Form.Item name="quantity" label="Quantity" rules={[{ required: true, message: "Please enter the quantity" }]}>
            <InputNumber min={1} style={{ width: "100%" }} />
          </Form.Item>

          <Form.Item name="location" label="Location" rules={[{ required: true, message: "Please select a location" }]}>
            <Select placeholder="Select location">
              {LOCATION_OPTIONS.map((loc) => (
                <Select.Option key={loc} value={loc}>{loc}</Select.Option>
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
  rules={[{ required: true, message: "Please select or enter the item name" }]}
>
  <Select
    showSearch
    allowClear
    placeholder="Select or type item name"
    optionFilterProp="children"
  >
    {[
      ...new Set([
        ...ITEM_NAME_OPTIONS,
        ...inventoryData.map((item) => item.itemName).filter(Boolean),
      ]),
    ].map((name) => (
      <Select.Option key={name} value={name}>
        {name}
      </Select.Option>
    ))}
  </Select>
</Form.Item>

          <Form.Item name="category" label="Category" rules={[{ required: true, message: "Please select a category" }]}>
            <Select placeholder="Select category" onChange={(value) => setEditCategory(value)}>
              {allCategoryOptions.map((cat) => (
                <Select.Option key={cat} value={cat}>{cat}</Select.Option>
              ))}
            </Select>
          </Form.Item>

          {editCategory === "Other" && (
            <Form.Item
              name="customCategory"
              label="New Category"
              rules={[
                { required: true, message: "Please enter the new category" },
                { whitespace: true, message: "Category cannot be empty" },
              ]}
            >
              <Input placeholder="Example: Pens, Notebooks, Chargers" />
            </Form.Item>
          )}

          <Form.Item name="quantity" label="Quantity" rules={[{ required: true, message: "Please enter the quantity" }]}>
            <InputNumber min={1} style={{ width: "100%" }} />
          </Form.Item>

          <Form.Item name="location" label="Location" rules={[{ required: true, message: "Please select a location" }]}>
            <Select placeholder="Select location">
              {LOCATION_OPTIONS.map((loc) => (
                <Select.Option key={loc} value={loc}>{loc}</Select.Option>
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
