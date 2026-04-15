// Superuser-only page showing all entries from the activity_log Firestore collection.
// Sprint 6 TODO: add date range filter, action type filter, and export to CSV
import { useState, useEffect } from 'react';
import { Table, Tag, Typography, Card, theme } from 'antd';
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
    request_status_changed:      { category: 'updated', label: 'Request Status Changed' },
    // Travel authorization
    travel_auth_created:         { category: 'created', label: 'Travel Auth Created' },
    travel_auth_status_changed:  { category: 'updated', label: 'Travel Auth Status Changed' },
    // Accounts
    account_created:             { category: 'created', label: 'Account Created' },
    account_updated:             { category: 'updated', label: 'Account Updated' },
    account_deleted:             { category: 'deleted', label: 'Account Deleted' },
    // Inventory
    inventory_item_added:        { category: 'created', label: 'Inventory Added' },
    inventory_item_updated:      { category: 'updated', label: 'Inventory Updated' },
    inventory_item_deleted:      { category: 'deleted', label: 'Inventory Deleted' },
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
                setLogs([]);
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, []);

    const columns = [
        {
            title: 'Action',
            dataIndex: 'action',
            key: 'action',
            filters: Object.entries(ACTION_CONFIG).map(([value, { label }]) => ({ text: label, value })),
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
            render: (name) => <Text strong>{name || '—'}</Text>,
        },
        {
            title: 'Details',
            dataIndex: 'details',
            key: 'details',
            render: (details) => details || '—',
        },
        {
            title: 'Performed By',
            dataIndex: 'actorUid',
            key: 'actorUid',
            render: (uid) => userMap[uid] || (uid ? '—' : 'System'),
        },
        {
            title: 'Timestamp',
            dataIndex: 'timestamp',
            key: 'timestamp',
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
                    scroll={{ x: 800 }}
                />
            </Card>
        </div>
    );
};

export default AuditLog;
