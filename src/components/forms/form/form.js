import { gotoBlock, FLS } from '@js/common/functions.js';
import { formValidate } from '../_functions.js';
import { createConfirmationModal } from '../../custom/confirmationmodal/confirmationmodal.js';

import './form.scss';

const busyForms = new WeakMap();

export function setFormBusy(form, isBusy) {
    if (isBusy && !busyForms.has(form)) {
        const controls = Array.from(form.querySelectorAll(
            'button:not([type]), button[type="submit"], input[type="submit"], input[type="image"]',
        )).map((control) => ({ control, wasDisabled: control.disabled }));
        busyForms.set(form, {
            controls,
            previousBusy: form.getAttribute('aria-busy'),
            wasSending: form.classList.contains('--sending'),
        });
        form.classList.add('--sending');
        form.setAttribute('aria-busy', 'true');
        controls.forEach(({ control }) => {
            control.disabled = true;
        });
    } else if (!isBusy && busyForms.has(form)) {
        const { controls, previousBusy, wasSending } = busyForms.get(form);
        form.classList.toggle('--sending', wasSending);
        if (previousBusy === null) {
            form.removeAttribute('aria-busy');
        } else {
            form.setAttribute('aria-busy', previousBusy);
        }
        controls.forEach(({ control, wasDisabled }) => {
            control.disabled = wasDisabled;
        });
        busyForms.delete(form);
    }
}

export function setFormFeedback(form, message = '', state = 'error') {
    let feedback = form.querySelector('[data-form-feedback], [data-billing-notices], [data-account-form-feedback], [data-login-feedback]');
    if (!feedback) {
        feedback = document.createElement('p');
        feedback.dataset.formFeedback = '';
        feedback.className = 'form__status';
        const container = form.querySelector('.accountForm__body') || form;
        container.append(feedback);
    }
    feedback.textContent = message;
    feedback.dataset.state = state;
    feedback.classList.toggle('form__status--error', state === 'error');
    feedback.setAttribute('role', state === 'error' ? 'alert' : 'status');
    feedback.hidden = !message;
}

