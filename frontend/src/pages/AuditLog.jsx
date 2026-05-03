// Superuser-only page showing all entries from the activity_log Firestore collection.
// Sprint 6 TODO: add date range filter and export to CSV
import { useState, useEffect } from 'react';
import { Table, Tag, Typography, Card, Input, Button, theme, message } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import { collection, getDocs, query, orderBy } from 'firebase/firestore';
import { db } from '../config/firebaseConfig';
import { useThemeMode, ACTION_COLORS } from '../contexts/ThemeContext';

const { Title, Text } = Typography;

const ACTION_CONFIG = {
    // User management
    user_created:                { category: 'created', label: 'User Created' },
    user_updated:                { category: 'updated', label: 'User Updated' },
    user_disabled:               { category: 'deleted', label: 'User Disabled' },
    // Requests
    request_created:             { category: 'created', label: 'Request Created' },
    request_updated:             { category: 'updated', label: 'Request Updated' },
    request_approved:            { category: 'created', label: 'Request Approved' },
    request_rejected:            { category: 'deleted', label: 'Request Rejected' },
    request_status_changed:      { category: 'updated', label: 'Request Status Changed' },
    request_comment_added:       { category: 'comment', label: 'Comment Added' },
    // Accounts
    account_created:                 { category: 'created', label: 'Account Created' },
    account_updated:                 { category: 'updated', label: 'Account Updated' },
    account_deleted:                 { category: 'deleted', label: 'Account Deleted' },
    account_credited:                { category: 'created', label: 'Account Credited' },
    account_debited:                 { category: 'updated', label: 'Account Debited' },
    // Inventory
    inventory_item_created:          { category: 'created', label: 'Inventory Item Created' },
    inventory_item_updated:          { category: 'updated', label: 'Inventory Item Updated' },
    inventory_item_deleted:          { category: 'deleted', label: 'Inventory Item Deleted' },
    inventory_asset_created:         { category: 'created', label: 'Asset Created' },
    inventory_asset_deleted:         { category: 'deleted', label: 'Asset Deleted' },
    inventory_asset_checked_in:      { category: 'updated', label: 'Asset Checked In' },
    inventory_asset_checked_out:     { category: 'updated', label: 'Asset Checked Out' },
    inventory_quantity_checked_in:   { category: 'updated', label: 'Quantity Checked In' },
    inventory_quantity_checked_out:  { category: 'updated', label: 'Quantity Checked Out' },
};

