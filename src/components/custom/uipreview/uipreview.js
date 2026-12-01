import './uipreview.scss';

// These controls and guards run only inside the preview page and its iframe.
const root = document.querySelector('[data-fls-uipreview]');
const frame = root.querySelector('[data-preview-frame]');
const targetSelect = root.querySelector('[data-preview-target]');
const widthSelect = root.querySelector('[data-preview-width]');
const reloadButton = root.querySelector('[data-preview-reload]');
const controls = root.querySelector('[data-preview-controls]');
const status = root.querySelector('[data-preview-status]');
const eventController = new AbortController();
const eventOptions = { signal: eventController.signal };
const formStates = ['ready', 'loading', 'validation', 'error'];
const operationStates = ['ready', 'loading', 'error'];
const targets = {
    account: { page: 'asettings.html', selector: '[data-account-form="personal-information"]', type: 'form' },
    password: { page: 'asettings.html', selector: '[data-account-form="password"]', type: 'form' },
    login: { page: 'login.html', selector: '[data-login-form]', type: 'form' },
    registration: { page: 'registration.html', selector: '.registration__form', type: 'form' },
    recovery: { page: 'login.html#forgot-password', selector: '[data-login-recovery-form="request"]', type: 'form' },
    reset: { page: 'login.html#reset-password', selector: '[data-login-recovery-form="reset"]', type: 'form' },
    billing: { page: 'billing.html', selector: '[data-billing-form]', type: 'form' },
    contacts: { page: 'contacts.html', selector: '.form-contacts', type: 'form', successDialog: true },
    subscribe: { page: 'contacts.html', selector: '.form-subscribe', type: 'form', successDialog: true },
    card: { page: 'billingaddcard.html', selector: '[data-payment-form]', type: 'form' },
    catalog: { page: 'all_mockups.html', selector: '[data-list-root="catalog"]', type: 'list' },
    devices: { page: 'devices.html', selector: '[data-list-root="catalog"]', type: 'list' },
    collections: { page: 'collections.html', selector: '[data-list-root="catalog"]', type: 'list' },
    search: { page: 'search.html', selector: '[data-list-root="catalog"]', type: 'list' },
    liveSearch: { page: 'search.html', selector: '[data-fls-search]', type: 'list' },
    downloads: { page: 'downloads.html', selector: '[data-list-root="downloads"]', type: 'list' },
    orders: { page: 'orders.html', selector: '[data-list-root="orders"]', type: 'list' },
    modal: { page: 'cartsingle.html', selector: '#cart-remove-dialog', trigger: '[data-cart-remove]', action: 'cart-remove', type: 'modal' },
    coupon: { page: 'cartsinglepromo.html', selector: '#cart-promo-remove-dialog', trigger: '[data-cart-promo-remove]', action: 'coupon-remove', type: 'modal' },
    paymentRemove: { page: 'billingcards.html', selector: '[data-payment-remove-dialog]', trigger: '[data-payment-action="remove"]', action: 'payment-remove', type: 'modal' },
    paymentDefault: { page: 'billingcards.html', selector: '[data-payment-default-dialog]', trigger: '[data-payment-action="default"]', action: 'payment-default', type: 'modal' },
    billingLeave: { page: 'billing.html', selector: '[data-billing-leave-dialog]', trigger: '[data-billing-form] button[type="submit"]', action: 'billing-leave', type: 'modal' },
    logout: { page: 'dashboard.html', selector: '[data-account-logout-dialog]', trigger: '[data-account-logout]', action: 'account-logout', type: 'modal' },
    cart: { page: 'cartsingle.html', selector: '[data-fls-curtsinglesection]', type: 'cart' },
    download: { page: 'downloads.html', selector: '[data-download-state]', type: 'download' },
    result: { page: 'order-received.html', selector: '[data-order-result-state]', type: 'result' },
    verification: { page: 'emailverification.html', selector: '[data-verification-resend-form]', type: 'verification' },
    checkout: { page: 'cartsingle.html', selector: '[data-hosted-checkout]', type: 'payment' },
    payment: { page: 'order-details-pending.html', selector: '[data-hosted-order-pay]', type: 'payment' },
    orderDetails: {
        selector: '[data-fls-orderdetails]',
        type: 'page',
        pages: {
            completed: 'order-details.html',
            processing: 'order-details-processing.html',
            pending: 'order-details-pending.html',
            'on-hold': 'order-details-on-hold.html',
            failed: 'order-details-failed.html',
            refunded: 'order-details-refunded.html',
            cancelled: 'order-details-cancelled.html',
        },
    },
    notFound: { page: '404.html', selector: '[data-fls-pnfsection]', type: 'page' },
};
let selectedState = 'ready';
let isFrameLoading = true;
let frameEvents = null;

