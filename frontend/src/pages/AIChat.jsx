import { useState, useRef, useCallback } from 'react';
import {ProChat} from '@ant-design/pro-chat';
import { StyleProvider } from 'antd-style';

import { Tag, Button, Typography, Tooltip, Avatar, theme } from 'antd';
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
    //const [pendingFile, setPendingFile] = useState(null);
    //const pendingFileRef = useRef(null);

    //get user initials for bubble avatar
    const firstName = userProfile?.firstName || user?.displayName?.split(' ')[0] || '';
    const lastName  = userProfile?.lastName  || user?.displayName?.split(' ').slice(1).join(' ') || '';
    const initials  = firstName && lastName
        ? `${firstName[0]}${lastName[0]}`.toUpperCase()
        : (user?.email?.[0] || 'U').toUpperCase();


    //proChat calls this when user sends a message
    //messages contains full chat history in the form [{"role": "user", "content": "message"}
    //return responce object that proChat will use to render a reply
    const handleRequest = useCallback( async (messages) => {
        try {
            const res = await fetch('http://localhost:8000/api/ai-chat',{
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    messages: messages.map(msg => ({
                        role: msg.role,
                        content: msg.content,
                    })),
                }),
            });

            if (!res.ok) throw new Error('Backend returned an error');
            const data = await res.json();

            //update form preview 
            if (data.request_type) {
                setFormData({
                    request_type:     data.request_type,
                    extracted_fields: data.extracted_fields ?? {},
                    missing_fields:   data.missing_fields   ?? [],
                });
            }

            return new Response(data.reply_to_user ?? 'Sorry, I encountered an error. Please try again.');
        }  catch(err) {
            return new Response("Something went wrong. Please try again.");
        }
    },[]);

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
 
            {/* uses ProChat to render the chat interface*/}
            <div style={{ flex: '0 1 65%', minWidth: 300, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
 
                {/*Chat header*/}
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
                        <Text style={{ fontSize: 12, color: '#34d399' }}>● Online</Text>
                    </div>
                </div>

                <div style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
                    <StyleProvider>
                        <ProChat
                            style={{ height: '100%' }}
                            request={handleRequest}
                            assistantMeta={{
                                avatar: '🤖',
                                title: 'Request Assistant',
                            }}
                            userMeta={{
                                avatar: initials,
                                title: firstName || 'You',
                            }}
                            helloMessage={
                                `Hi${firstName ? ` ${firstName}` : ''}! I'm your Request Assistant. ` +
                                `Describe what you need — like a travel authorization, reimbursement, or purchase order — ` +
                                `or attach a receipt, invoice, or itinerary and I'll start filling out the right form for you.`
                            }
                            placeholder="Describe your request… (Shift+Enter for new line)"
                            locale="en-US"
                        />
                    </StyleProvider>
                </div>
            </div>

            {/* Form preview */}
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
                        <Tag
                            color="blue"
                            style={{ marginLeft: 'auto', fontSize: 11 }}
                        >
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