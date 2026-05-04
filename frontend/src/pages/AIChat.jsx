import { useState, useRef, useEffect} from 'react';
import { Bubble, Sender} from '@ant-design/x';
import { Tag, Typography, Avatar, theme, message} from 'antd';
import { FormOutlined, PaperClipOutlined} from '@ant-design/icons';
import { useAuth } from '../contexts/AuthContext';
import ChatFormPreview from '../components/ChatFormPreview';
import DotRobotIcon from '../components/DotRobotIcon.jsx';

const { Text} = Typography;
const {useToken} = theme;

const ALLOWED_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg'];
const ALLOWED_EXTENSIONS = '.pdf,.png,.jpg,.jpeg';
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB, change first number for num of MB

const AIChat = () => {
    const { token } = useToken();
    const { user, userProfile } = useAuth();
    const [formData, setFormData] = useState(null);
    const [messages, setMessages] = useState([]);
    const [loading, setLoading] = useState(false);
    const [inputValue, setInputValue] = useState('');
    const listRef = useRef(null);
    const fileInputRef = useRef(null);
    // Tracks whether the user is near the bottom right before a new message lands.
    // Updated by a scroll listener so we know the user's intent BEFORE the bubble grows the list.
    const isNearBottomRef = useRef(true);
    
    //pending file selected, not yet sent in message
    const [pendingFile, setPendingFile] = useState(null);

    //storage ref for files uploaded
    const [uploadedRefs, setUploadedRefs] = useState([]);

    //text extracted from document
    const [documentContext, setDocumentContext] = useState(null);

    //get user initials for bubble avatar
    const firstName = userProfile?.firstName || user?.displayName?.split(' ')[0] || '';
    const lastName  = userProfile?.lastName  || user?.displayName?.split(' ').slice(1).join(' ') || '';
    const initials  = firstName && lastName
        ? `${firstName[0]}${lastName[0]}`.toUpperCase()
        : (user?.email?.[0] || 'U').toUpperCase();

    const helloMessage = `Hi${firstName ? ` ${firstName}` : ''}! I'm DOT, your Request Assistant. ` +
    `Describe what you need — like a travel authorization, reimbursement, or purchase order — ` +
    `or attach a receipt, invoice, or itinerary and I'll start filling out the right form for you.`;



    //file selection handler
    const handleFileSelect = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
 
        if (!ALLOWED_TYPES.includes(file.type)) {
            message.error('Only PDF, PNG, and JPG files are allowed.');
            return;
        }

        //check for files over 10MB
        if (file.size > MAX_FILE_SIZE) {
            message.error('File must be under 10MB.');
            return;
        }
 
        //convert to base64 for Gemini
        const base64 = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload  = () => resolve(reader.result.split(',')[1]);
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
 
        setPendingFile({ file, base64, storageRef: null });
        if (!inputValue.trim()) {
            setInputValue('Please analyze this document.');
        }
    };
 
    const removePendingFile = () => {
        setPendingFile(null);
        if (inputValue === 'Please analyze this document.') {
            setInputValue('');
        }
    };


    const handleSubmit = async (val) => {
        if (!val.trim() && !pendingFile) return;

        const content = val.trim() || 'Please analyze this document.';
        const userMsg = { key: Date.now(), role: 'user', content};
        const updatedMessages = [...messages, userMsg];
        setMessages(updatedMessages);
        setInputValue('');
        setLoading(true);

        //clear the pending file before the async call
        const fileToSend = pendingFile;
        setPendingFile(null);
        try {

            const token = await user.getIdToken();

            //track raw file object for display and future upload
            if (fileToSend) {
                setUploadedRefs(prev => [...prev, fileToSend.file]);
            }
    

            const body = {
                messages: updatedMessages.map(m => ({ 
                    role: m.role, 
                    content: m.content, 
                    request_type: m.request_type ?? null })),
                document_context: documentContext,
            };

            //attach a doc if one was selected
            if (fileToSend) {
                body.document = {
                    mime_type: fileToSend.file.type,
                    base64:    fileToSend.base64,
                    name:      fileToSend.file.name,
                };
            }

            const res = await fetch('/api/ai-chat', {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                },
                body: JSON.stringify(body),
            });

            if (!res.ok) throw new Error('Backend returned an error');
            const data = await res.json();

            if (data.document_context) {
                setDocumentContext(data.document_context);
            }

            if (data.request_type) {
                setFormData(prev => ({
                    request_type:     data.request_type,
                    //prevents overwriting existing info with empty values
                    extracted_fields: {
                        ...(prev?.extracted_fields ?? {}),  //start with all prev info
                        ...Object.fromEntries(              //overwrite with new non-empty values if gemini returns any
                            Object.entries(data.extracted_fields ?? {}).filter(
                                ([, v]) => v !== '' && v !== null && v !== undefined
                            )
                        ),
                    },
                    field_confidence: {
                        ...(prev?.field_confidence ?? {}),
                        ...(data.field_confidence ?? {}),
                    },
                    missing_fields:   data.missing_fields   ?? [],
                }));
            }

            setMessages(prev => [...prev, {
                key: Date.now() + 1,
                role: 'assistant',
                content: data.reply_to_user ?? 'Sorry, I encountered an error. Please try again.',
                request_type: data.request_type ?? null,
            }]);
        } catch {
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

    // Listen for scrolls so we always know whether the user is near the bottom
    // right before a new bubble arrives. Without this, computing distance-from-bottom
    // inside the message effect is wrong: scrollTop stays at the old bottom while
    // scrollHeight jumps up by the new bubble's height, so the distance reads as
    // ~bubbleHeight and tall AI responses look indistinguishable from a manual scroll-up.
    useEffect(() => {
        const native = listRef.current?.nativeElement;
        if (!native) return;
        const handler = () => {
            isNearBottomRef.current =
                native.scrollHeight - native.scrollTop - native.clientHeight < 100;
        };
        native.addEventListener('scroll', handler);
        return () => native.removeEventListener('scroll', handler);
    }, []);

    // Auto-scroll to the latest bubble using Bubble.List's imperative scrollTo API.
    // Skip the initial render — only the hello bubble exists at mount and Bubble.List's
    // internal scroll container isn't ready yet, so calling scrollTo throws.
    useEffect(() => {
        if (messages.length === 0) return;
        if (!isNearBottomRef.current) return;
        const list = listRef.current;
        if (!list) return;
        const lastKey = bubbleItems[bubbleItems.length - 1].key;
        try {
            list.scrollTo({ key: lastKey, block: 'end' });
        } catch {
            // Bubble.List internals not ready — next render will handle it.
        }
    }, [messages, loading]);

    //configure role-based avatar placement and styling
    const roleConfig = {
        assistant: {
            placement: 'start',
            avatar: (
                <Avatar
                    size={32}
                    style={{ background: token.colorPrimary, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                >
                    <DotRobotIcon isDark={true} />
                </Avatar>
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
                        style={{ background: token.colorPrimary, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    >
                        <DotRobotIcon isDark={true} />
                    </Avatar>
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

                {/* File attachment */}
                {pendingFile && (
                    <div style={{
                        padding: '6px 16px 0',
                        background: token.colorBgElevated,
                    }}>
                        <Tag
                            icon={<PaperClipOutlined />}
                            closable
                            onClose={removePendingFile}
                            color="blue"
                            style={{ fontSize: 12 }}
                        >
                            {pendingFile.file.name}
                        </Tag>
                    </div>
                )}


                {/*Input */}
                <div style={{
                    padding: '12px 16px',
                    borderTop: `1px solid ${token.colorBorderSecondary}`,
                    background: token.colorBgElevated,
                    flexShrink: 0,
                }}>
                    {/*hidden file input */}
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept={ALLOWED_EXTENSIONS}
                        style={{ display: 'none' }}
                        onChange={handleFileSelect}
                    />
 
                    {/* Attach button */}
                    <div
                        onClick={() => fileInputRef.current?.click()}
                        title="Attach a receipt, invoice, or itinerary"
                        style={{
                            cursor: 'pointer',
                            color: pendingFile ? token.colorPrimary : token.colorTextSecondary,
                            fontSize: 18,
                            padding: '6px 4px',
                            marginBottom: 2,
                            transition: 'color 0.2s',
                        }}
                    >
                        <PaperClipOutlined />
                    </div>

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

                <ChatFormPreview formData={formData} uploadedRefs={uploadedRefs}/>
            </div>
        </div>
    );
};

export default AIChat;
