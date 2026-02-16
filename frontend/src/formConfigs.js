//This file contains the configuration of each form. Used by DynamicForm
//to render the form fields and validate the data.

export const FORM_CONFIGS = {
    travel_authorization: {
        id: 'travel_authorization',
        label: 'Travel Authorization',
        apiEndpoint: 'travel-authorization-request',
        fields: [
            {
                name: 'destinaton',
                label: 'Destination',
                type: 'text',
                required: true,
                placeholder: 'e.g. New York, NY',
                validation: {
                    required: true,
                    pattern: /^[a-zA-Z]+$/,
                    message: 'Destination must be a valid city name',
                }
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
                    type: 'text',
                    required: true,
                    placeholder: 'e.g. Grant #1234',
                },
                {
                    name: 'flight_selection',
                    label: 'Flight Selection',
                    type: 'text',
                    required: true,
                    placeholder: 'American Airlines Flight 1234 ',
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
                }
            ]
    },
    reimbursement_travel: {
        id: 'reimbursement_travel',
        label: 'Reimbursement - Travel',
        apiEndpoint: 'reimbursement-travel-request',
        fields: [
            {
                name: 'travel_authorization_reference',
                label: 'Travel Authorization Reference',
                type: 'text',
                required: true,
                placeholder: 'e.g. TA-123456',
            },
            {
                name: 'exepense_description',
                label: 'Expense Description',
                type: 'text',
                required: true,
                placeholder: 'e.g. Flight to New York, NY',
            },
            {
                name: 'funding_source',
                label: 'Funding Source (if different from Travel Authorization)',
                type: 'text',
                required: false,
                placeholder: 'e.g. Grant #1234',
            }
        ]
    }
};