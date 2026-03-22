import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Button, Tag, Descriptions, Input, Card, Typography, Spin, Space, Divider, Empty, message, Alert } from 'antd';
import { LeftOutlined, CheckCircleOutlined, CloseCircleOutlined, InfoCircleOutlined, EditOutlined, SaveOutlined } from '@ant-design/icons';
import { db, auth } from "../config/firebaseConfig.js"; 
import { doc, getDoc, updateDoc } from "firebase/firestore";
import { FORM_CONFIGS } from '../config/formConfigs';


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

function getStatusColor(status) {
  const s = (status || "").toLowerCase().trim();
  if (s === "approved" || s === "completed") return "green";
  if (s === "rejected") return "volcano";
  if (s === "under_review") return "orange";
  if (s === "pending_info") return "purple";
  if (s === "submitted_for_processing") return "cyan";
  return "blue";
}

const RequestDetailsPage = () => {
    const { requestId } = useParams();
    const navigate = useNavigate();

    const [request, setRequest] = useState(null);
    const [loading, setLoading] = useState(true);
    const [activeAction, setActiveAction] = useState(null);
    const [actionMessage, setActionMessage] = useState('');
    const [userMap, setUserMap] = useState({});
    const config = FORM_CONFIGS[request?.request_type];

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
                // Hardcode 'requests' since they are all in one place now
                const docRef = doc(db, "requests", requestId); 
                const docSnap = await getDoc(docRef);
                
                if (docSnap.exists()) {
                    setRequest({ id: docSnap.id, ...docSnap.data() });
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
            const { id, ...dataToSave } = editedRequest;
            await updateDoc(docRef, editedRequest);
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
            await fetch(`http://localhost:8000/api/requests/${requestId}/${action}`, {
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

    // requester is immutable — never allow editing who submitted
    const readOnlyInEditMode = new Set(['requester']);

    // fields hidden from the table (status_message shown in Alert above, status shown in header tag)
    const hiddenFields = new Set(['id', 'originCollection', 'key', 'request_type', 'status', 'status_message']);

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
        <div style={{ padding: '24px', maxWidth: '1000px', margin: '0 auto' }}>
            
            {/* back button using Ant Design icon and Tailwind for margin */}
            <Button 
                icon={<LeftOutlined />} 
                onClick={() => navigate(-1)} 
                className="mb-6"
            >
                Back to Requests
            </Button>

            {/* main request container */}
            <Card 
                variant="borderless"
                className="shadow-sm"
                title={
                    <Space>
                        <Title level={4} style={{ margin: 0 }}>
                            {config?.label || request?.request_type || "Request Detail"}
                        </Title>
                        {/* status tag color */}
                        <Tag color="processing">{request.status?.toUpperCase()}</Tag>
                    </Space>
                }
                extra={<Text type="secondary">Doc ID: {request.id}</Text>}
            >
                {/* display status message at the top */}
                {request.status_message && (
                    <Alert
                        title={<Text strong>Status Message</Text>}
                        description={request.status_message}
                        type="info"
                        showIcon
                        style={{ marginBottom: '20px', borderLeft: '5px solid #1890ff' }}
                    />
                )}
                {/* displaying request fields */}
                <Descriptions bordered column={1} size="middle">
                    {Object.entries(editedRequest || {}).map(([key, value]) => {
                        const hiddenFields = ['id', 'originCollection', 'key', 'request_type', 'status'];
                        if (hiddenFields.includes(key)) return null;

                        //check if it's a Firebase timestamp
                        const isTimestamp = value?.toDate && typeof value.toDate === 'function';

                        return (
                            <Descriptions.Item key={key} label={formatLabel(key)}>
                                {isEditing && !isTimestamp ? (
                                    <Input 
                                        value={value} 
                                        onChange={(e) => setEditedRequest({
                                            ...editedRequest,
                                            [key]: e.target.value
                                        })} 
                                    />
                                ) : (
                                    // Display Logic
                                    isTimestamp 
                                        ? value.toDate().toLocaleDateString() 
                                        : String(value)
                                )}
                            </Descriptions.Item>
                        );
                    })}
                    
                    {/* Specifically handle Firebase Timestamps to show human-readable dates */}
                    {Object.entries(request).map(([key, value]) => {
                        if (value?.toDate) {
                            return (
                                <Descriptions.Item key={key} label={formatLabel(key)}>
                                    {value.toDate().toLocaleDateString()}
                                </Descriptions.Item>
                            );
                        }
                        return null;
                    })}
                </Descriptions>

                <Divider />

                {/* action buttons footer (shown when not editing) */}
                {!isEditing && (
                    <div className="flex flex-col gap-4">
                        <Space size="middle">
                            <Button type="primary" icon={<CheckCircleOutlined />} onClick={() => handleAction('approved')}>
                                Approve
                            </Button>
                            <Button danger icon={<CloseCircleOutlined />} onClick={() => setActiveAction('rejected')}>
                                Reject
                            </Button>
                            <Button icon={<InfoCircleOutlined />} onClick={() => setActiveAction('pending_info')}>
                                Request More Info
                            </Button>
                        </Space>

                        {activeAction && (
                            <Card size="small" className="bg-gray-50 mt-4" title={activeAction === 'rejected' ? "Reason" : "Message"}>
                                <TextArea rows={4} value={actionMessage} onChange={e => setActionMessage(e.target.value)} />
                                <Button type="primary" className="mt-3" danger={activeAction === 'rejected'} onClick={() => handleAction(activeAction, actionMessage)}>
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