function getStates(target) {
    if (target.pages) {
        return Object.keys(target.pages);
    }
    switch (target.type) {
        case 'list':
            return ['ready', 'loading', 'empty', 'error', 'end'];
        case 'download':
            return ['ready', 'loading', 'error', 'unavailable', 'expired', 'limit-reached', 'pending-payment', 'processing', 'refunded', 'cancelled'];
        case 'result':
            return ['paid', 'pending', 'failed'];
        case 'verification':
            return [...operationStates, 'resent'];
        case 'cart':
            return ['ready', 'error'];
        case 'page':
            return ['ready'];
        case 'form':
            return target.successDialog ? [...formStates, 'success'] : formStates;
        default:
            return operationStates;
    }
}

function setControlsDisabled(disabled) {
    controls.querySelectorAll('button').forEach((button) => {
        button.disabled = disabled;
    });
    reloadButton.disabled = disabled;
}

function getPage(target, state) {
    return target.pages ? target.pages[state] : target.page;
}

function loadExample(state) {
    selectedState = state;
    isFrameLoading = true;
    setControlsDisabled(true);
    status.textContent = 'Завантаження прикладу…';
    const destination = new URL(getPage(targets[targetSelect.value], state), window.location.href);
    const current = new URL(frame.contentWindow.location.href);
    if (current.origin === destination.origin && current.pathname === destination.pathname && current.search === destination.search) {
        // A hash-only navigation does not emit iframe load. Reload to initialize
        // the selected recovery view and replay entry animations consistently.
        frame.contentWindow.history.replaceState(null, '', destination.href);
        frame.contentWindow.location.reload();
    } else {
        frame.src = destination.href;
    }
}

function applyFormState(form, state, api, page) {
    api.forms.setBusy(form, state === 'loading');
    api.forms.setFeedback(form, '');
    form.querySelectorAll('input, select, textarea').forEach((field) => {
        api.forms.clearFieldError(field);
    });
    const successDialogSelector = form.dataset.formSuccessDialog;
    const successDialog = successDialogSelector ? page.querySelector(successDialogSelector) : null;
    if (successDialog?.open && state !== 'success') {
        successDialog.close();
    }
    if (state === 'validation') {
        const errors = api.forms.validate(form);
        if (errors === 0) {
            const field = form.querySelector('input:not([type="hidden"]):not([disabled]), textarea:not([disabled])');
            if (field) {
                api.forms.setFieldError(field, 'Please check this value.');
            }
        }
        return form.querySelector('[aria-invalid="true"]') || form;
    }
    if (state === 'error') {
        api.forms.setFeedback(form, 'Something went wrong. Please try again. Your details have been kept.');
    } else if (state === 'resent') {
        api.forms.setFeedback(form, 'A new verification email has been sent. Please check your inbox.', 'success');
    } else if (state === 'success') {
        api.forms.showSuccess(form);
        return null;
    }
    return form.querySelector('button[type="submit"]') || form;
}

