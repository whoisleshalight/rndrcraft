import { gotoBlock, FLS } from '@js/common/functions.js';
import { formValidate } from '../_functions.js';

import './form.scss';

function handleFormSent(form) {
    document.dispatchEvent(new CustomEvent('formSent', { detail: { form } }));
    formValidate.formClean(form);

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

    if (form.hasAttribute('data-ui-preview-form')) {
        event.preventDefault();
        return;
    }

    if (form.dataset.flsForm !== 'ajax' && form.dataset.flsForm !== 'dev') {
        return;
    }

    event.preventDefault();

    if (form.dataset.flsForm === 'dev') {
        handleFormSent(form);
        return;
    }

    const submitControls = Array.from(form.querySelectorAll(
        'button:not([type]), button[type="submit"], input[type="submit"]',
    )).map((control) => ({ control, wasDisabled: control.disabled }));

    form.classList.add('--sending');
    form.setAttribute('aria-busy', 'true');
    const formData = new FormData(form);
    submitControls.forEach(({ control }) => {
        control.disabled = true;
    });

    try {
        const response = await fetch(form.action, {
            method: form.method.toUpperCase(),
            body: formData,
        });

        if (!response.ok) {
            throw new Error(`Form request failed with status ${response.status}.`);
        }

        const result = await response.json();

        if (result && typeof result === 'object' && result.success === false) {
            throw new Error('The server did not accept the form.');
        }

        handleFormSent(form);
    } catch (error) {
        console.error('Form submission failed.', error);
    } finally {
        form.classList.remove('--sending');
        form.removeAttribute('aria-busy');
        submitControls.forEach(({ control, wasDisabled }) => {
            control.disabled = wasDisabled;
        });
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

function initializeForms() {
    document.querySelectorAll('form[data-fls-form]').forEach((form) => {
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
    window.addEventListener('load', initializeForms, { once: true, signal: documentController.signal });
}

if (import.meta.hot) {
    import.meta.hot.dispose(() => {
        documentController.abort();
        formControllers.forEach((controller) => controller.abort());
    });
}