const AuditLog = () => {
    const { token } = theme.useToken();
    const { isDark } = useThemeMode();
    const [logs, setLogs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [userMap, setUserMap] = useState({});
    const [tableParams, setTableParams] = useState({
        pagination: { current: 1, pageSize: 20 },
    });

    useEffect(() => {
        const fetchData = async () => {
            setLoading(true);
            try {
                // build uid -> name map
                const usersSnap = await getDocs(collection(db, 'users'));
                const map = {};
                usersSnap.docs.forEach((doc) => {
                    const { firstName, lastName } = doc.data();
                    if (firstName || lastName) {
                        map[doc.id] = [firstName, lastName].filter(Boolean).join(' ');
                    }
                });
                setUserMap(map);

                // fetch all activity log entries sorted by most recent first
                const q = query(collection(db, 'activity_log'), orderBy('timestamp', 'desc'));
                const logsSnap = await getDocs(q);
                const entries = logsSnap.docs.map((doc) => ({
                    id: doc.id,
                    ...doc.data(),
                }));
                setLogs(entries);
            } catch (err) {
                console.error('AuditLog fetch error:', err);
                message.error("We couldn't retrieve the activity logs. The database might be temporarily unavailable.");
                setLogs([]);
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, []);

    // reusable column search filter — same pattern as Requests.jsx
    const makeSearchFilter = (dataIndex, customMap = null) => ({
        filterDropdown: ({ setSelectedKeys, selectedKeys, confirm }) => (
            <div style={{ padding: 8 }}>
                <Input
                    autoFocus
                    placeholder="Search..."
                    value={selectedKeys[0]}
                    onChange={(e) => {
                        setSelectedKeys(e.target.value ? [e.target.value] : []);
                        confirm({ closeDropdown: false });
                    }}
                    onPressEnter={() => confirm()}
                    onBlur={() => confirm()}
                />
                <Button onClick={() => confirm()} type="primary" size="small" style={{ marginTop: 8, width: '100%' }}>
                    Search
                </Button>
            </div>
        ),
        filterIcon: () => <SearchOutlined />,
        onFilter: (value, record) => {
            const text = customMap
                ? (customMap[record[dataIndex]] || '')
                : (record[dataIndex] || '');
            return text.toString().toLowerCase().includes(value.toLowerCase());
        },
    });

    const columns = [
        {
            title: 'Action',
            dataIndex: 'action',
            key: 'action',
            width: 200,
            filters: Object.entries(ACTION_CONFIG)
                .map(([value, { label }]) => ({ text: label, value }))
                .sort((a, b) => a.text.localeCompare(b.text)),
            onFilter: (value, record) => record.action === value,
            render: (action) => {
                const config = ACTION_CONFIG[action] || { category: '_default', label: action };
                const palette = isDark ? ACTION_COLORS.dark : ACTION_COLORS.light;
                const color = palette[config.category] || palette._default;

                return isDark && color
                    ? <Tag style={{ color, borderColor: color, background: 'transparent' }}>{config.label}</Tag>
                    : <Tag color={color}>{config.label}</Tag>;
            },
        },
        {
            title: 'Target',
            dataIndex: 'targetName',
            key: 'targetName',
            width: 180,
            ...makeSearchFilter('targetName'),
            sorter: (a, b) => (a.targetName || '').localeCompare(b.targetName || ''),
            render: (name) => <Text strong>{name || '—'}</Text>,
        },
        {
            title: 'Details',
            dataIndex: 'details',
            key: 'details',
            ...makeSearchFilter('details'),
            render: (details) => details || '—',
        },
        {
            title: 'Performed By',
            dataIndex: 'actorUid',
            key: 'actorUid',
            width: 150,
            ...makeSearchFilter('actorUid', userMap),
            sorter: (a, b) => {
                const aName = userMap[a.actorUid] || '';
                const bName = userMap[b.actorUid] || '';
                return aName.localeCompare(bName);
            },
            render: (uid) => userMap[uid] || (uid ? '—' : 'System'),
        },
        {
            title: 'Timestamp',
            dataIndex: 'timestamp',
            key: 'timestamp',
            width: 180,
            sorter: (a, b) => {
                const aTime = a.timestamp?.toDate ? a.timestamp.toDate() : new Date(a.timestamp);
                const bTime = b.timestamp?.toDate ? b.timestamp.toDate() : new Date(b.timestamp);
                return bTime - aTime;
            },
            defaultSortOrder: 'ascend',
            render: (ts) => {
                if (!ts) return '—';
                const date = ts.toDate ? ts.toDate() : new Date(ts);
                return date.toLocaleString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit',
                    second: '2-digit',
                });
            },
        },
    ];

    return (
        <div style={{ padding: 16 }}>
            <div>
                <Title level={3} style={{ margin: 0, color: token.colorText }}>
                    Audit Log
                </Title>
                <Text type="secondary">System activity history</Text>
            </div>

            <Card style={{ borderRadius: '8px', marginTop: 24 }} styles={{ body: { padding: 0 } }}>
                <Table
                    columns={columns}
                    dataSource={logs}
                    rowKey={(record) => record.id}
                    loading={loading}
                    pagination={tableParams.pagination}
                    onChange={(pagination) => setTableParams({ pagination })}
                    scroll={{ x: 900 }}
                    //if table is empty
                    locale={{ emptyText: 'No activity records found. If you expected data, the system may be offline.' }}
                />
            </Card>
        </div>
    );
};

export default AuditLog;
