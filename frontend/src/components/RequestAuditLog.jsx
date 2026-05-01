import React, { useState, useEffect } from 'react';
import { Table, Tag, Spin, Empty } from 'antd';
import { collection, query, where, orderBy, getDocs } from 'firebase/firestore';
import { db } from '../config/firebaseConfig';
import { useThemeMode, STATUS_COLORS } from '../contexts/ThemeContext';

const AUDIT_ACTION_MAP = {
    request_created:        { label: 'Request Created', colorKey: 'submitted' },
    request_updated:        { label: 'Request Updated', colorKey: 'updated_by_requester' },
    request_approved:       { label: 'Request Approved', colorKey: 'approved' },
    request_rejected:       { label: 'Request Rejected', colorKey: 'rejected' },
    request_status_changed: { label: 'Status Changed',  colorKey: 'under_review' },
    request_comment_added:  { label: 'Comment Added',   colorKey: 'pending_info' },
};

// Actions hidden from the filter dropdown but still rendered with their label/color above.
const HIDDEN_FILTER_ACTIONS = new Set(['request_status_changed']);

const RequestAuditLog = ({ requestId, userMap }) => {
    const { isDark } = useThemeMode();
    const [logs, setLogs] = useState([]);
    const [loading, setLoading] = useState(true);

    //styling
    const getActionStyle = (action) => {
        const themeKey = isDark ? 'dark' : 'light';
        const palette = STATUS_COLORS[themeKey];
        const config = AUDIT_ACTION_MAP[action];

        if (!config) {
            const humanLabel = action 
                ? action.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
                : 'Unknown Action';

            return { 
                label: humanLabel,
                color: palette._default 
            };
        }

        return { 
            label: config.label, 
            color: palette[config.colorKey] 
        };
    };

    useEffect(() => {
        const fetchHistory = async () => {
            if (!requestId) return;
            setLoading(true);
            try {
                //querying the activity_log where targetUid matches this request's ID
                const q = query(
                    collection(db, "activity_log"),
                    where("targetUid", "==", requestId), 
                    orderBy("timestamp", "desc")
                );
                
                const querySnapshot = await getDocs(q);
                const entries = querySnapshot.docs.map(doc => ({
                    id: doc.id,
                    ...doc.data()
                }));
                setLogs(entries);
            } catch (err) {
                console.error("Error fetching request history:", err);
            } finally {
                setLoading(false);
            }
        };

        fetchHistory();
    }, [requestId]);

    //filters
    const uniqueActors = [...new Set(logs.map(log => log.actorUid))];
    const actorFilters = uniqueActors.map(uid => ({ 
        text: userMap[uid] || "System", 
        value: uid 
    }));
    const actionFilters = Object.entries(AUDIT_ACTION_MAP)
        .filter(([key]) => !HIDDEN_FILTER_ACTIONS.has(key))
        .map(([key, val]) => ({
            text: val.label,
            value: key
        }));

    const columns = [
        {
            title: 'Action',
            dataIndex: 'action',
            key: 'action',
            filters: actionFilters,
            filterSearch: true,
            onFilter: (value, record) => record.action === value,
            render: (action) => {
                const { label, color } = getActionStyle(action); 
                return isDark && color
                    ? <Tag style={{ color, borderColor: color, background: 'transparent' }}>{label}</Tag>
                    : <Tag color={color}>{label}</Tag>;
            },
        },
        {
            title: 'Details',
            dataIndex: 'details',
            key: 'details',
            render: (text) => (
                <div style={{ 
                    whiteSpace: 'pre-wrap', // This is the magic line for \n
                    wordWrap: 'break-word',
                    padding: '4px 0'
                }}>
                    {text}
                </div>
            ),
        },
        {
            title: 'Performed By',
            dataIndex: 'actorUid',
            key: 'actorUid',
            filters: actorFilters,
            filterSearch: true,
            onFilter: (value, record) => record.actorUid === value,
            render: (uid) => userMap[uid] || "System",
        },
        {
            title: 'Timestamp',
            dataIndex: 'timestamp',
            key: 'timestamp',
            width: 200,
            sorter: (a,b) => (a.timestamp?.toMillis() || 0) - (b.timestamp?.toMillis() || 0),
            defaultSortOrder: 'descend',
            render: (ts) => ts?.toDate().toLocaleString('en-US', {
                month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit'
            }) || '—',
        },
    ];

    if (loading) return <Spin style={{ display: 'block', margin: '20px auto' }} />;
    if (logs.length === 0) return <Empty description="No history recorded for this request" />;

    return (
        <Table 
            columns={columns} 
            dataSource={logs} 
            rowKey="id" 
            pagination={{ pageSize: 10 }} 
            size="middle" 
            //horizontal scrolling
            scroll={{ x: 800 }} 
        />
    );
};

export default RequestAuditLog;
