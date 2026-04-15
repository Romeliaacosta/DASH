import React, { useState, useEffect } from 'react';
import { Table, Tag, Typography, Spin, Empty } from 'antd';
import { collection, query, where, orderBy, getDocs } from 'firebase/firestore';
import { db } from '../config/firebaseConfig';

const { Text } = Typography;

const RequestAuditLog = ({ requestId, userMap }) => {
    const [logs, setLogs] = useState([]);
    const [loading, setLoading] = useState(true);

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
            //for error handeling
            const querySnapshot = await getDocs(q);
            console.log("Found logs:", querySnapshot.size); 
        };

        fetchHistory();
    }, [requestId]);

    const columns = [
        {
            title: 'Action',
            dataIndex: 'action',
            key: 'action',
            render: (action) => {
                //replace all underscores with spaces
                const displayAction = action.replace(/_/g, ' ').toUpperCase();

                return (
                    <Tag color={action.includes('created') ? 'green' : action.includes('comment') ? 'orange' : 'blue'}>
                        {displayAction}
                    </Tag>
                );
            },
        },
        {
            title: 'Details',
            dataIndex: 'details',
            key: 'details',
            render: (text) => <Text style={{ fontSize: '13px' }}>{text || '—'}</Text>,
        },
        {
            title: 'Performed By',
            dataIndex: 'actorUid',
            key: 'actorUid',
            render: (uid) => userMap[uid] || "System",
        },
        {
            title: 'Timestamp',
            dataIndex: 'timestamp',
            key: 'timestamp',
            render: (ts) => ts?.toDate().toLocaleString('en-US', {
                month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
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