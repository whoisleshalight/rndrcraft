// Підключення функціоналу "Чортоги Фрілансера"
import { FLS } from "@js/common/functions.js"

// Валідація форм
export let formValidate = {
	getFields(form) {
		return Array.from(form.querySelectorAll('input, textarea, select')).filter((field) => {
			if (field.matches(':disabled') || field.type === 'hidden' || field.parentElement.closest('[inert], [hidden]')) {
				return false;
			}

			if (field.tagName === 'SELECT') {
				return field.parentElement.offsetParent !== null;
			}

			return field.offsetParent !== null;
		});
	},
	getErrors(form) {
		FLS('_FLS_FORM_VALIDATE');
		return this.getFields(form).reduce((errorCount, field) => errorCount + this.validateInput(field), 0);
	},
	getErrorMessage(field) {
		const defaultMessage = field.type === 'email' ? 'Enter a valid email address.' : 'This field is required.';
		const requiredMessage = field.dataset.flsFormErrtext || defaultMessage;
		const value = field.inputmask ? field.inputmask.unmaskedvalue() : field.value;

		if (field.matches(':disabled')) {
			return '';
		}

		if (field.type === 'checkbox') {
			return field.required && !field.checked ? requiredMessage : '';
		}

		if (field.type === 'radio') {
			const group = Array.from(field.form.querySelectorAll('input[type="radio"]'));
			const isChecked = group.some((radio) => radio.name === field.name && radio.checked);
			return field.required && !isChecked ? requiredMessage : '';
		}

		if (!value.trim()) {
			return field.required ? requiredMessage : '';
		}

		if (field.type === 'email' && this.emailTest(field)) {
			return field.dataset.flsFormErrtext || 'Enter a valid email address.';
		}

		if (field.inputmask && !field.inputmask.isComplete()) {
			return 'Complete this field.';
		}

		if (field.minLength > 0 && value.length < field.minLength) {
			return field.dataset.flsFormLengthErrtext || `Use at least ${field.minLength} characters.`;
		}

		if (field.validity.patternMismatch || field.validity.typeMismatch || field.validity.badInput) {
			return field.dataset.flsFormErrtext || 'Enter a valid value.';
		}

		const matchingName = field.dataset.flsFormMatch || field.dataset.accountMatch;
		const matchingField = matchingName ? field.form.elements.namedItem(matchingName) : null;

		if (matchingName && (!matchingField || value !== matchingField.value)) {
			return field.dataset.flsFormMatchErrtext || 'Passwords do not match.';
		}

		return '';
	},
	validateInput(field) {
		if (field.type === 'email') {
			field.value = field.value.trim();
		}

		const errorMessage = this.getErrorMessage(field);

		if (errorMessage) {
			this.addError(field, errorMessage);
			this.removeSuccess(field);
			return 1;
		}

		this.removeError(field);
		this.addSuccess(field);
		return 0;
	},
	focusFirstError(form) {
		const field = this.getFields(form).find((input) => input.getAttribute('aria-invalid') === 'true');

		if (!field) {
			return;
		}

		const focusTarget = field.tagName === 'SELECT' && field.hidden
			? field.parentElement.querySelector('.select__input, .select__title')
			: field;
		focusTarget?.focus();
	},
	addError(formRequiredItem, errorMessage = formRequiredItem.dataset.flsFormErrtext) {
		formRequiredItem.classList.add('--form-error');
		formRequiredItem.parentElement.classList.add('--form-error');
		formRequiredItem.setAttribute('aria-invalid', 'true');
		if (formRequiredItem.tagName === 'SELECT') {
			formRequiredItem.parentElement.querySelectorAll('.select__input, .select__title').forEach((control) => control.setAttribute('aria-invalid', 'true'));
		}
		let inputError = formRequiredItem.parentElement.querySelector('[data-fls-form-error]');
		if (errorMessage) {
			if (!inputError) {
				inputError = document.createElement('div');
				inputError.setAttribute('data-fls-form-error', '');
				inputError.className = 'form__error';
				inputError.setAttribute('role', 'alert');
				formRequiredItem.parentElement.append(inputError);
			}
			inputError.textContent = errorMessage;
			const fieldId = formRequiredItem.id || (formRequiredItem.tagName === 'SELECT' ? formRequiredItem.parentElement.id : '');
			if (fieldId) {
				inputError.id = `${fieldId}-error`;
				const describedBy = new Set((formRequiredItem.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean));
				describedBy.add(inputError.id);
				formRequiredItem.setAttribute('aria-describedby', Array.from(describedBy).join(' '));
				if (formRequiredItem.tagName === 'SELECT') {
					formRequiredItem.parentElement.querySelectorAll('.select__input, .select__title').forEach((control) => control.setAttribute('aria-describedby', Array.from(describedBy).join(' ')));
				}
			}
		}
	},
	removeError(formRequiredItem) {
		formRequiredItem.classList.remove('--form-error');
		formRequiredItem.parentElement.classList.remove('--form-error');
		formRequiredItem.removeAttribute('aria-invalid');
		if (formRequiredItem.tagName === 'SELECT') {
			formRequiredItem.parentElement.querySelectorAll('.select__input, .select__title').forEach((control) => control.removeAttribute('aria-invalid'));
		}
		const inputError = formRequiredItem.parentElement.querySelector('[data-fls-form-error]');
		if (inputError) {
			const describedBy = (formRequiredItem.getAttribute('aria-describedby') || '')
				.split(/\s+/)
				.filter((descriptionId) => descriptionId && descriptionId !== inputError.id);
			if (describedBy.length) {
				formRequiredItem.setAttribute('aria-describedby', describedBy.join(' '));
			} else {
				formRequiredItem.removeAttribute('aria-describedby');
			}
			if (formRequiredItem.tagName === 'SELECT') {
				formRequiredItem.parentElement.querySelectorAll('.select__input, .select__title').forEach((control) => {
					if (describedBy.length) {
						control.setAttribute('aria-describedby', describedBy.join(' '));
					} else {
						control.removeAttribute('aria-describedby');
					}
				});
			}
			inputError.remove();
		}
	},
	addSuccess(formRequiredItem) {
		formRequiredItem.classList.add('--form-success');
		formRequiredItem.parentElement.classList.add('--form-success');
	},
	removeSuccess(formRequiredItem) {
		formRequiredItem.classList.remove('--form-success');
		formRequiredItem.parentElement.classList.remove('--form-success');
	},
	formClean(form, shouldReset = true) {
		if (shouldReset) {
			form.reset();
			return;
		}

		queueMicrotask(() => {
			let inputs = form.querySelectorAll('input,textarea,select');
			for (let index = 0; index < inputs.length; index++) {
				const el = inputs[index];
				el.parentElement.classList.remove('--form-focus');
				el.classList.remove('--form-focus');
				formValidate.removeError(el);
				formValidate.removeSuccess(el);
			}
			if (window['flsSelect']) {
				let selects = form.querySelectorAll('select[data-fls-select]')
				if (selects.length) {
					selects.forEach(select => {
						window['flsSelect'].selectBuild(select)
					})
				}
			}
		})
	},
	emailTest(formRequiredItem) {
		return !formRequiredItem.validity.valid || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formRequiredItem.value);
	}
}
