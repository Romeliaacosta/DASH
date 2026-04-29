//new request page with dropdown to select form type

import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import {Card, Select, Typography, message, Space, Divider, Spin, Modal} from 'antd';
import { WarningOutlined } from '@ant-design/icons';
import DynamicForm from '../components/DynamicForm';
import { useFormConfigs } from '../hooks/useFormConfigs';
import { auth } from '../config/firebaseConfig';
import { uploadSupportingDocs } from '../utils/UploadDoc';
import { validateFormRules } from '../utils/formValidators';
import { WARNING_COLOR } from '../contexts/ThemeContext';
const { Title, Text} = Typography;


const readFileAsBase64 = (file ) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload  = () => resolve({ 
        name:       file.name,
        media_type: file.type,
        data:       reader.result.split(',')[1],
    });
    reader.onerror = reject;
    reader.readAsDataURL(file);
});

const NewRequest = () => {
    const { formConfigs: FORM_CONFIGS, loading: configsLoading} = useFormConfigs();
    const location = useLocation();

    // When navigating from a type-specific requests page (e.g. /requests/voucher),
    // the button passes the type via router state so we can pre-select the form
    //can also navigate from AIChat, and info is passed in 
    const [selectedFormType, setSelectedFormType] = useState(null);

    // keep extractedFields in state so it isn't lost if location.state changes before DynamicForm mounts
    const [extractedFields, setExtractedFields] = useState(location.state?.extractedFields ?? {});

    //preloaded docs from AI chat
    const [preloadedDocs, setPreloadedDocs] = useState(location.state?.preloadedDocs ?? []);
 
    const [loading, setLoading] = useState(false);
    const [warningModalOpen, setWarningModalOpen]   = useState(false);
    const [pendingWarnings,  setPendingWarnings]     = useState([]);
    const [warningResolver,  setWarningResolver]     = useState(null);

    // re-read location.state when navigating to the same route (e.g. from AI chat "Open Full Form")
    useEffect(() => {
        if (configsLoading) return;
        const type = location.state?.defaultType ?? location.state?.requestType ?? null;
        const config = type ? FORM_CONFIGS[type] ?? null : null;
        setSelectedFormType(config);
        setExtractedFields(location.state?.extractedFields ?? {});
        setPreloadedDocs(location.state?.preloadedDocs ?? []);
    }, [location.state, configsLoading, FORM_CONFIGS]);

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

            //rule-based validation
            const ruleErrors = validateFormRules(selectedFormType.id, values);
            if (ruleErrors.length > 0) {
                ruleErrors.forEach(msg => message.error(msg));
                return;
            }

            const token = await currentUser.getIdToken();
            const uploadFields = (selectedFormType.fields ?? []).filter(f => f.type === 'file-upload');

            //LLM validation
            const allDocuments = [];
            for (const field of uploadFields) {
                const newFiles       = values[field.name] ?? [];
                const preloadedFiles = values[`${field.name}_preloaded`] ?? [];
                for (const file of [...newFiles, ...preloadedFiles]) {
                    try {
                        const encoded = await readFileAsBase64(file);
                        allDocuments.push(encoded);
                    } catch {
                        console.warn('Could not encode file for validation:', file.name);
                    }
                }
            }
            
            //take off File objects and turn dayjs into JSON strings
            const fieldsForValidation = Object.fromEntries(
                Object.entries(values)
                    .filter(([key]) => !key.endsWith('_preloaded'))
                    .map(([key, val]) => {
                        if (val && val.$isDayjsObject) return [key, val.format('YYYY-MM-DD')];
                        if (Array.isArray(val) && val[0] instanceof File) return [key, null];
                        return [key, val];
                    })
                    .filter(([, val]) => val !== null)
            );

            const validateRes = await fetch('/api/requests/validate', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                },
                body: JSON.stringify({
                    form_type: selectedFormType.id,
                    fields:    fieldsForValidation,
                    documents: allDocuments,
                }),
            });

            let validationWarnings = [];
            if (validateRes.ok) {
                const validateData = await validateRes.json();
                validationWarnings = validateData.warnings ?? [];
            } else {
                console.warn('Validation endpoint failed, skipping LLM check.');
            }

            // show modal if warnings returned
            if (validationWarnings.length > 0) {
                const confirmed = await new Promise((resolve) => {
                    setPendingWarnings(validationWarnings);
                    setWarningResolver(() => resolve);
                    setWarningModalOpen(true);
                });    
                if (!confirmed) return;
            }

            //upload files to firebase storage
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
 
                //upload both new files and preloaded File objects together to firebase
                const allFiles = [...currentPreloaded, ...files];
                if (allFiles.length > 0) {
                    const refs = await uploadSupportingDocs(allFiles, selectedFormType.id, currentUser.uid);
                    uploadedRefs[field.name] = refs;
                } else {
                    uploadedRefs[field.name] = [];
                }
            }

            // make final payload
            const payload = { ...values };

            if (location.state?.extractedFields) {
                payload.ai_assisted = true;
            }

            if (validationWarnings.length > 0) {
                payload.validation_warnings = validationWarnings;
                payload.validation_warnings_acknowledged = true;
            }

            //merge uploaded refs with preloaded refs
            for (const field of uploadFields) {
                payload[field.name] = uploadedRefs[field.name] ?? [];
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
                <Modal
                    title={
                        <span>
                            <WarningOutlined style={{ color: WARNING_COLOR, marginRight: 8 }} />
                            Please review these potential issues
                        </span>
                    }
                    open={warningModalOpen}
                    onOk={() => { setWarningModalOpen(false); warningResolver(true); }}
                    onCancel={() => { setWarningModalOpen(false); warningResolver(false); }}
                    okText="Submit Anyway"
                    cancelText="Go Back"
                    width={520}
                >
                    <ul style={{ paddingLeft: 16, marginTop: 8 }}>
                        {pendingWarnings.map((w, i) => (
                            <li key={i} style={{ marginBottom: 6 }}>
                                <strong>{w.field.replace(/_/g, ' ')}:</strong> {w.issue}
                            </li>
                        ))}
                    </ul>
                </Modal>
            </Card>
        </div>
    );
};

export default NewRequest;