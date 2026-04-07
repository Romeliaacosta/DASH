//This file contains the configuration of each form. Used by DynamicForm
//to render the form fields and validate the data.



export const FORM_CONFIGS = {
    travel_authorization: {
        id: 'travel_authorization',
        label: 'Travel Authorization',
        fields: [
            {
                name: 'destination',
                label: 'Destination',
                type: 'text',
                required: true,
                placeholder: 'e.g. New York, NY',
                },
                {
                    name: 'travel_start_date',
                    label: 'Travel Start Date',
                    type: 'date',
                    required: true,
                },
                {
                    name: 'travel_end_date',
                    label: 'Travel End Date',
                    type: 'date',
                    required: true,
                },
                {
                    name: 'funding_source',
                    label: 'Funding Source',
                    type: 'account-select',
                    required: true,
                    hint: 'No accounts found? Contact your administrator or select N/A.',
                },
                {
                    name: 'flight_selection',
                    label: 'Flight Selection',
                    type: 'text',
                    required: true,
                    placeholder: 'American Airlines Flight 1234 ',
                },
                {
                    name: 'flight_departure_time',
                    label: 'Flight Departure Time',
                    type: 'text',
                    required: true,
                    placeholder: 'e.g. 10:30 AM',
                },
                {
                    name: 'flight_arrival_time',
                    label: 'Flight Arrival Time',
                    type: 'text',
                    required: true,
                    placeholder: 'e.g. 2:45 PM',
                },
                {
                    name: 'reimbursement_needed',
                    label: 'Reimbursement Needed?',
                    type: 'radio',
                    required: true,
                    options: [
                        { label: 'Yes', value: true },
                        { label: 'No', value: false },
                    ],
                },
                {
                    name: 'travel_justification',
                    label: 'Travel Justification',
                    type: 'textarea',
                    required: true,
                    placeholder: 'Please provide a detailed explanation for your travel purpose',
                    rows: 5,
                },
                {
                    name: 'supporting_documents',
                    label: 'Supporting Documents',
                    type: 'file-upload',
                    required: false,
                    hint: 'Upload IOC form or restricted regions list if applicable',
                    accept: '.pdf,.jpg,.jpeg,.png',
                    multiple: true,
                },

            ]
    },
    reimbursement_travel: {
        id: 'reimbursement_travel',
        label: 'Reimbursement - Travel',
        fields: [
            {
                name: 'travel_authorization_reference',
                label: 'Travel Authorization Reference',
                type: 'text',
                required: true,
                placeholder: 'e.g. TA-123456',
            },
            {
                name: 'expense_description',
                label: 'Expense Description',
                type: 'text',
                required: true,
                placeholder: 'e.g. Flight to New York, NY',
            },
            {
                name: 'funding_source',
                label: 'Funding Source (if different from Travel Authorization)',
                type: 'account-select',
                required: false,
                hint: 'No accounts found? Contact your administrator or select N/A.',
            },
            {
                name: 'supporting_documents',
                label: 'Receipts / Invoices',
                type: 'file-upload',
                required: true,
                hint: 'Upload receipts or invoices for all expenses',
                accept: '.pdf,.jpg,.jpeg,.png',
                multiple: true,
            },
        ]
    },
    reimbursement_other: {
        id: 'reimbursement_other',
        label: 'Reimbursement - Other',
        fields: [
            {
                name: 'expense_type',
                label: 'Expense Type',
                type: 'text',
                required: true,
                placeholder: 'e.g. supplies, equipment, etc.',
            },
            {
                name: 'funding_source',
                label: 'Funding Source',
                type: 'account-select',
                required: true,
                hint: 'No accounts found? Contact your administrator or select N/A.',
            },
            {
                name: 'justification',
                label: 'Justification',
                type: 'textarea',
                required: true,
                placeholder: 'Please provide a detailed explanation for your expense',
                rows: 5,
            },
            {
                name: 'supporting_documents',
                label: 'Receipts / Supporting Documents',
                type: 'file-upload',
                required: true,
                hint: 'Upload receipts and Entertainment Expense Form if applicable',
                accept: '.pdf,.jpg,.jpeg,.png',
                multiple: true,
            },
        ]
    },
    appointment: {
        id: 'appointment',
        label: 'Appointment',
        fields: [
            {
                name: 'student_name',
                label: 'Student Name',
                type: 'text',
                required: true,
                placeholder: 'e.g. John Doe'
            },
            {
                name: 'student_id',
                label: 'Student ID',
                type: 'text',
                required: true,
                placeholder: 'e.g. 80000000',
            },
            {
                name: 'student_email',
                label: 'Student Email',
                type: 'email',
                required: true,
                placeholder: 'e.g. john.doe@miners.utep.edu',
            },
            {
                name: 'student_phone',
                label: 'Student Phone',
                type: 'text',
                required: true,
                placeholder: 'e.g. 123-456-7890'
            },
            {
                name: 'level_of_study',
                label: 'Level of Study',
                type: 'radio',
                    required: true,
                    options: [
                        { label: 'Undergraduate', value: 'undergraduate' },
                        { label: "Master's", value: 'masters' },
                        { label: 'Doctoral', value: 'doctoral' },
                    ],
            },
            {
                name: 'academic_year',
                label: 'Academic Year',
                type: 'text',
                required: true,
                placeholder: 'e.g. 2024-2025',
            },
            {
                name: 'position',
                label: 'Position',
                type: 'radio',
                required: true,
                options: [
                    { label: 'Research Assistant', value: 'researcher_assistant' },
                    { label: 'Teaching Assistant', value: 'teaching_assistant' },
                    { label: 'Front Desk', value: 'front_desk' },
                    { label: 'Other', value: 'other' },
                ]
            },
            {
                name: 'salary_rate',
                label: 'Salary Rate',
                type: 'number',
                required: true,
                placeholder: 'e.g. 15.00',
            },
            {
                name: 'funding_source',
                label: 'Funding Source',
                type: 'account-select',
                required: true,
                hint: 'No accounts found? Contact your administrator or select N/A.',
            },
            {
                name: 'justification',
                label: 'Justification',
                type: 'textarea',
                required: true,
            },
            {
                name: 'start_date',
                label: 'Start Date',
                type: 'date',
                required: true,
            },
            {
                name: 'end_date',
                label: 'End Date',
                type: 'date',
                required: true,
            },
            {
                name: 'supporting_documents',
                label: 'Appointment Forms',
                type: 'file-upload',
                required: false,
                hint: 'Upload appointment forms if required',
                accept: '.pdf,.jpg,.jpeg,.png',
                multiple: true,
            }
        ]
    }, 
    voucher: {
        id: 'voucher',
        label: 'Voucher',
        fields: [
            {
                name: 'payment_type',
                label: 'Payment Type',
                type: 'radio',
                required: true,
                options: [
                    { label: 'Vendor', value: 'vendor' },
                    { label: 'Interdepartmental', value: 'interdepartmental' },
                ]
            }, 
            {
                name: 'funding_source',
                label: 'Funding Source',
                type: 'account-select',
                required: true,
                hint: 'No accounts found? Contact your administrator or select N/A.',
            },
            {
                name: 'justification',
                label: 'Justification',
                type: 'textarea',
                required: true,
                placeholder: 'Please provide a detailed explanation for your voucher',
                rows: 5,
            },
            {
                name: 'supporting_documents',
                label: 'Invoice / Receipt',
                type: 'file-upload',
                required: true,
                hint: 'Upload the vendor invoice or receipt',
                accept: '.pdf,.jpg,.jpeg,.png',
                multiple: false,
            },
        ]
    },
    purchase_order: {
        id: 'purchase_order',
        label: 'Purchase Order',
        fields: [
            {
                name: 'items_list',
                label: 'Items List',
                type: 'item-list',
                required: true,
                columns: [
                    { name: 'description', label: 'Description', type: 'text', placeholder: 'e.g. Office Chair' },
                    { name: 'quantity',    label: 'Quantity',    type: 'number', placeholder: 'e.g. 2' },
                    { name: 'unit_price',  label: 'Unit Price',  type: 'number', placeholder: 'e.g. 49.99' },
                ],
            },
            {
                name: 'preferred_supplier',
                label: 'Preferred Supplier',
                type: 'text',
                required: true,
                placeholder: 'e.g. Staples',
            },
            {
                name: 'funding_source',
                label: 'Funding Source',
                type: 'account-select',
                required: true,
                hint: 'No accounts found? Contact your administrator or select N/A.',
            },
            {
                name: 'justification',
                label: 'Justification',
                type: 'textarea',
                required: true,
                placeholder: 'Please provide a detailed explanation for your purchase order',
                rows: 5,
            },
            {
                name: 'supporting_documents',
                label: 'Quotes / Supporting Documents',
                type: 'file-upload',
                required: false,
                hint: 'Upload vendor quotes and Entertainment Expense Form if applicable',
                accept: '.pdf,.jpg,.jpeg,.png',
                multiple: true,
            },
        ]
    },
    snoa: {
        id: 'snoa',
        label: 'Student Notice of Award',
        fields: [
            {
                name: 'student_name',
                label: 'Student Name',
                type: 'text',
                required: true,
                placeholder: 'e.g. John Doe'
            },
            {
                name: 'student_id',
                label: 'Student ID',
                type: 'text',
                required: true,
                placeholder: 'e.g. 80000000',
            },
            {
                name: 'student_email',
                label: 'Student Email',
                type: 'email',
                required: true,
                placeholder: 'e.g. john.doe@miners.utep.edu',
            },
            {
                name: 'amount',
                label: 'Amount',
                type: 'number',
                required: true,
                placeholder: 'e.g. 1000.00',
            },
            {
                name: 'funding_source',
                label: 'Funding Source',
                type: 'account-select',
                required: true,
                hint: 'No accounts found? Contact your administrator or select N/A.',
            },
            {
                name: 'justification',
                label: 'Justification',
                type: 'textarea',
                required: true,
                placeholder: 'Please provide a detailed explanation for your student notice of award',
                rows: 5,
            },
            {
                name: 'supporting_documents',
                label: 'Tuition Statement',
                type: 'file-upload',
                required: false,
                hint: 'Upload tuition statement if applicable',
                accept: '.pdf,.jpg,.jpeg,.png',
                multiple: false,
            },
        ]
    },
    stipend: {
        id: 'stipend',
        label: 'Stipend',
        fields: [
            {
                name: 'student_name',
                label: 'Student Name',
                type: 'text',
                required: true,
                placeholder: 'e.g. John Doe'
            },
            {
                name: 'student_id',
                label: 'Student ID',
                type: 'text',
                required: true,
                placeholder: 'e.g. 80000000',
            },
            {
                name: 'student_email',
                label: 'Student Email',
                type: 'email',
                required: true,
                placeholder: 'e.g. john.doe@miners.utep.edu',
            },
            {
                name: 'amount',
                label: 'Amount',
                type: 'number',
                required: true,
                placeholder: 'e.g. 1000.00',
            },
            {
                name: 'justification',
                label: 'Justification',
                type: 'textarea',
                required: true,
                placeholder: 'Please provide a detailed explanation for your stipend',
                rows: 5,
            },
            {
                name: 'supporting_documents',
                label: 'Required Memo',
                type: 'file-upload',
                required: true,   //mandatory per workflow doc
                hint: 'Upload the required stipend memo',
                accept: '.pdf,.jpg,.jpeg,.png',
                multiple: false,
            },
        ]
    },
    transfer: {
        id: 'transfer',
        label: 'Transfer',
        fields: [
            {
                name: 'from_account',
                label: 'From Account',
                type: 'text',
                required: true,
                placeholder: 'e.g. Account #1234',
            },
            {
                name: 'to_account',
                label: 'To Account',
                type: 'text',
                required: true,
                placeholder: 'e.g. Account #1234',
            },
            {
                name: 'from_subaccount',
                label: 'From Subaccount',
                type: 'text',
                required: false,
                placeholder: 'e.g. Grant #1234-01 (if same account)',
            },
            {
                name: 'to_subaccount',
                label: 'To Subaccount',
                type: 'text',
                required: false,
                placeholder: 'e.g. Grant #1234-02 (if same account)',
            },
            {
                name: 'justification',
                label: 'Justification',
                type: 'textarea',
                required: true,
                placeholder: 'Please provide a detailed explanation for your transfer',
                rows: 5,
            },
            {
                name: 'supporting_documents',
                label: 'Transfer Documentation',
                type: 'file-upload',
                required: false,
                hint: 'Upload transfer documentation if required',
                accept: '.pdf,.jpg,.jpeg,.png',
                multiple: true,
            },
        ]
    }
};
