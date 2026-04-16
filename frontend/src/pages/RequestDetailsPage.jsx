import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Button, Tag, Descriptions, Input, Select, Card, Typography, Spin, Space, Divider, Empty, message, Popover, Alert, Modal } from 'antd';
import { LeftOutlined, CheckCircleOutlined, CloseCircleOutlined, EditOutlined, SaveOutlined, PaperClipOutlined, CommentOutlined, HistoryOutlined } from '@ant-design/icons';
import { db, auth } from "../config/firebaseConfig.js";
import { collection, doc, getDoc, getDocs, updateDoc, addDoc, serverTimestamp } from "firebase/firestore";
import { useFormConfigs } from '../hooks/useFormConfigs';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useThemeMode, STATUS_COLORS } from '../contexts/ThemeContext';
import { formatStatus } from '../utils/statusHelpers';
import RequestAuditLog from '../components/RequestAuditLog.jsx';

const { Title, Text } = Typography;
const { TextArea } = Input;

/**
 * Records a detailed audit log entry to the activity_log collection.
 * * @param {string} action - The action type (e.g., 'request_updated', 'request_comment_added')
 * @param {string} requestId - The ID of the current request
 * @param {object} oldData - The state of the request BEFORE the update
 * @param {object} newData - The state of the request AFTER the update
 * @param {object} user - The current authenticated user object
 * @param {object} userMap - The UID -> Name lookup map
 * @param {string|null} customDetails - Optional override string for specific actions like comments
 */
