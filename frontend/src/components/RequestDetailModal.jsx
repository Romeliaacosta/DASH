import { Modal, Button, Tag, Descriptions, Input } from 'antd';
import { FORM_CONFIGS } from '../config/formConfigs';
import { useState } from 'react';

const RequestDetailModal = ({ request, onClose, onAction }) => {
    const [activeAction, setActiveAction] = useState(null);
    const [actionMessage, setActionMessage] = useState('');
    const config = FORM_CONFIGS[request?.request_type];

    //change labels like requesterName to Requester Name when fetching from firebase
    const formatLabel = (key) => {
        const result = key.replace(/([A-Z])/g, " $1");
        return result.charAt(0).toUpperCase() + result.slice(1);
    }

    const hiddenFields = ['id', 'originCollection', 'key'];

    return (
        <Modal
            open={!!request}
            onCancel={onClose}
            title={config?.label ?? request?.formType}
            footer={
                <div>
                    <Button type="primary" onClick={() => onAction('approved', request.id)}>
                        Approve
                    </Button>
                    <Button danger onClick={() => setActiveAction('rejected')}>
                        Reject
                    </Button>
                    <Button onClick={() => setActiveAction('pending_info')}>
                        Request More Info
                    </Button>
                </div>
            }
            width={700}
        >
            {/* fields content here */}
            {request && (
                <Descriptions bordered column={1} size="small" style={{ marginBottom: 20 }}>
                    {Object.entries(request).map(([key, value]) => {
                        //skip system fields or nested objects
                        if (hiddenFields.includes(key) || typeof value === 'object') return null;

                        return (
                            <Descriptions.Item key={key} label={formatLabel(key)}>
                                {String(value)}
                            </Descriptions.Item>
                        );
                    })}

                    {/* Handle Firebase Dates specifically */}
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
            )}

            {/*reject or more info input */}
            {activeAction === 'rejected' && (
            <div style={{ marginTop: 16 }}>
                <p>Reason for rejection:</p>
                <Input.TextArea
                    rows={3}
                    style={{ width: '100%' }}
                    value={actionMessage}
                    onChange={e => setActionMessage(e.target.value)}
                    placeholder="Enter reason..."
                />
                <Button danger onClick={() => onAction('rejected', request.id, actionMessage)}>
                    Confirm Rejection
                </Button>
            </div>
        )}
        {activeAction === 'pending_info' && (
            <div style={{ marginTop: 16 }}>
                <p>What information do you need?</p>
                <Input.TextArea
                    rows={3}
                    style={{ width: '100%' }}
                    value={actionMessage}
                    onChange={e => setActionMessage(e.target.value)}
                    placeholder="Enter your question..."
                />
                <Button onClick={() => onAction('pending_info', request.id, actionMessage)}>
                    Confirm
                </Button>
            </div>
        )}
        </Modal>
    );
};

export default RequestDetailModal;