export function showFormSuccess(form) {
    const dialogId = form.dataset.formSuccessDialog?.replace(/^#/, '');
    const dialog = dialogId ? document.getElementById(dialogId) : null;

    if (dialog instanceof HTMLDialogElement) {
        setFormFeedback(form);
        const trigger = form.contains(document.activeElement)
            ? document.activeElement
            : form.querySelector('button[type="submit"], button:not([type]), input[type="submit"]');
        return createConfirmationModal(dialog).open(trigger);
    }

    setFormFeedback(form, form.dataset.flsFormSuccessMessage || 'Your form has been submitted.', 'success');
    return false;
}

function handleFormSent(form) {
    document.dispatchEvent(new CustomEvent('formSent', { detail: { form } }));
    if (!form.hasAttribute('data-fls-form-keep-values')) {
        formValidate.formClean(form);
    }
    showFormSuccess(form);

    if (window.flsPopup && form.dataset.flsFormPopup) {
        window.flsPopup.open(form.dataset.flsFormPopup);
    }

    FLS('_FLS_FORM_SEND');
}

async function handleFormSubmit(event, form) {
    if (form.classList.contains('--sending')) {
        event.preventDefault();
        return;
    }

    const errorCount = formValidate.getErrors(form);

    if (errorCount > 0) {
        event.preventDefault();
        formValidate.focusFirstError(form);

        if (form.hasAttribute('data-fls-form-gotoerr')) {
            gotoBlock(form.dataset.flsFormGotoerr || '.--form-error');
        }

        return;
    }

    if (form.hasAttribute('data-ui-preview-form') || form.dataset.flsForm === 'dev') {
        event.preventDefault();
        setFormFeedback(form, 'This form is not connected yet. No data was sent.');
        return;
    }

    if (form.dataset.flsForm !== 'ajax') {
        return;
    }

    event.preventDefault();

    const formData = new FormData(form);
    setFormFeedback(form);
    setFormBusy(form, true);

    try {
        if (!form.getAttribute('action') || form.getAttribute('action') === '#') {
            throw new Error('A form endpoint has not been configured.');
        }
        const response = await fetch(form.action, {
            method: form.method.toUpperCase(),
            body: formData,
            credentials: 'same-origin',
            headers: { Accept: 'application/json' },
        });

        if (!response.ok) {
            throw new Error(`Form request failed with status ${response.status}.`);
        }

        const result = await response.json();

        if (!result || typeof result !== 'object' || result.success !== true) {
            throw new Error('The server did not accept the form.');
        }

        handleFormSent(form);
    } catch (error) {
        setFormFeedback(form, form.dataset.flsFormErrorMessage || 'We could not submit your form. Please try again.');
        form.dispatchEvent(new CustomEvent('rndrcraft:form-error', { bubbles: true }));
        console.error('Form submission failed.', error);
    } finally {
        setFormBusy(form, false);
    }
}

function getValidationField(target) {
    if (target instanceof Element) {
        const select = target.closest('.select')?.querySelector('select[data-fls-select]');

        if (select) {
            return select;
        }
    }

    if (
        target instanceof HTMLInputElement
        || target instanceof HTMLTextAreaElement
        || target instanceof HTMLSelectElement
    ) {
        return target;
    }

    return null;
}

function shouldValidateField(field) {
    return field && !field.matches(':disabled') && field.type !== 'hidden';
}

const formControllers = new Map();
const documentController = new AbortController();

export function initializeForms(root = document) {
    formControllers.forEach((controller, form) => {
        if (!form.isConnected) {
            controller.abort();
            formControllers.delete(form);
        }
    });
    const forms = Array.from(root.querySelectorAll('form[data-fls-form]'));
    if (root instanceof HTMLFormElement && root.matches('[data-fls-form]')) {
        forms.unshift(root);
    }
    forms.forEach((form) => {
        if (formControllers.has(form)) {
            return;
        }

        const controller = new AbortController();
        const eventOptions = { signal: controller.signal };
        formControllers.set(form, controller);

        if (!form.hasAttribute('data-fls-form-novalidate')) {
            form.noValidate = true;
        }

        form.addEventListener('submit', (event) => {
            handleFormSubmit(event, form);
        }, { ...eventOptions, capture: true });

        form.addEventListener('reset', () => {
            // The native reset event owns cleanup; it must not trigger another reset.
            formValidate.formClean(form, false);
        }, eventOptions);

        form.addEventListener('focusin', ({ target }) => {
            const field = getValidationField(target);

            if (!field) {
                return;
            }
            if (!field.hasAttribute('data-fls-form-nofocus')) {
                field.classList.add('--form-focus');
                field.parentElement.classList.add('--form-focus');
            }

            if (shouldValidateField(field)) {
                formValidate.validateInput(field);
            } else {
                formValidate.removeError(field);
            }
        }, eventOptions);

        form.addEventListener('focusout', ({ target, relatedTarget }) => {
            const field = getValidationField(target);

            if (!field) {
                return;
            }

            if (field instanceof HTMLSelectElement && field.parentElement.contains(relatedTarget)) {
                return;
            }

            field.classList.remove('--form-focus');
            field.parentElement.classList.remove('--form-focus');

            if (shouldValidateField(field)) {
                formValidate.validateInput(field);
            }
        }, eventOptions);

        const handleFieldChange = ({ target }) => {
            const field = getValidationField(target);

            if (shouldValidateField(field)) {
                formValidate.validateInput(field);
            }

            if (field?.name && field.form) {
                field.form.querySelectorAll('[data-fls-form-match], [data-account-match]').forEach((matchingField) => {
                    if (
                        (matchingField.dataset.flsFormMatch || matchingField.dataset.accountMatch) === field.name
                        && shouldValidateField(matchingField)
                        && (matchingField.value || matchingField.hasAttribute('aria-invalid'))
                    ) {
                        formValidate.validateInput(matchingField);
                    }
                });
            }

            form.querySelectorAll('[aria-invalid="true"]:disabled').forEach((disabledField) => {
                formValidate.removeError(disabledField);
                formValidate.removeSuccess(disabledField);
            });
        };

        form.addEventListener('input', handleFieldChange, eventOptions);
        form.addEventListener('change', handleFieldChange, eventOptions);
    });
}

document.addEventListener('selectCallback', ({ detail }) => {
    const field = detail.select;

    if (field.form?.hasAttribute('data-fls-form') && shouldValidateField(field)) {
        formValidate.validateInput(field);
    }
}, { signal: documentController.signal });

if (document.readyState === 'complete') {
    initializeForms();
} else {
    window.addEventListener('load', () => initializeForms(), { once: true, signal: documentController.signal });
}

if (import.meta.hot) {
    import.meta.hot.dispose(() => {
        documentController.abort();
        formControllers.forEach((controller) => controller.abort());
    });
}
