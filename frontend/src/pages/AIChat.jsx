import { useState, useRef, useCallback } from 'react';
import {ProChat} from '@ant-design/pro-chat';

import { Tag, Button, Typography, Tooltip, Avatar } from 'antd';
import { FormOutlined, PaperClipOutlined, FileImageOutlined,
    FilePdfOutlined, FileTextOutlined, CloseOutlined, RobotOutlined,
} from '@ant-design/icons';

import { useAuth } from '../contexts/AuthContext';

const { Text} = Typography;
const {useToken} = theme;

const AIChat = () => {
    const { token } = useToken();
    const { user, userProfile } = useAuth();
    const [formData, setFormData] = useState(null);
    const [pendingFile, setPendingFile] = useState(null);
    const pendingFileRef = useRef(null);

    //get user initials for bubble avatar
    const firstName = userProfile?.firstName || user?.displayName?.split(' ')[0] || '';
    const lastName  = userProfile?.lastName  || user?.displayName?.split(' ').slice(1).join(' ') || '';
    const initials  = firstName && lastName
        ? `${firstName[0]}${lastName[0]}`.toUpperCase()
        : (user?.email?.[0] || 'U').toUpperCase();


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
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
 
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
            </div>
        </div>
    );
};

export default AIChat;