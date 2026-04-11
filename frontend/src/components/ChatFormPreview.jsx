import {Button, Tag, Typography, theme} from 'antd';
import { FormOutlined, PaperClipOutlined} from '@ant-design/icons';
import {useNavigate} from 'react-router-dom';

const {Text} = Typography;
const {useToken} = theme;



/*
Used to preview the form data before submitting it.
formData: {
    request_type: string,          
    extracted_fields: { [key]: value },
    missing_fields: string[]
} | null
*/
const ChatFormPreview = ({formData, uploadedRefs= []}) => {
    const {token} = useToken();
    const navigate = useNavigate();

    //empty
    if (!formData) {
        return (
            <div style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 12,
                padding: 32,
                textAlign: 'center',
            }}>
                <div style={{
                    width: 56,
                    height: 56,
                    borderRadius: token.borderRadiusLG,
                    background: token.colorBgLayout,
                    border: `1px solid ${token.colorBorder}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                }}>
                    <FormOutlined style={{ fontSize: 24, color: token.colorPrimary }} />
                </div>
                <Text strong style={{ color: token.colorText, fontSize: 14 }}>
                    Form Preview
                </Text>
                <Text style={{
                    color: token.colorTextSecondary,
                    fontSize: 13,
                    maxWidth: 200,
                    lineHeight: 1.6,
                }}>
                    Once the AI identifies your request type, the form will appear here pre-filled.
                </Text>
            </div>
        );
    }

    const missingFields = (formData.missing_fields ?? []).filter(f => f !== 'supporting_documents');
    const extractFields = formData.extracted_fields??{};

    const handleOpenForm = () => {
        //go to new request page and send data as route state
        navigate('/new-request', {
            state: {
                requestType:     formData.request_type,
                extractedFields: extractFields,
                preloadedDocs: uploadedRefs,
            },
        });
    };


    return (
        <div style={{ padding: '16px 20px', overflowY: 'auto', flex: 1 }}>
            {/* Attached files */}
            {uploadedRefs.length > 0 && (
                <div style={{ marginBottom: 16 }}>
                    <Text style={{
                        fontSize: 11,
                        color: token.colorTextSecondary,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        display: 'block',
                        marginBottom: 6,
                    }}>
                        Attached files
                    </Text>
                    {uploadedRefs.map((ref, i) => (
                        <Tag
                            key={i}
                            icon={<PaperClipOutlined />}
                            color="blue"
                            style={{ marginBottom: 4, fontSize: 12 }}
                        >
                            <a href={ref.url} target="_blank" rel="noreferrer">
                                {ref.name}
                            </a>
                        </Tag>
                    ))}
                </div>
            )}

            {/* Field cards */}
            {Object.entries(extractFields).map(([key, val]) => {
                const isEmpty = val === '' || val === null || val === undefined;
                const displayVal = isEmpty
                    ? 'Not provided yet'
                    : typeof val === 'boolean'
                        ? val ? 'Yes' : 'No'
                        : String(val);
                return (
                    <div key={key} style={{ marginBottom: 14 }}>
                        <Text style={{
                            fontSize: 11,
                            color: token.colorTextSecondary,
                            textTransform: 'uppercase',
                            letterSpacing: '0.05em',
                            display: 'block',
                            marginBottom: 4,
                        }}>
                            {key.replace(/_/g, ' ')}
                        </Text>
                        <div style={{
                            background: isEmpty ? token.colorBgLayout : token.colorBgElevated,
                            border: `1px solid ${isEmpty ? token.colorBorder : token.colorPrimary}`,
                            borderRadius: token.borderRadius,
                            padding: '8px 12px',
                            fontSize: 13,
                            color: isEmpty ? token.colorTextTertiary : token.colorText,
                            minHeight: 36,
                            display: 'flex',
                            alignItems: 'center',
                        }}>
                            {displayVal}
                        </div>
                    </div>
                );
            })}
 
            {/* Missing fields warning */}
            {missingFields.length > 0 && (
                <div style={{
                    background: token.colorWarningBg,
                    border: `1px solid ${token.colorWarningBorder}`,
                    borderRadius: token.borderRadius,
                    padding: '10px 12px',
                    marginBottom: 14,
                }}>
                    <Text style={{
                        fontSize: 12,
                        color: token.colorWarning,
                        fontWeight: 600,
                        display: 'block',
                        marginBottom: 4,
                    }}>
                        Still needed:
                    </Text>
                    {missingFields.map(f => (
                        <Text key={f} style={{
                            fontSize: 12,
                            color: token.colorWarning,
                            display: 'block',
                        }}>
                            · {f.replace(/_/g, ' ')}
                        </Text>
                    ))}
                </div>
            )}
 
            {/* Open full form button */}
            <Button
                type="primary"
                block
                disabled={missingFields.length > 0}
                onClick={handleOpenForm}
                style={{
                    marginTop: 4,
                    borderRadius: token.borderRadius,
                    height: 40,
                    fontWeight: 600,
                }}
            >
                {missingFields.length > 0 ? 'Waiting for more info…' : 'Open Full Form'}
            </Button>
        </div>
    );
};
 
export default ChatFormPreview;
