//this page is used for the logic after clicking a request to view all request details from firebase
import { useParams, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { db } from '../firebaseConfig';
import { doc, getDoc } from 'firebase/firestore';
import { Descriptions, Card, Button, Space, Spin, Typography } from 'antd';

const RequestDetails = () => {
    //getting collection id from url
    const { collection, id } = useParams();
    const navigate = useNavigate();
    const [request, setRequest] = useState(null);
    const [loading, setLoading] = useState(true);

    //fetching doc
    useEffect(() => {
        const fetchRequest = async () => {
            try {
                const docRef = doc(db, collection, id);
                const docSnap = await getDoc(docRef);

                if (docSnap.exists()) {
                    setRequest(docSnap.data());
                } else {
                    console.error("No such document!");
                }
            } catch (error) {
                console.error("Error fetching request:", error);
            } finally {
                setLoading(false);
            }
        };

        if (collection && id) {
            fetchRequest();
        }
    }, [collection, id]);

    const formatLabel = (key) => {
        const result = key.replace(/([A-Z])/g, " $1");
        return result.charAt(0).toUpperCase() + result.slice(1);
    };

    const hiddenFields = ['id', 'originCollection'];

    //logic for loading spinner while fetching
    if (loading) return <div style={{ textAlign: 'center', padding: '50px' }}><Spin size="large" /></div>;
    if (!request) return <Typography.Text>Request not found.</Typography.Text>;

    return (
        <div style={{ padding: 24 }}>
            <Button onClick={() => navigate(-1)} style={{ marginBottom: 16 }}>Back to List</Button>
            
            <Card title={formatLabel(request.formType || 'Request Details')}>
                <Descriptions bordered column={1}>
                    {Object.entries(request).map(([key, value]) => {
                        if (hiddenFields.includes(key) || typeof value === 'object') return null;

                        return (
                            <Descriptions.Item key={key} label={formatLabel(key)}>
                                {String(value)}
                            </Descriptions.Item>
                        );
                    })}

                    {/* logic for firebase timestamps */}
                    {Object.entries(request).map(([key, value]) => {
                        if (value && typeof value === 'object' && value.toDate) {
                            return (
                                <Descriptions.Item key={key} label={formatLabel(key)}>
                                    {value.toDate().toLocaleDateString()}
                                </Descriptions.Item>
                            );
                        }
                        return null;
                    })}
                </Descriptions>

                <div style={{ marginTop: 24, textAlign: 'center' }}>
                    <Space size="large">
                        <Button type="primary" size="large">Approve</Button>
                        <Button danger size="large">Deny</Button>
                        <Button size="large">Add Comment</Button>
                    </Space>
                </div>
            </Card>
        </div>
    );
};

export default RequestDetails;