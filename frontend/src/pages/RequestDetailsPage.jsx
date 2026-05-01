import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Button, Tag, Descriptions, Input, InputNumber, Radio, DatePicker, Select, Card, Typography, Spin, Space, Divider, Empty, message, Popover, Alert, Modal, Upload, Collapse } from 'antd';
import dayjs from 'dayjs';
import { LeftOutlined, CheckCircleOutlined, CloseCircleOutlined, EditOutlined, SaveOutlined, PaperClipOutlined,
     CommentOutlined, HistoryOutlined, UploadOutlined, WarningOutlined} from '@ant-design/icons';
import { db, auth } from "../config/firebaseConfig.js";
import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";
import { useFormConfigs } from '../hooks/useFormConfigs';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useThemeMode, STATUS_COLORS, AI_ASSISTED_COLORS, WARNING_COLOR} from '../contexts/ThemeContext';
import { formatStatus } from '../utils/statusHelpers';
import RequestAuditLog from '../components/RequestAuditLog.jsx';
import {uploadSupportingDocs} from '../utils/UploadDoc';
import DotRobotIcon from '../components/DotRobotIcon.jsx';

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

const TERMINAL_STATUSES = new Set([
    'approved', 'rejected', 'completed', 'submitted_for_processing'
]);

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
    const [summaryLoading, setSummaryLoading] = useState(false);
    const [historySummary, setHistorySummary] = useState(''); 
    const [frontDeskUsers, setFrontDeskUsers] = useState([]);
    const [allAccounts, setAllAccounts] = useState([]);
    const [requestTransactions, setRequestTransactions] = useState([]);
    const [newDocs, setNewDocs] = useState([]);
    const [warningsModalOpen, setWarningsModalOpen] = useState(false);

    //checks if any edits or new documents exist
    const hasUnsavedChanges = () => {
        const hasFieldEdits = JSON.stringify(request) !== JSON.stringify(editedRequest);
        const hasNewDocuments = newDocs.length > 0;
        return hasFieldEdits || hasNewDocuments;
    };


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

    // fetch all accounts for funding source dropdowns and display name resolution
    useEffect(() => {
        const fetchAccounts = async () => {
            try {
                const snapshot = await getDocs(collection(db, "accounts"));
                setAllAccounts(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
            } catch (err) {
                console.error("Failed to fetch accounts:", err);
            }
        };
        fetchAccounts();
    }, []);

    // maps for resolving account/sub-account IDs to display names
    const accountMap = Object.fromEntries(allAccounts.map(a => [a.id, a]));
    const ACCOUNT_FIELDS = new Set(['funding_source', 'from_account', 'to_account']);
    const SUB_ACCOUNT_FIELDS = { funding_sub_account: 'funding_source', from_sub_account: 'from_account', to_sub_account: 'to_account' };

    const resolveAccountName = (accountId) => accountMap[accountId]?.accountName || accountId;
    const resolveSubAccountName = (accountId, subAccountId) => {
        const account = accountMap[accountId];
        if (!account?.subAccounts) return subAccountId;
        const sa = account.subAccounts.find(s => s.id === subAccountId);
        return sa?.name || subAccountId;
    };

    // fetch transactions for this request (to show debit confirmation on approved requests)
    useEffect(() => {
        if (!request || request.status !== 'approved') return;
        const fetchTx = async () => {
            try {
                const q = query(collection(db, "transactions"), where("request_id", "==", requestId));
                const snap = await getDocs(q);
                setRequestTransactions(snap.docs.map(d => ({ id: d.id, ...d.data() })));
            } catch (err) {
                console.error("Failed to fetch transactions:", err);
            }
        };
        fetchTx();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only re-fetch when status changes to approved
    }, [request?.status, requestId]);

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
                    message.error("We couldn't find that specific request. It might have been deleted or the link might be broken.");
                }
            } catch (error) {
                console.error("Error fetching request:", error);
                message.error("We're having trouble loading the request details. Please check your connection and try again.");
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

            //upload any newly added supporting documents to firebase storage
            let updatedDocs = editedRequest.supporting_documents || [];
            if (newDocs.length > 0) {
                const uploaded= await uploadSupportingDocs(newDocs, request.request_type, auth.currentUser.uid);
                updatedDocs = [...updatedDocs, ...uploaded];
            }

            //strip internal fields the backend should not overwrite
            const { id: _id, field_comments: _fc, originCollection: _oc, key: _k, ...dataToSave } = {
                ...editedRequest,
                supporting_documents: updatedDocs,
            };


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

            const merged = { ...editedRequest, supporting_documents: updatedDocs, updated_at: new Date() };
            setRequest(merged);
            setEditedRequest(merged);
            setNewDocs([]);
            setIsEditing(false);
            setActiveCommentField(null); //close any open bubbles
        } catch (error) {
            console.error("Error updating document:", error);
            message.error("We couldn't save your changes right now. The server might be busy—please try clicking save again in a moment.");
        } finally {
            setLoading(false);
        }
    };

    //handle approval or rejection logic through backend (backend already logs via log_activity)
    const handleAction = async (action, actionMsg = '') => {
        try {
            const token = await auth.currentUser.getIdToken();
            const response = await fetch(`/api/requests/${requestId}/${action}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                },
                body: JSON.stringify({ message: actionMsg }),
            });
            if (!response.ok) {
                const errBody = await response.json().catch(() => ({}));
                message.error(errBody.detail || `Failed to ${action.replace('_', ' ')} request.`);
                return;
            }
            navigate('/requests');
        } catch (error) {
            console.error('Action failed:', error);
            message.error("We couldn't update the request status. Please refresh the page and try again.");
        }
    }

    // requester and request_id are immutable — never allow editing who submitted
    const readOnlyInEditMode = new Set(['request_id', 'requester', 'supporting_documents']);

    // fields hidden from the table (status_message shown in Alert above, status shown in header tag)
    const hiddenFields = new Set(['id', 'originCollection', 'key', 'request_type', 'status', 'status_message', 'supporting_documents_preloaded', 'validation_warnings', 'validation_warnings_acknowledged']);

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
    // type-specific keys are always included (even if missing from the doc) so legacy requests created before a schema change can still be edited.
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
            ...typeSpecificKeys,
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

    //save a comment through the backend so activity is logged server-side
    const saveIndividualComment = async (fieldKey, updatedThread) => {
        try {
            setLoading(true);
            const token = await auth.currentUser.getIdToken();
            const latestMessage = updatedThread[updatedThread.length - 1];

            const response = await fetch(`/api/requests/${requestId}/comments`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                },
                body: JSON.stringify({
                    field_key: fieldKey,
                    text: latestMessage.text,
                    user_name: latestMessage.userName,
                    user_role: latestMessage.role,
                }),
            });

            if (!response.ok) {
                throw new Error('Failed to save comment');
            }

            const result = await response.json();

            //update local state with the new status from the backend
            const updatePayload = {
                field_comments: { ...(request.field_comments || {}), [fieldKey]: updatedThread },
                status: result.status,
                updated_at: new Date(),
            };

            setRequest(prev => ({ ...prev, ...updatePayload }));
            setEditedRequest(prev => ({ ...prev, ...updatePayload }));

            message.success("Reply saved! (Other field changes are still pending)");
        } catch (error) {
            console.error("Comment Save error:", error);
            message.error("Your reply didn't go through. Please copy your text and try sending it again.");
        } finally {
            setLoading(false);
        }
    };

    const generateHistorySummary = async () => {
        setSummaryLoading(true);
        setHistorySummary('');
        try {
            const token = await auth.currentUser.getIdToken();
            const response = await fetch(`/api/requests/${requestId}/history-summary`, {
                headers: { 'Authorization': `Bearer ${token}` },
            });
            if (!response.ok) throw new Error(`Server returned ${response.status}`);
            const data = await response.json();
            setHistorySummary(data.summary || 'No summary generated.');
        } catch (err) {
            console.error('Summary generation failed:', err);
            message.error("The AI assistant is having trouble summarizing the history right now. You can still view the full audit log below.");
        } finally {
            setSummaryLoading(false);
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
                    <Space wrap align="center">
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
                       {request.ai_assisted && (
                            isDark
                                ? <Tag style={{ color: AI_ASSISTED_COLORS.dark, borderColor: AI_ASSISTED_COLORS.dark, background: 'transparent' }}>
                                    AI-ASSISTED
                                </Tag>
                                : <Tag color={AI_ASSISTED_COLORS.light}>
                                    AI-ASSISTED
                                </Tag>
                        )}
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
                        onCancel={() => {
                            setIsHistoryVisible(false); 
                            setHistorySummary(''); //reset summary to keep fresh
                        }}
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
                            {/* show a button to generate a summary */}
                            <div style={{ marginBottom: 16 }}>
                                <Button
                                    icon={<DotRobotIcon isDark={isDark} />}
                                    onClick={generateHistorySummary}
                                    loading={summaryLoading}
                                >
                                    {summaryLoading ? 'Generating Summary…' : 'Create Summary'}
                                </Button>
                            </div>
                            

                            {/* show the summary if exists in collapsible panel*/}
                            {historySummary && (
                                <Collapse
                                    defaultActiveKey={['summary']}
                                    style={{ marginBottom: 16 }}
                                    items={[{
                                        key: 'summary',
                                        label: <Text strong>AI-Generated Summary</Text>,
                                        children: (
                                            <Text style={{ lineHeight: '1.7', whiteSpace: 'pre-wrap' }}>
                                                {historySummary}
                                            </Text>
                                        ),
                                    }]}
                                />
                            )}

                        <RequestAuditLog requestId={requestId} userMap={userMap}/>
                        </Modal>

                        {/* edit/save buttons should only be visible if 
                            1. you are admin
                            2. you are front desk & are labeled as assignee
                            3. allow faculty if they own the request and its pending info */}
                        {(role === 'superuser' || role === 'admin' || (role === 'front_desk' && request.assignee === user.uid) || (request.requester === user.uid && !TERMINAL_STATUSES.has(request.status))) && (
                            isEditing ? (
                                <>
                                    <Button onClick={() => {
                                        if (hasUnsavedChanges()) {
                                            Modal.confirm({
                                                title: 'Are you sure you want to cancel?',
                                                content: 'You have unsaved edits or uploaded documents that will be lost.',
                                                okText: 'Yes, Cancel',
                                                okType: 'danger',
                                                cancelText: 'No, Keep Editing',
                                                onOk() {
                                                    setIsEditing(false);
                                                    setEditedRequest(request);
                                                    setNewDocs([]); //clear any Stage/Unsaved docs
                                                },
                                            });
                                        } else {
                                            setIsEditing(false);
                                            setEditedRequest(request);
                                            setNewDocs([]);
                                        }
                                    }}>
                                        Cancel
                                    </Button>
                                    {/* save button */}
                                    <Button type="primary" icon={<SaveOutlined />} onClick={handleSave}>
                                        Save All Changes
                                    </Button>
                                </>
                            ) : (
                                <Button icon={<EditOutlined />} onClick={() => setIsEditing(true)}>
                                    {role !== 'admin' && role !== 'superuser' && role !== 'front_desk' && request.requester === user.uid
                                        ? (request.status === 'pending_info' ? "Fix & Reply" : "Edit Request")
                                        : "Edit & Comment"}
                                </Button>
                            )
                        )}
                        <Text type="secondary" style={{ fontSize: '12px' }}>ID: {request.id}</Text>
                    </Space>
                }
            >
            {/* debit confirmation for approved requests */}
            {requestTransactions.length > 0 && (
                <Alert
                    type="success"
                    showIcon
                    closable
                    style={{ marginBottom: '24px' }}
                    message={requestTransactions.map((tx, i) => (
                        <span key={tx.id}>
                            {i > 0 && " · "}
                            ${Number(tx.amount).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                            {tx.type === "debit" ? " debited from " : " credited to "}
                            {tx.account_name} → {tx.sub_account_name}
                        </span>
                    ))}
                />
            )}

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
            
            {/* Validation warnings banner — shown when submitter acknowledged warnings */}
            {request?.validation_warnings?.length > 0 && (
                <>
                    <Alert
                        style={{ marginBottom: '24px' }}
                        type="warning"
                        showIcon
                        closable
                        message="Potential Issues Flagged"
                        description={`Submitter acknowledged ${request.validation_warnings.length} potential issue${request.validation_warnings.length > 1 ? 's' : ''} before submitting.`}
                        action={
                            <Button size="small" onClick={() => setWarningsModalOpen(true)} style={{ alignSelf: 'center' }}>
                                View Details
                            </Button>
                        }
                    />

                    <Modal
                        title={
                            <span>
                                <WarningOutlined style={{ color: WARNING_COLOR, marginRight: 8 }} />
                                Acknowledged Issues
                            </span>
                        }
                        open={warningsModalOpen}
                        onCancel={() => setWarningsModalOpen(false)}
                        footer={<Button onClick={() => setWarningsModalOpen(false)}>Close</Button>}
                        width={520}
                    >
                        <ul style={{ paddingLeft: 16, marginTop: 8 }}>
                            {request.validation_warnings.map((w, i) => (
                                <li key={i} style={{ marginBottom: 6 }}>
                                    <Text strong style={{ textTransform: 'capitalize' }}>
                                        {w.field?.replace(/_/g, ' ')}:
                                    </Text>{' '}
                                    <Text>{w.issue}</Text>
                                </li>
                            ))}
                        </ul>
                    </Modal>
                </>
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
                        //who can edit what — admins get everything, front desk gets assigned requests,
                        //faculty can edit their own fields (except assignee, that's admin-only)
                        const isStrictlyReadOnly = readOnlyInEditMode.has(key) || isTimestamp;
                        const isFacultyEdit = request.requester === user.uid && role !== 'superuser' && role !== 'admin' && role !== 'front_desk';
                        const canUserEditField = isEditing && !isStrictlyReadOnly && (
                            (role === 'superuser' || role === 'admin') ||
                            (role === 'front_desk' && request.assignee === user.uid && !readOnlyInEditMode.has(key)) ||
                            (isFacultyEdit && !readOnlyInEditMode.has(key) && key !== 'assignee')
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
                                            ) : ACCOUNT_FIELDS.has(key) ? (
                                                <Select
                                                    showSearch
                                                    value={value}
                                                    style={{ width: '100%' }}
                                                    placeholder="Select a funding account"
                                                    optionFilterProp="label"
                                                    onChange={(id) => {
                                                        const updates = { ...editedRequest, [key]: id };
                                                        // clear linked sub-account when account changes
                                                        const subKey = Object.entries(SUB_ACCOUNT_FIELDS).find(([, parent]) => parent === key)?.[0];
                                                        if (subKey) updates[subKey] = undefined;
                                                        setEditedRequest(updates);
                                                    }}
                                                    options={[
                                                        ...allAccounts.map(a => ({
                                                            value: a.id,
                                                            label: `${a.accountName} — Balance: $${(a.currentBalance ?? 0).toLocaleString()}`,
                                                        })),
                                                        { value: 'N/A', label: 'N/A — No funding account available' },
                                                    ]}
                                                />
                                            ) : key in SUB_ACCOUNT_FIELDS ? (() => {
                                                const parentKey = SUB_ACCOUNT_FIELDS[key];
                                                const parentId = editedRequest?.[parentKey];
                                                const parentAccount = accountMap[parentId];
                                                const subOptions = (parentAccount?.subAccounts || []).map(sa => ({
                                                    value: sa.id,
                                                    label: `${sa.name} — Balance: $${((sa.amount || 0) - (sa.amountSpent || 0)).toLocaleString()}`,
                                                }));
                                                return (
                                                    <Select
                                                        value={value}
                                                        style={{ width: '100%' }}
                                                        placeholder={parentId && parentId !== 'N/A' ? "Select a sub-account" : "Select a funding account first"}
                                                        disabled={!parentId || parentId === 'N/A' || !parentAccount?.subAccounts?.length}
                                                        optionFilterProp="label"
                                                        onChange={(id) => setEditedRequest({ ...editedRequest, [key]: id })}
                                                        options={subOptions}
                                                    />
                                                );
                                            })() : (() => {
                                                // pick an editor that matches the form-config field type
                                                const f = (config?.fields || []).find(f => f.name === key);
                                                const setVal = (v) => setEditedRequest({ ...editedRequest, [key]: v });
                                                if (f?.type === 'number')
                                                    return <InputNumber value={value ?? null} min={0} style={{width:'100%'}}
                                                                        placeholder={f.placeholder} onChange={setVal} />;
                                                if (f?.type === 'textarea')
                                                    return <TextArea value={value ?? ''} rows={f.rows || 4}
                                                                     placeholder={f.placeholder} onChange={(e) => setVal(e.target.value)} />;
                                                if (f?.type === 'radio')
                                                    return <Radio.Group value={value} optionType="button" options={f.options}
                                                                        onChange={(e) => setVal(e.target.value)} />;
                                                if (f?.type === 'date')
                                                    return <DatePicker value={value ? dayjs(value) : null} style={{width:'100%'}}
                                                                       onChange={(d) => setVal(d ? d.toISOString() : null)} />;
                                                return <Input value={value ?? ''} placeholder={f?.placeholder}
                                                              onChange={(e) => setVal(e.target.value)} />;
                                            })()
                                        ) : (
                                            isTimestamp ? value.toDate().toLocaleDateString() :
                                            (key === 'requester' || key === 'assignee') ? (userMap[value] || '—') :
                                            ACCOUNT_FIELDS.has(key) ? (value === 'N/A' ? 'N/A' : resolveAccountName(value)) :
                                            key in SUB_ACCOUNT_FIELDS ? resolveSubAccountName(editedRequest?.[SUB_ACCOUNT_FIELDS[key]], value) :
                                            key === 'supporting_documents' ? (
                                                isEditing ? (
                                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                                        {value?.length > 0 && (
                                                            <Space direction="vertical" size={2}>
                                                                {value.map((doc, i) => (
                                                                    <a key={i} href={doc.url} target="_blank" rel="noreferrer">
                                                                        <PaperClipOutlined style={{ marginRight: 6 }} />{doc.name}
                                                                    </a>
                                                                ))}
                                                            </Space>
                                                        )}
                                                        {newDocs.length > 0 && (
                                                            <Space direction="vertical" size={2}>
                                                                {newDocs.map((file, i) => (
                                                                    <Space key={i}>
                                                                        <PaperClipOutlined />
                                                                        <Text style={{ fontSize: 13 }}>{file.name}</Text>
                                                                        <Button type="text" size="small" danger
                                                                            onClick={() => setNewDocs(prev => prev.filter((_, j) => j !== i))}>
                                                                            Remove
                                                                        </Button>
                                                                    </Space>
                                                                ))}
                                                            </Space>
                                                        )}
                                                        <Upload multiple beforeUpload={(file) => { setNewDocs(prev => [...prev, file]); return false; }} showUploadList={false}>
                                                            <Button icon={<UploadOutlined />} size="small">Add Documents</Button>
                                                        </Upload>
                                                    </div>
                                                ) : (
                                                    value?.length > 0 ? (
                                                        <Space direction="vertical" size={2}>
                                                            {value.map((doc, i) => (
                                                                <a key={i} href={doc.url} target="_blank" rel="noreferrer">
                                                                    <PaperClipOutlined style={{ marginRight: 6 }} /> {doc.name}
                                                                </a>
                                                            ))}
                                                        </Space>
                                                    ) : '—'
                                                )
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
                            {/* admin only buttons — hidden once request reaches a terminal status */}
                            { (role === 'superuser' || role === 'admin') && !TERMINAL_STATUSES.has(request.status) && (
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
