//new request page with dropdown to select form type

import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import {Card, Select, Typography, message, Space, Divider} from 'antd';
import DynamicForm from '../components/DynamicForm';
import { FORM_CONFIGS } from '../config/formConfigs';
import { auth } from '../config/firebaseConfig';

const { Title, Text} = Typography;


const NewRequest = () => {
    const location = useLocation();

    // When navigating from a type-specific requests page (e.g. /requests/voucher),
    // the button passes the type via router state so we can pre-select the form
    //can also navigate from AIChat, and info is passed in 
    const defaultType = location.state?.defaultType ?? location.state?.requestType?? null;
    const [selectedFormType, setSelectedFormType] = useState(
        defaultType ? FORM_CONFIGS[defaultType] ?? null : null
    );
    // keep extractedFields in state so it isn't lost if location.state changes before DynamicForm mounts
    const [extractedFields, setExtractedFields] = useState(location.state?.extractedFields ?? {});

    const [loading, setLoading] = useState(false);

    // re-read location.state when navigating to the same route (e.g. from AI chat "Open Full Form")
    useEffect(() => {
        const type = location.state?.defaultType ?? location.state?.requestType ?? null;
        const config = type ? FORM_CONFIGS[type] ?? null : null;
        setSelectedFormType(config);
        setExtractedFields(location.state?.extractedFields ?? {});
    }, [location.state]);

    const handleFormTypeChange = (formTypeId) => {
        const formConfig = FORM_CONFIGS[formTypeId];
        setSelectedFormType(formConfig);
    };

    const handleSubmit = async (values) => {
        setLoading(true);
        try {

            //get current user from firebase
            const currentUser = auth.currentUser;
            if(!currentUser) {
                message.error('Please login to submit a request');
                return;
            }
            const token = await currentUser.getIdToken();


            const response = await fetch( `http://localhost:8000/api/requests/${selectedFormType.id}`,
                {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                  },
                  body: JSON.stringify(values)
                }
              );

              
              if(response.ok) {
                message.success('Request submitted successfully');
                setSelectedFormType(null); //reset the form type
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