function applyState(state) {
    if (isFrameLoading) {
        return;
    }
    const target = targets[targetSelect.value];
    const expectedUrl = new URL(getPage(target, state), window.location.href).href;
    if (frame.contentWindow.location.href !== expectedUrl) {
        loadExample(state);
        return;
    }
    const page = frame.contentDocument;
    const api = frame.contentWindow.RNDRCRAFT;
    const element = page?.querySelector(target.selector);
    if (!api || !element) {
        status.textContent = 'Компонент не знайдено. Перезавантажте приклад.';
        return;
    }
    selectedState = state;
    let scrollTarget = element;
    if (['form', 'verification', 'payment'].includes(target.type)) {
        scrollTarget = applyFormState(element, state, api, page);
    } else if (target.type === 'list') {
        if (targetSelect.value === 'liveSearch' && !page.documentElement.classList.contains('search-open')) {
            page.querySelector('.search-open-btn')?.click();
        }
        api.lists.get(element).setState(state);
        const feedback = element.querySelector('[data-list-feedback]');
        if (feedback && !feedback.hidden) {
            scrollTarget = feedback;
        } else if (state === 'end') {
            scrollTarget = element.querySelector('[data-list-end]');
        }
    } else if (target.type === 'modal') {
        const trigger = page.querySelector(target.trigger);
        if (trigger?.closest('.dashboard-nav__panel')?.inert) {
            page.querySelector('[data-dashboard-menu-toggle]')?.click();
        }
        const controller = api.modals.get(element);
        controller.open(trigger, { action: target.action });
        controller.setBusy(state === 'loading');
        controller.setFeedback(state === 'error' ? 'This action could not be completed. Please try again.' : '');
        scrollTarget = null;
    } else if (target.type === 'cart') {
        api.cart.setFeedback(element, state === 'error' ? 'Your cart could not be updated. The items and totals have been kept. Please try again.' : '');
        scrollTarget = element.querySelector('[data-cart-feedback]');
    } else if (target.type === 'download') {
        api.downloads.setState(element, state);
        scrollTarget = element.closest('article');
    } else if (target.type === 'result') {
        api.orderResults.setState(element, state);
        scrollTarget = element.querySelector(`[data-order-result="${state}"]`);
    }
    scrollTarget?.scrollIntoView({ block: 'center' });
    controls.querySelectorAll('button').forEach((button) => {
        button.setAttribute('aria-pressed', String(button.dataset.state === state));
    });
    const retryHint = target.type === 'list' ? ' Retry у прикладі повертає список у ready.' : '';
    status.textContent = `${targetSelect.selectedOptions[0].textContent} → ${state}.${retryHint}`;
}

function renderControls() {
    controls.replaceChildren();
    getStates(targets[targetSelect.value]).forEach((state) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = state;
        button.dataset.state = state;
        button.disabled = isFrameLoading;
        controls.append(button);
    });
}

function initializeFrame() {
    frameEvents?.abort();
    // Use the iframe realm so its document accepts this AbortSignal.
    frameEvents = new frame.contentWindow.AbortController();
    const options = { signal: frameEvents.signal };
    const page = frame.contentDocument;
    page.addEventListener('submit', (event) => event.preventDefault(), { ...options, capture: true });
    page.addEventListener('rndrcraft:confirm', (event) => {
        event.preventDefault();
        event.detail.controller.setFeedback('Preview only. No changes were made.', 'info');
    }, options);
    page.addEventListener('rndrcraft:retry', () => applyState('ready'), options);
    isFrameLoading = false;
    setControlsDisabled(false);
    applyState(selectedState);
}

controls.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-state]');
    if (button && !button.disabled) {
        applyState(button.dataset.state);
    }
}, eventOptions);
frame.addEventListener('load', initializeFrame, eventOptions);
targetSelect.addEventListener('change', () => {
    renderControls();
    loadExample(getStates(targets[targetSelect.value])[0]);
}, eventOptions);
widthSelect.addEventListener('change', () => {
    const widths = { compact: 320, mobile: 375, tablet: 768 };
    const width = widths[widthSelect.value];
    if (width) {
        frame.style.setProperty('--preview-width', `${width}px`);
    } else {
        frame.style.removeProperty('--preview-width');
    }
}, eventOptions);
reloadButton.addEventListener('click', () => loadExample(selectedState), eventOptions);
renderControls();
setControlsDisabled(true);
if (frame.contentDocument?.readyState === 'complete' && frame.contentWindow.RNDRCRAFT) {
    initializeFrame();
}
if (import.meta.hot) {
    import.meta.hot.dispose(() => {
        eventController.abort();
        frameEvents?.abort();
    });
}
