import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Button, Tag, Descriptions, Input, Select, Card, Typography, Spin, Space, Divider, Empty, message, Alert } from 'antd';
import { LeftOutlined, CheckCircleOutlined, CloseCircleOutlined, InfoCircleOutlined, EditOutlined, SaveOutlined, PaperClipOutlined } from '@ant-design/icons';
import { db, auth } from "../config/firebaseConfig.js";
import { collection, doc, getDoc, getDocs, updateDoc } from "firebase/firestore";
import { useFormConfigs } from '../hooks/useFormConfigs';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useThemeMode, STATUS_COLORS } from '../contexts/ThemeContext';
import { formatStatus } from '../utils/statusHelpers';

const { Title, Text } = Typography;
const { TextArea } = Input;

// common fields shown first in every request type, in this order
const COMMON_FIELDS_ORDER = [
    'request_id',
    'requester',
    'assignee',
    'submitted_at',
    'dueDate',
    'updated_at',
];

const RequestDetailsPage = () => {
    const { isDark } = useThemeMode();
    const { formConfigs: FORM_CONFIGS} = useFormConfigs();
    const { requestId } = useParams();
    const navigate = useNavigate();
    const { role, user } = useAuth();

    const [request, setRequest] = useState(null);
    const [loading, setLoading] = useState(true);
    const [activeAction, setActiveAction] = useState(null);
    const [actionMessage, setActionMessage] = useState('');
    const [userMap, setUserMap] = useState({});
    const config = FORM_CONFIGS[request?.request_type];

    // uid → "First Last" lookup built once on mount — same pattern as Requests.jsx
    useEffect(() => {
        const fetchUsers = async () => {
            try {
                const snapshot = await getDocs(collection(db, "users"));
                const map = {};
                snapshot.docs.forEach((doc) => {
                    const { firstName, lastName } = doc.data();
                    if (firstName || lastName) {
                        map[doc.id] = [firstName, lastName].filter(Boolean).join(" ");
                    }
                });
                setUserMap(map);
            } catch (err) {
                console.error("Failed to fetch users for name lookup:", err);
            }
        };
        fetchUsers();
    }, []);

    //for editing
    const [isEditing, setIsEditing] = useState(false);
    const [editedRequest, setEditedRequest] = useState(null);
    //update editedRequest whenever the main request is loaded
    useEffect(() => {
        if (request) setEditedRequest(request);
    }, [request]);

    //get the request's document from Firestore when page loads
    useEffect(() => {
        const fetchRequest = async () => {
            try {
                const docRef = doc(db, "requests", requestId); 
                const docSnap = await getDoc(docRef);
                
                if (docSnap.exists()) {
                    const data = { id: docSnap.id, ...docSnap.data() };
                    setRequest(data);
                    setEditedRequest(data);
                }
            } catch (error) {
                console.error("Error fetching request:", error);
            } finally {
                setLoading(false);
            }
        };
        fetchRequest();
    }, [requestId]);

    //write to firebase any changes made
    const handleSave = async () => {
        try {
            setLoading(true);
            const docRef = doc(db, "requests", requestId);
            //remove 'id' from the object before saving to Firestore
            const { id: _id, ...dataToSave } = editedRequest;
            await updateDoc(docRef, dataToSave);
            setRequest(editedRequest); //update
            setIsEditing(false);
        } catch (error) {
            console.error("Error updating document:", error);
            message.error("Failed to update request.");
        } finally {
            setLoading(false);
        }
    };

    //handle approval or rejection logic through backend
    const handleAction = async (action, message = '') => {
        try {
            const token = await auth.currentUser.getIdToken();
            await fetch(`/api/requests/${requestId}/${action}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                },
                body: JSON.stringify({ message }),
            });
            navigate('/requests'); 
        } catch (error) {
            console.error('Action failed:', error);
        }
    }

    // requester and request_id are immutable — never allow editing who submitted
    const readOnlyInEditMode = new Set(['request_id', 'requester', 'supporting_documents']);

    // fields hidden from the table (status_message shown in Alert above, status shown in header tag)
    const hiddenFields = new Set(['id', 'originCollection', 'key', 'request_type', 'status', 'status_message', 'supporting_documents_preloaded']);

    // returns fields in a consistent order: common header fields first, then type-specific (from formConfig), then any extras
    const getOrderedEntries = () => {
        if (!editedRequest) return [];
        const allKeys = Object.keys(editedRequest).filter(k => !hiddenFields.has(k));
        const typeSpecificKeys = (config?.fields || []).map(f => f.name);
        const knownKeys = new Set([...COMMON_FIELDS_ORDER, ...typeSpecificKeys]);
        const extraKeys = allKeys.filter(k => !knownKeys.has(k));
        const ordered = [
            ...COMMON_FIELDS_ORDER.filter(k => allKeys.includes(k)),
            ...typeSpecificKeys.filter(k => allKeys.includes(k)),
            ...extraKeys,
        ];
        return ordered.map(k => [k, editedRequest[k]]);
    };

    //change text like request_info to Request Info
    const formatLabel = (key) => {
        // 1. Replace underscores with spaces
        // 2. Add a space before capital letters (for camelCase)
        const result = key
            .replace(/_/g, " ")
            .replace(/([A-Z])/g, " $1");

        // 3. Capitalize the first letter of every word for a clean UI
        return result
            .trim()
            .split(" ")
            .map(word => word.charAt(0).toUpperCase() + word.slice(1))
            .join(" ");
    };

    //show a spinner while the data is loading
    if (loading) return <div style={{ display: "flex", justifyContent: "center", padding: 80 }}><Spin size="large" /></div>;
    
    //show empty state if the ID in the URL doesn't exist in Firestore
    if (!request) return <Empty description="Request not found" />;

    return (
        <div style={{ padding: '24px', maxWidth: '1600px', margin: '0 auto' }}>
            
            {/* back button */}
            <Button
                icon={<LeftOutlined />}
                onClick={() => navigate(-1)}
                style={{ marginBottom: 24 }}
            >
                Back to Requests
            </Button>

            {/* main request container */}
            <Card
                bordered={false}
                title={
                    <Space>
                        <Title level={4} style={{ margin: 0 }}>
                            {config?.label || request?.request_type || "Request Detail"}
                        </Title>
                        {(() => {
                            const palette = isDark ? STATUS_COLORS.dark : STATUS_COLORS.light;
                            const color = palette[request.status] || palette._default;
                            return isDark && color
                                ? <Tag style={{ color, borderColor: color, background: "transparent" }}>{formatStatus(request.status)}</Tag>
                                : <Tag color={color}>{formatStatus(request.status)}</Tag>;
                        })()}
                    </Space>
                }
                extra={
                    <Space>
                        {/* edit/save buttons should only be visible if 
                            1. you are admin
                            2. you are front desk & are labeled as assignee */}
                        {(role === 'superuser' || role === 'admin' || (role === 'front_desk' && request.assignee === user.uid)) && (
                            isEditing ? (
                                <>
                                    <Button onClick={() => { setIsEditing(false); setEditedRequest(request); }}>
                                        Cancel
                                    </Button>
                                    <Button type="primary" icon={<SaveOutlined />} onClick={handleSave}>
                                        Save
                                    </Button>
                                </>
                            ) : (
                                <Button icon={<EditOutlined />} onClick={() => setIsEditing(true)}>
                                    Edit
                                </Button>
                            )
                        )}
                        <Text type="secondary" style={{ fontSize: '12px' }}>ID: {request.id}</Text>
                    </Space>
                }
            >
                {/* display status message at the top */}
                {request.status_message && (
                    <Alert
                        title={<Text strong>Status Message</Text>}
                        description={<Text style={{ fontSize: '16px' }}>{request.status_message}</Text>}
                        type="info"
                        showIcon
                        style={{ marginBottom: '20px', borderLeft: '5px solid #1890ff' }}
                    />
                )}
                {/* displaying request fields */}
                <Descriptions bordered column={1} size="default" labelStyle={{width: '350px', fontSize: '16px', fontWeight: '600', padding: '16px 24px'}} 
                contentStyle={{fontSize: '15px', padding: '16px 24px'}}>
                    {getOrderedEntries().map(([key, value]) => {
                        //check if it's a Firebase timestamp
                        const isTimestamp = value?.toDate && typeof value.toDate === 'function';

                        return (
                            <Descriptions.Item key={key} label={formatLabel(key)}>
                                {isEditing && !isTimestamp ? (
                                    readOnlyInEditMode.has(key) ? (
                                        key === 'supporting_documents' ? (
                                            value?.length > 0
                                                ? <Space direction="vertical" size={2}>
                                                    {value.map((doc, i) => (
                                                        <a key={i} href={doc.url} target="_blank" rel="noreferrer">
                                                            <PaperClipOutlined style={{ marginRight: 6 }} />
                                                            {doc.name}
                                                        </a>
                                                    ))}
                                                  </Space>
                                                : <Text type="secondary">—</Text>
                                        ) : (
                                        <Text type="secondary">{userMap[value] || value || "—"}</Text>
                                    )) : key === 'assignee' ? (
                                        <Select
                                            value={value}
                                            style={{ width: '100%' }}
                                            onChange={(uid) => setEditedRequest({ ...editedRequest, assignee: uid })}
                                            options={Object.entries(userMap).map(([uid, name]) => ({ value: uid, label: name }))}
                                            showSearch
                                        />
                                    ) : (
                                        <Input
                                            value={value}
                                            onChange={(e) => setEditedRequest({
                                                ...editedRequest,
                                                [key]: e.target.value
                                            })}
                                        />
                                    )
                                ) : (
                                    // Display Logic
                                    isTimestamp
                                        ? value.toDate().toLocaleDateString()
                                        : (key === 'requester' || key === 'assignee')
                                            ? (userMap[value] || '—')
                                            : key === 'supporting_documents'
                                                ? (value?.length > 0
                                                    ? <Space direction="vertical" size={2}>
                                                        {value.map((doc, i) => (
                                                            <a key={i} href={doc.url} target="_blank" rel="noreferrer">
                                                                <PaperClipOutlined style={{ marginRight: 6 }} />
                                                                {doc.name}
                                                            </a>
                                                        ))}
                                                    </Space>
                                                    : '—')
                                                : String(value ?? '—')
                                )}
                            </Descriptions.Item>
                        );
                    })}
                </Descriptions>

                <Divider />

                {/* action buttons footer (shown when not editing) */}
                {!isEditing && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                        <Space size="middle">
                            {/* admin only buttons */}
                            { (role === 'superuser' || role === 'admin') && (
                                <>
                                    <Button type="primary" icon={<CheckCircleOutlined />} onClick={() => handleAction('approved')}>
                                        Approve
                                    </Button>
                                    <Button danger icon={<CloseCircleOutlined />} onClick={() => setActiveAction('rejected')}>
                                        Reject
                                    </Button>
                                </>
                            )}
                            {/* only admin & front desk */}
                            { (role === 'superuser' || role === 'admin' || role === 'front_desk') && (
                                <Button icon={<InfoCircleOutlined />} onClick={() => setActiveAction('pending_info')}>
                                    Request More Info
                                </Button>
                            )}
                        </Space>

                        {activeAction && (
                            <Card size="small" style={{ marginTop: 16 }} title={activeAction === 'rejected' ? "Reason" : "Message"}>
                                <TextArea rows={4} value={actionMessage} onChange={e => setActionMessage(e.target.value)} />
                                <Button type="primary" style={{ marginTop: 12 }} danger={activeAction === 'rejected'} onClick={() => handleAction(activeAction, actionMessage)}>
                                    Submit
                                </Button>
                            </Card>
                        )}
                    </div>
                )}
            </Card>
        </div>
    );
};

export default RequestDetailsPage;