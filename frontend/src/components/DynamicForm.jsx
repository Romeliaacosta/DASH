//This component is used to render the form field, depnding on the type, and validate the data.
//It is used in the NewRequest component. 


import { useEffect, useState, useRef } from 'react';
import { Form, Input, Select, DatePicker, Radio, Button, InputNumber, Space, Tag, Typography, message} from 'antd';
import { UploadOutlined, PaperClipOutlined, CloseOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db, auth } from '../config/firebaseConfig';

const {TextArea} = Input;
const { Text }     = Typography;
const ALLOWED_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg'];
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB


//File upload field component
//uses ref tp keep the selected files
const FileUploadField = ({ field, fileRef, preloadedRef, preloadedDocs = [] }) => {
    //preloadedDocs: [{ name, url, path }] from AI chat
    const [selectedFiles, setSelectedFiles]   = useState([]);
    const [preloaded,     setPreloaded]       = useState(preloadedDocs);

    // keep the parent's refs in sync so handleSubmit can read current state
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fileRef is a stable ref prop
    useEffect(() => { fileRef.current = selectedFiles; }, [selectedFiles]);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- preloadedRef is a stable ref prop
    useEffect(() => { preloadedRef.current = preloaded; }, [preloaded]);
 
    const handleChange = (e) => {
        const incoming = Array.from(e.target.files || []);
        const invalid = incoming.filter(f => !ALLOWED_TYPES.includes(f.type));
        if (invalid.length > 0) {
            message.error(`Only PDF, PNG, JPEG, and JPG files are allowed`);
            e.target.value = '';
            return;
        }

        //check for files over 10MB
        const tooBig = incoming.filter(f => f.size > MAX_FILE_SIZE);
        if (tooBig.length > 0) {
            message.error('Files must be under 10MB each');
            e.target.value = '';
            return;
        }

        setSelectedFiles(prev =>
            field.multiple ? [...prev, ...incoming] : incoming
        );
        // clear the input so the same file can be re-selected if remove
        e.target.value = '';
    };
 
    const removeNew = (index) => {
        setSelectedFiles(prev => prev.filter((_, i) => i !== index));
    };
 
    const removePreloaded = (index) => {
        setPreloaded(prev => prev.filter((_, i) => i !== index));
    };
 
    const inputId = `file-input-${field.name}`;
 
    return (
        <div>
            {/*preloaded docs from AI chat*/}
            {preloaded.length > 0 && (
                <Space wrap style={{ marginBottom: 8 }}>
                    {preloaded.map((doc, i) => (
                        <Tag
                            key={i}
                            icon={<PaperClipOutlined />}
                            closable
                            onClose={() => removePreloaded(i)}
                            color="blue"
                        >
                            
                            {doc.name}
                            
                        </Tag>
                    ))}
                </Space>
            )}
 
            {/*selected files */}
            {selectedFiles.length > 0 && (
                <Space wrap style={{ marginBottom: 8 }}>
                    {selectedFiles.map((file, i) => (
                        <Tag
                            key={i}
                            icon={<PaperClipOutlined />}
                            closable
                            onClose={() => removeNew(i)}
                        >
                            {file.name}
                        </Tag>
                    ))}
                </Space>
            )}
 
            {/*hidden input*/}
            <input
                id={inputId}
                type="file"
                accept={field.accept}
                multiple={field.multiple}
                style={{ display: 'none' }}
                onChange={handleChange}
            />
            <Button
                icon={<UploadOutlined />}
                onClick={() => document.getElementById(inputId).click()}
            >
                {selectedFiles.length + preloaded.length > 0 ? 'Add more' : 'Choose file(s)'}
            </Button>
 
            {field.hint && (
                <div>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                        {field.hint}
                    </Text>
                </div>
            )}
        </div>
    );
};

