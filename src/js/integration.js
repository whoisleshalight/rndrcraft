import { createConfirmationModal } from '../components/custom/confirmationmodal/confirmationmodal.js';
import { formValidate } from '../components/forms/_functions.js';
import { initializeForms, setFormBusy, setFormFeedback, showFormSuccess } from '../components/forms/form/form.js';
import { getListController, setNotice, setDownloadState, setOrderResult } from '../components/custom/uistates/uistates.js';

const billingControllers = new WeakMap();

export function registerBillingController(form, controller) {
    billingControllers.set(form, controller);
    return () => billingControllers.delete(form);
}

// This browser API is the stable integration surface; compiled chunk exports are private.
window.RNDRCRAFT = {
    version: '1.0.0',
    modals: {
        get(dialog) {
            if (!(dialog instanceof HTMLDialogElement)) {
                return null;
            }
            return createConfirmationModal(dialog);
        },
    },
    forms: {
        init: initializeForms,
        validate: (form) => formValidate.getErrors(form),
        focusFirstError: (form) => formValidate.focusFirstError(form),
        setFieldError(field, message) {
            formValidate.removeSuccess(field);
            formValidate.addError(field, message);
        },
        clearFieldError: (field) => formValidate.removeError(field),
        setBusy: setFormBusy,
        setFeedback: setFormFeedback,
        showSuccess: showFormSuccess,
    },
    billing: {
        get: (form) => billingControllers.get(form) || null,
    },
    lists: { get: getListController },
    cart: {
        setFeedback: (root, message = '', state = 'error') => setNotice(root?.querySelector('[data-cart-feedback]'), message, state),
    },
    downloads: { setState: setDownloadState },
    orderResults: { setState: setOrderResult },
};

function announceReady() {
    document.querySelectorAll('[data-list-root]').forEach(getListController);
    document.querySelectorAll('[data-download-state]').forEach((button) => {
        setDownloadState(button, button.dataset.downloadState, button.dataset.downloadReason || '');
    });
    document.querySelectorAll('[data-order-result-state]').forEach((root) => {
        setOrderResult(root, root.dataset.orderResultState);
    });
    document.dispatchEvent(new CustomEvent('rndrcraft:ready', { detail: window.RNDRCRAFT }));
}

if (document.readyState === 'complete') {
    queueMicrotask(announceReady);
} else {
    window.addEventListener('load', announceReady, { once: true });
}
