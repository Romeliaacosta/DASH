//This component is used to render the form field, depnding on the type, and validate the data.
//It is used in the NewRequest component. 


import { useEffect } from 'react';
import { Form, Input, Select, DatePicker, Radio, Button, InputNumber} from 'antd';
import dayjs from 'dayjs';
const {TextArea} = Input;

const DynamicForm = ({formConfig, onSubmit, loading, initialValues= {}}) => {
    const [form] = Form.useForm();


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
            return [key, val];
        })
    );


    // apply pre-filled values from AI chat when initialValues prop changes (Ant Design ignores initialValues after mount)
    useEffect(() => {
        if (Object.keys(parsedInitialValues).length > 0) {
            form.setFieldsValue(parsedInitialValues);
        }
    }, [initialValues]);

    const renderField = (field) => {
        switch (field.type) {
            case 'text':
                return <Input placeholder={field.placeholder} />;
            case 'email':
                return <Input type="email" placeholder={field.placeholder} />;
            case 'number':
                return <InputNumber placeholder={field.placeholder} min = {0}/>;
            case 'date':
                return <DatePicker format="YYYY-MM-DD" style={{width: '100%'}} />;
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
        onSubmit(formattedValues);
    };


    return (
        <Form 
        form = {form}
        layout = "vertical"
        onFinish={handleSubmit}
        initialValues={parsedInitialValues}
        style={{maxWidth: 800}}
        >
            {formConfig.fields.map(field =>(
                <Form.Item 
                key={field.name}
                label={field.label} 
                name={field.name} 
                rules={[
                    {required: field.required,
                        message: `Please enter ${field.label}`
                    }
                ]}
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