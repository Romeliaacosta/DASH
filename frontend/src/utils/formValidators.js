/** This file is to validate the form data after hitting submit.
    This will cross validate fields together.
    It is different from getRules in DynamicForm.jsx which is used to 
    validate fields individually as you fill the form.
    Runs after handleSubmit in newRequest and before LLM validation call 
*/

const ACADEMIC_YEAR_REGEX = /^\d{4}-\d{4}$/;
const STUDENT_ID_REGEX    = /^8\d{7}$/;
const UTEP_EMAIL_REGEX    = /^[^\s@]+@(miners\.utep\.edu|utep\.edu)$/i;
const PHONE_REGEX         = /^\(?\d{3}\)?[\s\-.]?\d{3}[\s\-.]?\d{4}$/; 


///Helpers
     
/**
 * Validates fields shared by appointment, snoa, and stipend (student info).
 */
function validateStudentFields(values, errors) {
    if (values.student_id && !STUDENT_ID_REGEX.test(values.student_id.trim())) {
        errors.push('Student ID must be an 8-digit number starting with 8 (e.g. 80123456).');
    }
    if (values.student_email && !UTEP_EMAIL_REGEX.test(values.student_email.trim())) {
        errors.push('Student email must be a valid UTEP address (e.g. john.doe@miners.utep.edu).');
    }
    if (values.student_phone && !PHONE_REGEX.test(values.student_phone.trim())) {
        errors.push('Student phone must be a valid 10-digit phone number (e.g. 915-747-5000).');
    }
}

/**
 * Validates an academic year string (e.g. "2024-2025").
 * Also checks that the two years are consecutive and the second is one more than the first.
 */
function validateAcademicYear(academicYear, errors) {
    if (!academicYear) return;
    const val = academicYear.trim();
    if (!ACADEMIC_YEAR_REGEX.test(val)) {
        errors.push('Academic Year must be in the format YYYY-YYYY (e.g. 2024-2025).');
        return;
    }
    const [startYear, endYear] = val.split('-').map(Number);
    if (endYear !== startYear + 1) {
        errors.push(`Academic Year is invalid: ${startYear} and ${endYear} are not consecutive years.`);
    }
}


/**
 * Validates a start/end date pair.
 * fieldLabel is used in the error message (e.g. "Travel", "Appointment").
 */
function validateDateRange(startDate, endDate, fieldLabel, errors) {
    if (!startDate || !endDate) return;
    if (new Date(endDate) < new Date(startDate)) {
        errors.push(`${fieldLabel} End Date cannot be before ${fieldLabel} Start Date.`);
    }
}


///Per-form Validators
function validateTravelAuthorization(values, errors) {
    validateDateRange(values.travel_start_date, values.travel_end_date, 'Travel', errors);
}

function validateAppointment(values, errors) {
    validateStudentFields(values, errors);
    validateAcademicYear(values.academic_year, errors);
    validateDateRange(values.start_date, values.end_date, 'Appointment', errors);

    //checks if salary rate is greater than total appointment cost.
    if (values.salary_rate && values.total_amount) {
        if (parseFloat(values.salary_rate) > parseFloat(values.total_amount)) {
            errors.push('Salary Rate cannot exceed Total Appointment Cost.');
        }
    }
}

function validateSnoa(values, errors) {
    validateStudentFields(values, errors);
}

 
function validateStipend(values, errors) {
    validateStudentFields(values, errors);
}

function validateTransfer(values, errors) {
    // from and to accounts must differ
    if (
        values.from_account &&
        values.to_account &&
        values.from_account === values.to_account
    ) {
        errors.push('From Account and To Account cannot be the same.');
    }
 
    // if both sub-accounts are set, they must differ when accounts are the same
    // (already blocked above, but also check sub-accounts independently)
    if (
        values.from_sub_account &&
        values.to_sub_account &&
        values.from_account === values.to_account &&
        values.from_sub_account === values.to_sub_account
    ) {
        errors.push('From Sub-Account and To Sub-Account cannot be the same when transferring within the same account.');
    }
 
    // transfer amount must not exceed from_account balance if available
    if (values.from_account_balance && values.total_amount) {
        if (parseFloat(values.total_amount) > parseFloat(values.from_account_balance)) {
            errors.push('Transfer amount exceeds the available balance in the From Account.');
        }
    }
}


function validatePurchaseOrder(values, errors) {
    const items = values.items_list;
    if (!Array.isArray(items) || items.length === 0) return;
 
    // check each line item has quantity > 0 and unit_price > 0
    items.forEach((item, index) => {
        const lineNum = index + 1;
        if (item.quantity !== undefined && parseFloat(item.quantity) <= 0) {
            errors.push(`Line item ${lineNum}: Quantity must be greater than 0.`);
        }
        if (item.unit_price !== undefined && parseFloat(item.unit_price) <= 0) {
            errors.push(`Line item ${lineNum}: Unit Price must be greater than 0.`);
        }
    });
 
    // computed total vs entered total
    const computed = items.reduce((sum, item) => {
        const qty   = parseFloat(item.quantity)   || 0;
        const price = parseFloat(item.unit_price)  || 0;
        return sum + qty * price;
    }, 0);
 
    if (values.total_amount !== undefined) {
        const entered = parseFloat(values.total_amount);
        const tolerance = 0.02; // allow $0.02 rounding difference
        if (Math.abs(computed - entered) > tolerance) {
            errors.push(
                `Total Amount ($${entered.toFixed(2)}) does not match the sum of line items ($${computed.toFixed(2)}). Please correct the total or the line items.`
            );
        }
    }
}

export function validateFormRules(formTypeId, values) {
    const errors = [];
 
    switch (formTypeId) {
        case 'travel_authorization':    validateTravelAuthorization(values, errors);  break;
        case 'appointment':             validateAppointment(values, errors);          break;
        case 'snoa':                    validateSnoa(values, errors);                 break;
        case 'stipend':                 validateStipend(values, errors);              break;
        case 'transfer':                validateTransfer(values, errors);             break;
        case 'purchase_order':          validatePurchaseOrder(values, errors);        break;
        default: break; //those with no form specifc validation wont go through this but will be validated with LLM
    }
 
    return errors;
}