const DynamicForm = ({formConfig, onSubmit, loading, initialValues= {}, preloadedDocs= []}) => {
    const [form] = Form.useForm();
    const [accounts, setAccounts] = useState([]);
    const [fetchingAccounts, setFetchingAccounts] = useState(true);
    const [travelAuthorizations, setTravelAuthorizations] = useState([]);
    // watch account fields so sub-account dropdowns re-render when parent changes
    const watchedFundingSource = Form.useWatch('funding_source', form);
    const watchedFromAccount = Form.useWatch('from_account', form);
    const watchedToAccount = Form.useWatch('to_account', form);

    //map of field.name to fileref holding selected File list
    const fileRefs = useRef({});
    const preloadedRefs = useRef({});
    formConfig.fields
        .filter(f => f.type === 'file-upload')
        .forEach(f => {
            if (!fileRefs.current[f.name]) fileRefs.current[f.name] = { current: [] };
            if (!preloadedRefs.current[f.name]) preloadedRefs.current[f.name] = { current: [] };
        });

    //convert strings to dayjs objects
    const dateFieldNames = formConfig.fields
    .filter(f => f.type === 'date')
    .map(f => f.name);

    const parsedInitialValues = Object.fromEntries(
        Object.entries(initialValues).map(([key, val]) => {
            if (dateFieldNames.includes(key) && val && typeof val === 'string') {
                const parsed = dayjs(val);
                return [key, parsed.isValid() ? parsed : null];
            }
            // convert account name to account ID for account-select fields
            const accountSelectFields = formConfig.fields
            .filter(f => f.type === 'account-select')
            .map(f => f.name);
            if (accountSelectFields.includes(key) && typeof val === 'string') {
                const match = accounts.find(a => a.name === val);
                return [key, match ? match.id : val];
            }
            // convert sub-account name to sub-account ID for sub-account-select fields
            const subAccountFields = formConfig.fields
                .filter(f => f.type === 'sub-account-select')
                .map(f => f.name);
            if (subAccountFields.includes(key) && typeof val === 'string') {
                const parentField = formConfig.fields.find(f => f.type === 'sub-account-select' && f.name === key)?.parentField || 'funding_source';
                const parentId = initialValues[parentField];
                const parentAccount = accounts.find(a => a.name === parentId || a.id === parentId);
                const match = parentAccount?.subAccounts?.find(sa => sa.name === val);
                return [key, match ? match.id : val];
            }
            return [key, val];
        })
    );


    // apply pre-filled values from AI chat when initialValues prop changes (Ant Design ignores initialValues after mount)
    useEffect(() => {
        if (Object.keys(parsedInitialValues).length > 0) {
            form.setFieldsValue(parsedInitialValues);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- form is stable; parsedInitialValues derives from initialValues
    }, [initialValues, accounts]);

    useEffect(() => {
        const fetchAccounts = async () => {
            try {
                const uid = auth.currentUser?.uid;
                if (!uid) return;
                const q = query(collection(db, 'accounts'), where('ownerID', '==', uid));
                const snapshot = await getDocs(q);
                setAccounts(snapshot.docs.map(doc => ({
                    id:      doc.id,
                    name:    doc.data().accountName,
                    balance: doc.data().currentBalance,
                    subAccounts: doc.data().subAccounts || [],
                })));
            } catch (err) {
                console.error('Failed to fetch accounts:', err);
                message.error('Could not load accounts.');
            } finally {
                setFetchingAccounts(false);
            }
        };
        fetchAccounts();
    }, []);

    useEffect(() => {
        const fetchTAs = async () => {
            try {
                const uid = auth.currentUser?.uid;
                if (!uid) return;
                const q = query(
                    collection(db, 'requests'),
                    where('requester', '==', uid),
                    where('request_type', '==', 'travel_authorization'),
                    where('status', '==', 'approved')
                );
                const snapshot = await getDocs(q);
                setTravelAuthorizations(snapshot.docs.map(doc => {
                    const d = doc.data();
                    const start = d.travel_start_date ? dayjs(d.travel_start_date).format('MMM D') : null;
                    const end   = d.travel_end_date   ? dayjs(d.travel_end_date).format('MMM D, YYYY') : null;
                    const dates = start && end ? `${start}–${end}` : null;
                    const label = [doc.id, d.destination, dates].filter(Boolean).join(' | ');
                    return { value: doc.id, label };
                }));
            } catch (err) {
                console.error('Failed to fetch travel authorizations:', err);
            }
        };
        fetchTAs();
    }, []);

    //get rules for fields 
    const getRules = (field) => {
        // number fields
        if (field.type === 'number') {
            const rules = [{ required: field.required, message: `Please enter ${field.label}` }];
            rules.push({
                validator(_, value) {
                    if (value === null || value === undefined || value === '') {
                        return field.required
                            ? Promise.reject(new Error(`Please enter ${field.label}`))
                            : Promise.resolve();
                    }
                    if (value <= 0) {
                        return Promise.reject(new Error(`${field.label} must be greater than $0`));
                    }
                    return Promise.resolve();
                },
            });
            return rules;
        }
        
        if (field.type !== 'date') return [{ required: field.required, message: `Please enter ${field.label}` }];

        const rules = [{ required: field.required, message: `Please enter ${field.label}` }];

        if (field.name.includes('end')) {
            rules.push({
                validator(_, value) {
                    if (!value) return Promise.resolve();
                    const start = form.getFieldValue(field.name.replace('end', 'start'));
                    if (start && value.isBefore(start, 'day')) {
                        return Promise.reject(new Error('End date cannot be before start date'));
                    }
                    return Promise.resolve();
                },
            });
        }

        if (field.name.includes('start')) {
            rules.push({
                validator(_, value) {
                    if (!value) return Promise.resolve();
                    const end = form.getFieldValue(field.name.replace('start', 'end'));
                    if (end && value.isAfter(end, 'day')) {
                        return Promise.reject(new Error('Start date cannot be after end date'));
                    }
                    return Promise.resolve();
                },
            });
        }

        return rules;
    };

    const renderField = (field) => {
        switch (field.type) {
            case 'text':
                return <Input placeholder={field.placeholder} />;
            case 'email':
                return <Input type="email" placeholder={field.placeholder} />;
            case 'number':
                return <InputNumber placeholder={field.placeholder} min = {0}/>;
            case 'date':
                return (
                <DatePicker 
                    format="YYYY-MM-DD" 
                    style={{width: '100%'}} 
                    disabledDate={(current) => {
                        if (!current) return false;
                        const today = dayjs().startOf('day');
                        if (current < today) return true;
        
                        // if this is an end date, disable before start
                        if (field.name.includes('end')) {
                            const start = form.getFieldValue(field.name.replace('end', 'start'));
                            if (start && current < start.startOf('day')) return true;
                        }
                        return false;
                    }}
                />
            );
            case 'radio':
                return (
                    <Radio.Group>
                        {field.options.map(option => (
                            <Radio.Button key={option.value} value={option.value}>
                                {option.label}
                            </Radio.Button>
                        ))}
                  </Radio.Group> 
                );
            case 'textarea':
                return <TextArea placeholder={field.placeholder} rows={field.rows || 4} />;
            case 'select':
                return (<Select placeholder = {`Select ${field.label}`}>
                    {field.options.map(option => ( 
                        <Select.Option key={option.value} value={option.value}>
                            {option.label}
                        </Select.Option>))}
                </Select>
                );
            case 'account-select': {
                const accountOptions = [
                    ...accounts.map(a => ({
                        value: a.id,
                        label: a.balance !== undefined
                            ? `${a.name} — Balance: $${a.balance.toLocaleString()}`
                            : a.name,
                    })),
                    { value: 'N/A', label: 'N/A — No funding account available' },
                ];
                return (
                    <Select
                        placeholder="Select a funding account"
                        loading={fetchingAccounts}
                        showSearch
                        optionFilterProp="label"
                        options={accountOptions}
                        style={{ width: '100%' }}
                    />
                );
            }
            case 'sub-account-select': {
                // parent field name is specified in field.parentField (e.g. "funding_source", "from_account")
                const parentField = field.parentField || 'funding_source';
                // use watched values so the dropdown re-renders when the parent changes
                const watchedMap = { funding_source: watchedFundingSource, from_account: watchedFromAccount, to_account: watchedToAccount };
                const selectedAccountId = watchedMap[parentField] ?? form.getFieldValue(parentField);
                const parentAccount = accounts.find(a => a.id === selectedAccountId);
                const subOptions = (parentAccount?.subAccounts || []).map(sa => ({
                    value: sa.id,
                    label: sa.amount !== undefined
                        ? `${sa.name} — Balance: $${((sa.amount || 0) - (sa.amountSpent || 0)).toLocaleString()}`
                        : sa.name,
                }));
                return (
                    <Select
                        placeholder={selectedAccountId && selectedAccountId !== 'N/A' ? "Select a sub-account" : "Select a funding account first"}
                        disabled={!selectedAccountId || selectedAccountId === 'N/A' || !parentAccount?.subAccounts?.length}
                        showSearch
                        optionFilterProp="label"
                        options={subOptions}
                        style={{ width: '100%' }}
                    />
                );
            }
            case 'file-upload':
                //make sure a ref slot exists
                if (!fileRefs.current[field.name]) {
                    fileRefs.current[field.name] = { current: [] };
                }
                return (
                    <FileUploadField
                        field={field}
                        fileRef={fileRefs.current[field.name]}
                        preloadedRef={preloadedRefs.current[field.name]}
                        preloadedDocs={field.name === 'supporting_documents' ? preloadedDocs : []}
                    />
                );
            case 'ta-select':
                return travelAuthorizations.length > 0 ? (
                    <Select
                        placeholder="Select a Travel Authorization"
                        showSearch
                        optionFilterProp="label"
                        options={travelAuthorizations}
                        style={{ width: '100%' }}
                    />
                ) : (
                    <Input placeholder="e.g. TA-123456" />
                );
            default:
                 return <Input/>;
        }
    };

    const handleSubmit = (values) => {
        const formattedValues = {...values};
        //convert dates to strings
        Object.keys(formattedValues).forEach(key => {
            if (formattedValues[key] && formattedValues[key].$isDayjsObject) {
                formattedValues[key] = formattedValues[key].format('YYYY-MM-DD');
            }
        });

        //attach raw file objects and current preloaded docs to each file-upload field
        formConfig.fields
            .filter(f => f.type === 'file-upload')
            .forEach(f => {
                formattedValues[f.name] = fileRefs.current[f.name]?.current ?? [];
                formattedValues[`${f.name}_preloaded`] = preloadedRefs.current[f.name]?.current ?? [];
            });

        onSubmit(formattedValues);
    };


    return (
        <Form 
        form = {form}
        layout = "vertical"
        onFinish={handleSubmit}
        onFinishFailed={(errorInfo) => console.log('failed:', errorInfo)}
        initialValues={parsedInitialValues}
        style={{maxWidth: 800}}
        onValuesChange={(changedValues) => {
            if ('travel_start_date' in changedValues) form.validateFields(['travel_end_date']);
            if ('travel_end_date' in changedValues)   form.validateFields(['travel_start_date']);
            if ('start_date' in changedValues) form.validateFields(['end_date']);
            if ('end_date' in changedValues)   form.validateFields(['start_date']);
            // clear sub-account when parent account changes
            if ('funding_source' in changedValues) form.setFieldsValue({ funding_sub_account: undefined });
            if ('from_account' in changedValues) form.setFieldsValue({ from_sub_account: undefined });
            if ('to_account' in changedValues) form.setFieldsValue({ to_sub_account: undefined });
        }}
        >
            {formConfig.fields.map(field =>(
                <Form.Item 
                key={field.name}
                label={field.label} 
                name={field.type === 'file-upload' ? undefined : field.name} 
                extra={field.type === 'account-select' && field.hint ? field.hint : undefined}
                rules={ field.type === 'file-upload' ? [] : getRules(field)}
                >
                    {renderField(field)}
                </Form.Item>
            ))}


            <Form.Item>
                <Button type= "primary" htmlType="submit" 
                loading={loading} size = "large">
                    Submit
                </Button>
            </Form.Item>
        </Form>
    )
};

export default DynamicForm;