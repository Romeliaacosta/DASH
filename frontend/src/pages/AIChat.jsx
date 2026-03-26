import { useState, useRef} from 'react';
import { Bubble, Sender} from '@ant-design/x';
import { Tag, Typography, Avatar, theme } from 'antd';
import { FormOutlined, PaperClipOutlined, FileImageOutlined,
    FilePdfOutlined, FileTextOutlined, CloseOutlined, RobotOutlined,
} from '@ant-design/icons';

import { useAuth } from '../contexts/AuthContext';
import ChatFormPreview from '../components/ChatFormPreview';

const { Text} = Typography;
const {useToken} = theme;

const AIChat = () => {
    const { token } = useToken();
    const { user, userProfile } = useAuth();
    const [formData, setFormData] = useState(null);
    const [messages, setMessages] = useState([]);
    const [loading, setLoading] = useState(false);
    const [inputValue, setInputValue] = useState('');
    const listRef = useRef(null);
    //const [pendingFile, setPendingFile] = useState(null);
    //const pendingFileRef = useRef(null);

    //get user initials for bubble avatar
    const firstName = userProfile?.firstName || user?.displayName?.split(' ')[0] || '';
    const lastName  = userProfile?.lastName  || user?.displayName?.split(' ').slice(1).join(' ') || '';
    const initials  = firstName && lastName
        ? `${firstName[0]}${lastName[0]}`.toUpperCase()
        : (user?.email?.[0] || 'U').toUpperCase();

    const helloMessage = `Hi${firstName ? ` ${firstName}` : ''}! I'm your Request Assistant. ` +
    `Describe what you need — like a travel authorization, reimbursement, or purchase order — ` +
    `or attach a receipt, invoice, or itinerary and I'll start filling out the right form for you.`;

    const handleSubmit = async (val) => {
        if (!val.trim()) return;

        const userMsg = { key: Date.now(), role: 'user', content: val };
        const updatedMessages = [...messages, userMsg];
        setMessages(updatedMessages);
        setInputValue('');
        setLoading(true);

        try {
            const res = await fetch('http://localhost:8000/api/ai-chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    messages: updatedMessages.map(m => ({
                        role: m.role,
                        content: m.content,
                    })),
                }),
            });

            if (!res.ok) throw new Error('Backend returned an error');
            const data = await res.json();

            if (data.request_type) {
                setFormData({
                    request_type:     data.request_type,
                    extracted_fields: data.extracted_fields ?? {},
                    missing_fields:   data.missing_fields   ?? [],
                });
            }

            setMessages(prev => [...prev, {
                key: Date.now() + 1,
                role: 'assistant',
                content: data.reply_to_user ?? 'Sorry, I encountered an error. Please try again.',
            }]);
        } catch (err) {
            setMessages(prev => [...prev, {
                key: Date.now() + 1,
                role: 'assistant',
                content: 'Something went wrong. Please try again.',
            }]);
        } finally {
            setLoading(false);
        }
    };

    const bubbleItems = [
        { key: 'hello', role: 'assistant', content: helloMessage },
        ...messages,
    ];


    //configure role-based avatar placement and styling
    const roleConfig = {
        assistant: {
            placement: 'start',
            avatar: (
                <Avatar
                    size={32}
                    style={{ background: token.colorPrimary }}
                    icon={<RobotOutlined />}
                />
            ),
        },
        user: {
            placement: 'end',
            avatar: (
                <Avatar
                    size={32}
                    style={{ background: token.colorTextSecondary }}
                >
                    {initials}
                </Avatar>
            ),
        },
    };

    return (
        <div style={{
            display: 'flex',
            height: 'calc(100vh - 64px - 48px)',
            borderRadius: token.borderRadiusLG,
            overflow: 'hidden',
            border: `1px solid ${token.colorBorder}`,
            boxShadow: token.boxShadow,
            background: token.colorBgContainer,
        }}>

            {/* Chat panel */}
            <div style={{ flex: '0 1 65%', minWidth: 300, display: 'flex', flexDirection: 'column' }}>

                {/* Chat header */}
                <div style={{
                    padding: '14px 20px',
                    flexShrink: 0,
                    borderBottom: `1px solid ${token.colorBorderSecondary}`,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    background: token.colorBgElevated,
                }}>
                    <Avatar
                        size={36}
                        style={{ background: token.colorPrimary, flexShrink: 0 }}
                        icon={<RobotOutlined style={{ fontSize: 18 }} />}
                    />
                    <div>
                        <Text strong style={{ fontSize: 14, color: token.colorText, display: 'block' }}>
                            Request Assistant
                        </Text>
                    </div>
                </div>

                {/* Message list */}
                <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '12px 16px' }}>
                    <Bubble.List
                        ref={listRef}
                        items={bubbleItems}
                        role={roleConfig}
                    />
                </div>

                {/* Input */}
                <div style={{
                    padding: '12px 16px',
                    borderTop: `1px solid ${token.colorBorderSecondary}`,
                    background: token.colorBgElevated,
                    flexShrink: 0,
                }}>
                    <Sender
                        value={inputValue}
                        onChange={setInputValue}
                        loading={loading}
                        placeholder="Describe your request… (Shift+Enter for new line)"
                        onSubmit={handleSubmit}
                    />
                </div>
            </div>

            {/* Form preview panel */}
            <div style={{
                flex: '0 1 35%',
                minWidth: 260,
                display: 'flex',
                flexDirection: 'column',
                background: token.colorBgElevated,
                borderLeft: `1px solid ${token.colorBorderSecondary}`,
            }}>
                {/* Panel header */}
                <div style={{
                    padding: '14px 20px',
                    flexShrink: 0,
                    borderBottom: `1px solid ${token.colorBorderSecondary}`,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    background: token.colorBgElevated,
                }}>
                    <FormOutlined style={{ color: token.colorPrimary, fontSize: 15 }} />
                    <Text strong style={{ fontSize: 14, color: token.colorText }}>
                        Form Preview
                    </Text>
                    {formData && (
                        <Tag color="blue" style={{ marginLeft: 'auto', fontSize: 11 }}>
                            {formData.request_type?.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}
                        </Tag>
                    )}
                </div>

                <ChatFormPreview formData={formData} />
            </div>
        </div>
    );
};

export default AIChat;
