import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Button, Tag, Descriptions, Input, Card, Typography, Spin, Space, Divider, Empty } from 'antd';
import { LeftOutlined, CheckCircleOutlined, CloseCircleOutlined, InfoCircleOutlined } from '@ant-design/icons';
import { db, auth } from "../config/firebaseConfig.js"; 
import { doc, getDoc } from "firebase/firestore";
import { FORM_CONFIGS } from '../config/formConfigs';


const { Title, Text } = Typography;
const { TextArea } = Input;

const RequestDetailsPage = () => {
    const { requestId } = useParams();
    const navigate = useNavigate();

    const [request, setRequest] = useState(null);
    const [loading, setLoading] = useState(true);
    const [activeAction, setActiveAction] = useState(null);
    const [actionMessage, setActionMessage] = useState('');
    const config = FORM_CONFIGS[request?.request_type];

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
    if (loading) return <div className="flex justify-center p-20"><Spin size="large" description="Loading Request Details..." /></div>;
    
    //show empty state if the ID in the URL doesn't exist in Firestore
    if (!request) return <Empty description="Request not found" />;

    return (
        <div style={{ padding: '24px', maxWidth: '1000px', margin: '0 auto' }}>
            
            {/* Back Button - Using Ant Design icon and Tailwind for margin */}
            <Button 
                icon={<LeftOutlined />} 
                onClick={() => navigate(-1)} 
                className="mb-6"
            >
                Back to Requests
            </Button>

            {/* Main Request Container */}
            <Card 
                bordered={false}
                className="shadow-sm"
                title={
                    <Space>
                        <Title level={4} style={{ margin: 0 }}>
                            {config?.label || request?.request_type || "Request Detail"}
                        </Title>
                        {/* Dynamic status tag color */}
                        <Tag color="processing">{request.status?.toUpperCase()}</Tag>
                    </Space>
                }
                extra={<Text type="secondary">Doc ID: {request.id}</Text>}
            >
                {/* 4. Displaying Request Fields automatically */}
                <Descriptions bordered column={1} size="middle">
                    {Object.entries(request).map(([key, value]) => {
                        // Skip internal system fields or objects (except dates)
                        const hiddenFields = ['id', 'originCollection', 'key', 'request_type'];
                        if (hiddenFields.includes(key) || typeof value === 'object') return null;
                        
                        return (
                            <Descriptions.Item key={key} label={formatLabel(key)}>
                                {String(value)}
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

                {/* 5. Action Buttons Footer */}
                <div className="flex flex-col gap-4">
                    <Space size="middle">
                        <Button 
                            type="primary" 
                            icon={<CheckCircleOutlined />} 
                            onClick={() => handleAction('approved')}
                        >
                            Approve
                        </Button>
                        <Button 
                            danger 
                            icon={<CloseCircleOutlined />} 
                            onClick={() => setActiveAction('rejected')}
                        >
                            Reject
                        </Button>
                        <Button 
                            icon={<InfoCircleOutlined />} 
                            onClick={() => setActiveAction('pending_info')}
                        >
                            Request More Info
                        </Button>
                    </Space>

                    {/* Conditional Input Section: Shows up if Reject or More Info is clicked */}
                    {activeAction && (
                        <Card 
                            size="small" 
                            className="bg-gray-50 mt-4" 
                            title={activeAction === 'rejected' ? "Reason for Rejection" : "Message to Requester"}
                        >
                            <TextArea 
                                rows={4} 
                                value={actionMessage} 
                                onChange={e => setActionMessage(e.target.value)}
                                placeholder="Enter your comments here..."
                            />
                            <Button 
                                type="primary" 
                                className="mt-3"
                                danger={activeAction === 'rejected'}
                                onClick={() => handleAction(activeAction, actionMessage)}
                            >
                                Submit {activeAction === 'rejected' ? 'Rejection' : 'Request'}
                            </Button>
                        </Card>
                    )}
                </div>
            </Card>
        </div>
    );
};

export default RequestDetailsPage;