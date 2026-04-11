//new request page with dropdown to select form type

import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import {Card, Select, Typography, message, Space, Divider, Spin} from 'antd';
import DynamicForm from '../components/DynamicForm';
import { useFormConfigs } from '../hooks/useFormConfigs';
import { auth } from '../config/firebaseConfig';
import { uploadSupportingDocs } from '../utils/UploadDoc';

const { Title, Text} = Typography;


const NewRequest = () => {
    const { formConfigs: FORM_CONFIGS, loading: configsLoading} = useFormConfigs();
    const location = useLocation();

    // When navigating from a type-specific requests page (e.g. /requests/voucher),
    // the button passes the type via router state so we can pre-select the form
    //can also navigate from AIChat, and info is passed in 
    const defaultType = location.state?.defaultType ?? location.state?.requestType?? null;
    const [selectedFormType, setSelectedFormType] = useState(null);

    // keep extractedFields in state so it isn't lost if location.state changes before DynamicForm mounts
    const [extractedFields, setExtractedFields] = useState(location.state?.extractedFields ?? {});

    //preloaded docs from AI chat
    const [preloadedDocs, setPreloadedDocs] = useState(location.state?.preloadedDocs ?? []);
 
    const [loading, setLoading] = useState(false);

    // re-read location.state when navigating to the same route (e.g. from AI chat "Open Full Form")
    useEffect(() => {
        if (configsLoading) return;
        const type = location.state?.defaultType ?? location.state?.requestType ?? null;
        const config = type ? FORM_CONFIGS[type] ?? null : null;
        setSelectedFormType(config);
        setExtractedFields(location.state?.extractedFields ?? {});
        setPreloadedDocs(location.state?.preloadedDocs ?? []);
    }, [location.state, configsLoading]);

    //show loading spinner while configs are loading
    if (configsLoading) return <div style={{ padding: 20 }}><Spin /></div>;

    const handleFormTypeChange = (formTypeId) => {
        const formConfig = FORM_CONFIGS[formTypeId];
        setSelectedFormType(formConfig);
        setPreloadedDocs([]); //reset preloaded docs if form type changes
    };

    const handleSubmit = async (values) => {
        console.log('form values:', values); 
        setLoading(true);
        try {

            //get current user from firebase
            const currentUser = auth.currentUser;
            if(!currentUser) {
                message.error('Please login to submit a request');
                return;
            }
            const token = await currentUser.getIdToken();

            const uploadFields = (selectedFormType.fields ?? []).filter(
                f => f.type === 'file-upload'
            );

            const uploadedRefs = {};

            for (const field of uploadFields) {
                const files = values[field.name] ?? [];
 
                //val required file fields before uploading
                const currentPreloaded = values[`${field.name}_preloaded`] ?? [];
                if (field.required && files.length === 0 && currentPreloaded.length === 0) {
                    message.error(`Please upload ${field.label}`);
                    setLoading(false);
                    return;
                }
 
                if (files.length > 0) {
                    const refs = await uploadSupportingDocs(
                        files,
                        selectedFormType.id,
                        currentUser.uid
                    );
                    uploadedRefs[field.name] = refs;
                } else {
                    uploadedRefs[field.name] = [];
                }
            }

            // make final payload
            const payload = { ...values };

            //merge uploaded refs with preloaded refs
            for (const field of uploadFields) {
                const newRefs      = uploadedRefs[field.name] ?? [];
                const preloaded    = values[`${field.name}_preloaded`] ?? [];
                payload[field.name] = [...preloaded, ...newRefs];
                delete payload[`${field.name}_preloaded`];
            }

            //post to backend
            const response = await fetch( `/api/requests/${selectedFormType.id}`,
                {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                  },
                  body: JSON.stringify(payload)
                }
              );

              
              if(response.ok) {
                message.success('Request submitted successfully');
                setSelectedFormType(null); //reset the form type
                setPreloadedDocs([]); //reset preloaded docs
              } else {
                const errorData = await response.json();
                message.error('Failed to submit request:' + JSON.stringify(errorData));
              }
            } catch (error) {
                message.error('An error occurred while submitting the request:'+ error.message);
            } finally {
                setLoading(false);
            }
        };






        return (
            <div style={{ padding: '20px' }}>
                <Card>
                <Space direction="vertical" size="large" style = {{width: '100%'}}>
                    <div>
                        <Title level={2}>New Request</Title>
                        <Text type="secondary">Please select the type of request you want to submit</Text>
                    </div>


                    <div>
                        <Text strong style = {{display: 'block', marginBottom: 8}}>Request Type</Text>
                        <Select
                            placeholder="Select a request type"
                            onChange={handleFormTypeChange}
                            value={selectedFormType?.id}
                            style={{width: '100%', maxwidth: 400}}
                            >
                                {Object.values(FORM_CONFIGS).map(formtype => (
                                     <Select.Option key={formtype.id} value={formtype.id}>
                                        {formtype.label}
                                        </Select.Option>
                                    ))}
                            </Select>
                    </div>


                    {selectedFormType && ( <> 
                    <Divider />
                    <div>
                        <Title level = {4}>{selectedFormType.label} Form </Title>
                        {/* DynamicForm created from selected config*/}
                        <DynamicForm 
                            formConfig={selectedFormType}
                            onSubmit={handleSubmit}
                            loading={loading}
                            initialValues={extractedFields}
                            preloadedDocs={preloadedDocs}
                            />
                        </div>
                    </>
                )}
                </Space>
            </Card>
        </div>
    );
};

export default NewRequest;