const recordDetailedFrontendActivity = async (
    action, 
    requestId, 
    oldData, 
    newData, 
    user, 
    userMap, 
    customDetails = null
) => {
    let finalDetails = customDetails;

    //if no custom string is provided, calculate the difference between old and new data
    if (!finalDetails) {
        const changes = [];

        Object.keys(newData).forEach(key => {
            //fields to skip in the audit trail
            const ignoredFields = ['updated_at', 'id', 'field_comments', 'originCollection', 'key'];
            if (ignoredFields.includes(key)) return;

            let oldValue = oldData[key];
            let newValue = newData[key];

            //only log if the value actually changed
            if (JSON.stringify(oldValue) !== JSON.stringify(newValue)) {
                const label = `Change to ${key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}`;

                //resolve UIDs to names if it's a user-related field
                if (key === 'assignee' || key === 'requester') {
                    oldValue = userMap[oldValue] || oldValue || 'None';
                    newValue = userMap[newValue] || newValue || 'None';
                }

                //format dates if they are Firestore Timestamps
                const formatVal = (val) => (val?.toDate ? val.toDate().toLocaleDateString() : val);

                changes.push(`${label}: "${formatVal(oldValue) || 'None'}" → "${formatVal(newValue)}"`);
            }
        });

        if (changes.length === 0 && action !== 'request_created') return;
        finalDetails = changes.join('\n');
    }

    try {
        await addDoc(collection(db, "activity_log"), {
            action: action,
            actorUid: user.uid,
            targetUid: requestId,
            targetName: `Request #${requestId.slice(-6)}`,
            details: finalDetails,
            timestamp: serverTimestamp()
        });
    } catch (err) {
        console.error("Audit Log Error:", err);
    }
};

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
    const { formConfigs: FORM_CONFIGS, loading: configsLoading } = useFormConfigs();
    const { requestId } = useParams();
    const navigate = useNavigate();
    const { role, user } = useAuth();

    const [request, setRequest] = useState(null);
    const [loading, setLoading] = useState(true);
    const [userMap, setUserMap] = useState({});
    const config = FORM_CONFIGS ? FORM_CONFIGS[request?.request_type] : null;
    const [activeAction, setActiveAction] = useState(null);
    const [actionMessage, setActionMessage] = useState('');
    const [activeCommentField, setActiveCommentField] = useState(null);
    const [replyText, setReplyText] = useState('');
    const [isHistoryVisible, setIsHistoryVisible] = useState(false);
    const [frontDeskUsers, setFrontDeskUsers] = useState([]);

    // uid → "First Last" lookup built once on mount — same pattern as Requests.jsx
    useEffect(() => {
        const fetchUsers = async () => {
            try {
                const snapshot = await getDocs(collection(db, "users"));
                const map = {};
                const frontDeskList = [];
                snapshot.docs.forEach((doc) => {
                    const data = doc.data();
                    const fullName = [data.firstName, data.lastName].filter(Boolean).join(" ");
                    
                    if (fullName) {
                        map[doc.id] = fullName;
                    }

                    //create the filtered list for the assignee dropdown
                    if (data.role === 'front_desk') {
                        frontDeskList.push({
                            value: doc.id,
                            label: fullName
                        });
                    }
                });

                setUserMap(map);
                setFrontDeskUsers(frontDeskList);
            } catch (err) {
                console.error("Failed to fetch users for name lookup:", err);
            }
        };
        fetchUsers();
    }, []);

    //for editing
    const [isEditing, setIsEditing] = useState(false);
    const [editedRequest, setEditedRequest] = useState(null);

    //get the request's document from Firestore when page loads
    useEffect(() => {
        const fetchRequest = async () => {
            try {
                const docRef = doc(db, "requests", requestId); 
                const docSnap = await getDoc(docRef);
                
                if (docSnap.exists()) {
                    const rawData = docSnap.data();
                    const rawComments = rawData.field_comments || {};
                    const migratedComments = {};

                    Object.keys(rawComments).forEach(key => {
                        const val = rawComments[key];
                        if (typeof val === 'string') {
                            migratedComments[key] = [{
                                text: val,
                                userName: "System Update", 
                                role: "admin",
                                timestamp: rawData.updated_at?.toDate ? rawData.updated_at.toDate().toISOString() : new Date().toISOString()
                            }];
                        } else {
                            migratedComments[key] = val;
                        }
                    });

                    const data = { 
                        id: docSnap.id, 
                        ...rawData, 
                        field_comments: migratedComments 
                    };

                    setRequest(data);
                    setEditedRequest(data);
                } else {
                    message.error("Request not found");
                }
            } catch (error) {
                console.error("Error fetching request:", error);
            } finally {
                setLoading(false);
            }
        };
        fetchRequest();
    }, [requestId]);

    //save field edits through the backend so activity is logged server-side
    const handleSave = async () => {
        try {
            setLoading(true);
            const token = await auth.currentUser.getIdToken();
            //strip internal fields the backend should not overwrite
            const { id: _id, field_comments: _fc, originCollection: _oc, key: _k, ...dataToSave } = editedRequest;

            const response = await fetch(`/api/requests/${requestId}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                },
                body: JSON.stringify(dataToSave),
            });

            if (!response.ok) {
                throw new Error('Failed to update request');
            }

            setRequest({ ...editedRequest, updated_at: new Date() });
            setEditedRequest({ ...editedRequest, updated_at: new Date() });
            setIsEditing(false);
            setActiveCommentField(null); //close any open bubbles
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
            const displayAction = action.charAt(0).toUpperCase() + action.slice(1);
            await recordDetailedFrontendActivity(
                `request_${action}`, 
                requestId, 
                {}, 
                {}, 
                user, 
                userMap, 
                `Status changed to ${displayAction}${message ? `: ${message}` : ''}`
            );
            navigate('/requests'); 
        } catch (error) {
            console.error('Action failed:', error);
        }
    }

    // requester and request_id are immutable — never allow editing who submitted
    const readOnlyInEditMode = new Set(['request_id', 'requester', 'supporting_documents']);

    // fields hidden from the table (status_message shown in Alert above, status shown in header tag)
    const hiddenFields = new Set(['id', 'originCollection', 'key', 'request_type', 'status', 'status_message', 'supporting_documents_preloaded']);

    const updateFieldComment = (field, value) => {
        setEditedRequest({
            ...editedRequest,
            field_comments: {
                ...editedRequest.field_comments,
                [field]: value
            }
        });
    };

    // returns fields in a consistent order: common header fields first, then type-specific (from formConfig), then any extras
    const getOrderedEntries = () => {
        if (!editedRequest) return [];
        
        //filter out the internal fields and the comments object itself
        const internalKeys = new Set([...hiddenFields, 'field_comments']);
        const allKeys = Object.keys(editedRequest).filter(k => !internalKeys.has(k));
        
        const typeSpecificKeys = (config?.fields || []).map(f => f.name);
        
        //define common order
        const commonOrder = [
            'request_id',
            'requester',
            'assignee',
            'submitted_at',
            'dueDate',
            'updated_at',
        ];

        const knownKeys = new Set([...commonOrder, ...typeSpecificKeys]);
        const extraKeys = allKeys.filter(k => !knownKeys.has(k));

        const ordered = [
            ...commonOrder.filter(k => allKeys.includes(k)),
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
    if (loading || configsLoading) return <div style={{ display: "flex", justifyContent: "center", padding: 80 }}><Spin size="large" /></div>;
    
    //show empty state if the ID in the URL doesn't exist in Firestore
    if (!request) return <Empty description="Request not found" />;

    //allows the user to commit a comment without having to click the global Save button at the top of the page
    const saveIndividualComment = async (fieldKey, updatedThread) => {
        try {
            setLoading(true);
            const docRef = doc(db, "requests", requestId);
            const newCommentsDict = { ...(request.field_comments || {}), [fieldKey]: updatedThread };

            const fieldLabel = formatLabel(fieldKey);
            const commentText = updatedThread[updatedThread.length - 1]?.text;
            
            let newStatus = request.status;
            const currentUserRole = role; 
            const currentUserId = user.uid;

            //determine status based on who is sending the message
            if (currentUserRole === 'admin' || currentUserRole === 'superuser') {
                newStatus = 'pending_info';
            } else if (currentUserId === request.requester) {
                //if the person who created the request sends a comment, it signals they've provided an update
                newStatus = 'updated_by_requester';
            }

            const updatePayload = {
                field_comments: newCommentsDict,
                status: newStatus,
                updated_at: new Date() 
            };

            await updateDoc(docRef, updatePayload);

            //specific log for the comment
            await recordDetailedFrontendActivity(
                "request_comment_added", 
                requestId, 
                {}, //empty oldData
                {}, //empty newData so the loop doesn't run
                user,
                userMap,
                `Comment on ${fieldLabel}: "${commentText}"` //custom string
            );

            setRequest(prev => ({ ...prev, ...updatePayload }));
            setEditedRequest(prev => ({ ...prev, ...updatePayload }));
            
            message.success("Reply saved! (Other field changes are still pending)");
        } catch (error) {
            console.error("Comment Save error:", error);
            message.error("Failed to save reply.");
        } finally {
            setLoading(false);
        }
    };

    const hasAnyComments = request?.field_comments && Object.keys(request.field_comments).length > 0;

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
                        {/* view history button */}
                        <Button 
                        icon={<HistoryOutlined />} 
                        onClick={() => setIsHistoryVisible(true)}
                        >
                            View History
                        </Button>

                        <Modal
                        title="Request Audit History"
                        open={isHistoryVisible}
                        onCancel={() => setIsHistoryVisible(false)}
                        footer={null}
                        width={1300}
                        centered
                        //this prop ensures the modal body scrolls instead of the whole page
                        styles={{
                            body: {
                                maxHeight: '70vh', 
                                overflowY: 'auto',
                                paddingRight: '12px',
                                // Custom Scrollbar Styling
                                scrollbarWidth: 'thin',
                                scrollbarColor: isDark ? '#444 #1d1d1d' : '#ccc #f5f5f5'
                            }
                        }}
                        >
                        <RequestAuditLog requestId={requestId} userMap={userMap} />
                        </Modal>

                        {/* edit/save buttons should only be visible if 
                            1. you are admin
                            2. you are front desk & are labeled as assignee
                            3. allow faculty if they own the request and its pending info */}
                        {(role === 'superuser' || role === 'admin' || (role === 'front_desk' && request.assignee === user.uid) || ((request.status === 'pending_info' || request.status === 'updated_by_requester') && request.requester === user.uid)) && (
                            isEditing ? (
                                <>
                                    <Button onClick={() => { setIsEditing(false); setEditedRequest(request); }}>
                                        Cancel
                                    </Button>
                                    <Button type="primary" icon={<SaveOutlined />} onClick={handleSave}>
                                        Save All Changes
                                    </Button>
                                </>
                            ) : (
                                <Button icon={<EditOutlined />} onClick={() => setIsEditing(true)}>
                                    {role !== 'admin' && role !== 'superuser' && request.requester === user.uid 
                                        ? "Fix & Reply" 
                                        : "Edit & Comment"}
                                </Button>
                            )
                        )}
                        <Text type="secondary" style={{ fontSize: '12px' }}>ID: {request.id}</Text>
                    </Space>
                }
            >
            {/* banner alert if there is comments */}
            {hasAnyComments && (
                <Alert
                    message="Action Required"
                    description="This request has comments or flags on specific fields. Please review the highlighted rows below."
                    type="warning"
                    showIcon
                    closable
                    style={{ marginBottom: '24px' }}
                />
            )}
               
                {/* displaying request fields */}
                <Descriptions bordered column={1} size="large" labelStyle={{width: '350px', fontSize: '16px', fontWeight: '600', padding: '16px 24px'}} 
                contentStyle={{fontSize: '15px', padding: '16px 24px'}}>
                    {getOrderedEntries().map(([key, value]) => {
                        const isTimestamp = value?.toDate && typeof value.toDate === 'function';
                        const thread = editedRequest.field_comments?.[key] || [];
                        const hasComment = Array.isArray(thread) ? thread.length > 0 : !!thread; 
                        const isFieldActive = activeCommentField === key;
                        //highlight logic
                        const highlightStyle = hasComment ? {
                            backgroundColor: isDark ? 'rgba(255, 169, 64, 0.15)' : 'rgba(255, 251, 230, 1)',
                            borderLeft: '4px solid #faad14'
                        } : {};
                        //logic for who can edit what
                        const isStrictlyReadOnly = readOnlyInEditMode.has(key) || isTimestamp;
                        const canUserEditField = isEditing && !isStrictlyReadOnly && (
                            (role === 'superuser' || role === 'admin') || //admins can edit everything
                            (!readOnlyInEditMode.has(key) && (
                                //if user is the requester they can only edit if the field has a comment/flag
                                (request.requester === user.uid && hasComment)
                            ))
                        );

                        return (
                            <Descriptions.Item key={key} label={formatLabel(key)} contentStyle={highlightStyle}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                    {/* field content */}
                                    <div style={{ flex: 1 }}>
                                        {canUserEditField ? (
                                            key === 'assignee' ? (
                                                <Select
                                                    showSearch
                                                    value={value}
                                                    style={{ width: '100%' }}
                                                    placeholder="Select or search front desk staff"
                                                    onChange={(uid) => setEditedRequest({ ...editedRequest, assignee: uid })}
                                                    //use front desk users but also add in current assignee if they are missing
                                                    options={
                                                        frontDeskUsers.some(u => u.value === value) 
                                                        ? frontDeskUsers 
                                                        : [...frontDeskUsers, { value: value, label: userMap[value] || value }]
                                                    }
                                                    //filtering logic so typing a name actually works
                                                    filterOption={(input, option) =>
                                                        (option?.label ?? '').toLowerCase().includes(input.toLowerCase())
                                                    }
                                                />
                                            ) : (
                                                <Input
                                                    value={value}
                                                    onChange={(e) => setEditedRequest({ ...editedRequest, [key]: e.target.value })}
                                                />
                                            )
                                        ) : (
                                            isTimestamp ? value.toDate().toLocaleDateString() :
                                            (key === 'requester' || key === 'assignee') ? (userMap[value] || '—') :
                                            key === 'supporting_documents' ? (
                                                value?.length > 0 ? (
                                                    <Space direction="vertical" size={2}>
                                                        {value.map((doc, i) => (
                                                            <a key={i} href={doc.url} target="_blank" rel="noreferrer">
                                                                <PaperClipOutlined style={{ marginRight: 6 }} /> {doc.name}
                                                            </a>
                                                        ))}
                                                    </Space>
                                                ) : '—'
                                            ) : String(value ?? '—')
                                        )}
                                    </div>

                                    {/* chat bubble wrapped in popover */}
                                    {(isEditing || hasComment) && (
                                        <Popover
                                            open={isFieldActive} 
                                            onOpenChange={(visible) => setActiveCommentField(visible ? key : null)}
                                            trigger="click"
                                            placement="left" //placement left or right depending on screen space
                                            content={
                                                <div style={{ width: '300px', padding: '4px' }}>
                                                    {/* header in thread */}
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                                                        <Text strong style={{ fontSize: '12px', color: 'gray' }}>CONVERSATION</Text>
                                                        <Button type="text" size="small" onClick={() => setActiveCommentField(null)} icon={<CloseCircleOutlined />} />
                                                    </div>

                                                    {/* message history */}
                                                    <div style={{ maxHeight: '250px', overflowY: 'auto', marginBottom: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                                        {Array.isArray(thread) && thread.length > 0 ? (
                                                            thread.map((msg, i) => (
                                                                <div key={i} style={{ 
                                                                    padding: '8px', 
                                                                    borderRadius: '8px',
                                                                    borderLeft: msg.role === 'admin' || msg.role === 'superuser' ? '3px solid #1890ff' : '3px solid #52c41a'
                                                                }}>
                                                                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                                                                        <Text strong style={{ fontSize: '11px' }}>{msg.userName || 'Unknown'}</Text>
                                                                        <Text type="secondary" style={{ fontSize: '10px' }}>
                                                                            {msg.timestamp ? new Date(msg.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : ''}
                                                                        </Text>
                                                                    </div>
                                                                    <Text style={{ fontSize: '13px' }}>{msg.text}</Text>
                                                                </div>
                                                            ))
                                                        ) : (
                                                            <Text type="secondary" italic style={{ fontSize: '12px', textAlign: 'center', display: 'block' }}>
                                                                No messages yet.
                                                            </Text>
                                                        )}
                                                    </div>

                                                    {/* reply box */}
                                                    {isEditing && (
                                                        <Space direction="vertical" style={{ width: '100%' }}>
                                                            <TextArea 
                                                                rows={2} 
                                                                placeholder="Type a reply..." 
                                                                value={replyText}
                                                                onChange={e => setReplyText(e.target.value)}
                                                            />
                                                            <Button 
                                                                type="primary" 
                                                                size="small" 
                                                                block
                                                                onClick={async () => {
                                                                    if (!replyText.trim()) return;
                                                                    
                                                                    const newMessage = {
                                                                        uid: user.uid,
                                                                        userName: userMap[user.uid] || "User",
                                                                        role: role,
                                                                        text: replyText.trim(),
                                                                        timestamp: new Date().toISOString()
                                                                    };

                                                                    const updatedThread = Array.isArray(thread) ? [...thread, newMessage] : [newMessage];
                                                                    
                                                                    //update local UI state
                                                                    updateFieldComment(key, updatedThread);
                                                                    setReplyText('');

                                                                    //pass the new thread directly to the save function
                                                                    await saveIndividualComment(key, updatedThread); 
                                                                }}
                                                            >
                                                                Reply & Save
                                                            </Button>
                                                        </Space>
                                                    )}
                                                </div>
                                            }
                                        >
                                            <Button 
                                                type={hasComment ? "primary" : "default"}
                                                shape="circle" 
                                                size="small"
                                                icon={<CommentOutlined />} 
                                            />
                                        </Popover>
                                    )}
                                </div>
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