import './uipreview.scss';

// Preview controls live only on this page. They never submit the embedded forms.
const root = document.querySelector('[data-fls-uipreview]');
const frame = root.querySelector('[data-preview-frame]');
const targetSelect = root.querySelector('[data-preview-target]');
const widthSelect = root.querySelector('[data-preview-width]');
const controls = root.querySelector('[data-preview-controls]');
const status = root.querySelector('[data-preview-status]');
const formStates = ['ready', 'loading', 'error'];
const listStates = ['ready', 'loading', 'empty', 'error', 'end'];
const targets = {
    account: { page: 'asettings.html', selector: '[data-fls-accountform]', type: 'form' },
    billing: { page: 'billing.html', selector: '[data-billing-form]', type: 'form' },
    subscribe: { page: 'contacts.html', selector: '.form-subscribe', type: 'form' },
    card: { page: 'billingaddcard.html', selector: '[data-payment-form]', type: 'form' },
    catalog: { page: 'all_mockups.html', selector: '[data-list-root="catalog"]', type: 'list' },
    devices: { page: 'devices.html', selector: '[data-list-root="catalog"]', type: 'list' },
    collections: { page: 'collections.html', selector: '[data-list-root="catalog"]', type: 'list' },
    search: { page: 'search.html', selector: '[data-list-root="catalog"]', type: 'list' },
    liveSearch: { page: 'search.html', selector: '[data-fls-search]', type: 'list' },
    downloads: { page: 'downloads.html', selector: '[data-list-root="downloads"]', type: 'list' },
    orders: { page: 'orders.html', selector: '[data-list-root="orders"]', type: 'list' },
    modal: { page: 'cartsingle.html', selector: '#cart-remove-dialog', type: 'modal' },
    cart: { page: 'cartsingle.html', selector: '[data-fls-curtsinglesection]', type: 'cart' },
    download: { page: 'downloads.html', selector: '[data-download-state]', type: 'download' },
    result: { page: 'order-received.html', selector: '[data-order-result-state]', type: 'result' },
    verification: { page: 'emailverification.html', selector: '[data-verification-resend-form]', type: 'verification' },
    checkout: { page: 'cartsingle.html', selector: '[data-hosted-checkout]', type: 'form' },
    payment: { page: 'order-details-pending.html', selector: '[data-hosted-order-pay]', type: 'form' },
};

function getStates(type) {
    if (type === 'list') {
        return listStates;
    }
    if (type === 'download') {
        return ['ready', 'loading', 'error', 'unavailable', 'expired', 'limit-reached', 'pending-payment', 'processing', 'refunded', 'cancelled'];
    }
    if (type === 'result') {
        return ['paid', 'pending', 'failed'];
    }
    if (type === 'verification') {
        return [...formStates, 'resent'];
    }
    if (type === 'cart') {
        return ['ready', 'error'];
    }
    return formStates;
}

function applyState(state) {
    const target = targets[targetSelect.value];
    const page = frame.contentDocument;
    const api = frame.contentWindow.RNDRCRAFT;
    const element = page?.querySelector(target.selector);
    if (!api || !element) {
        status.textContent = 'Приклад ще завантажується.';
        return;
    }
    let scrollTarget = element;
    if (target.type === 'form' || target.type === 'verification') {
        api.forms.setBusy(element, state === 'loading');
        api.forms.setFeedback(element, '');
        if (state === 'error') {
            api.forms.setFeedback(element, 'Something went wrong. Please try again. Your details have been kept.');
        } else if (state === 'resent') {
            api.forms.setFeedback(element, 'A new verification email has been sent. Please check your inbox.', 'success');
        }
        scrollTarget = element.querySelector('button[type="submit"]');
    } else if (target.type === 'list') {
        if (targetSelect.value === 'liveSearch' && !page.documentElement.classList.contains('search-open')) {
            page.querySelector('.search-open-btn')?.click();
        }
        api.lists.get(element).setState(state);
        if (state === 'empty' || state === 'error') {
            scrollTarget = element.querySelector('[data-list-feedback]');
        } else if (state === 'end') {
            scrollTarget = element.querySelector('[data-list-end]');
        }
    } else if (target.type === 'modal') {
        const controller = api.modals.get(element);
        controller.open(page.querySelector('[data-cart-remove]'));
        controller.setBusy(state === 'loading');
        controller.setFeedback(state === 'error' ? 'This item could not be removed. Please try again.' : '');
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
    status.textContent = `${targetSelect.selectedOptions[0].textContent} → ${state}. Retry у прикладі повертає список у ready.`;
}

function renderControls() {
    controls.replaceChildren();
    getStates(targets[targetSelect.value].type).forEach((state) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = state;
        button.dataset.state = state;
        button.addEventListener('click', () => applyState(state));
        controls.append(button);
    });
}

frame.addEventListener('load', () => {
    frame.contentDocument.addEventListener('rndrcraft:retry', () => applyState('ready'));
    const initialState = getStates(targets[targetSelect.value].type)[0];
    applyState(initialState);
});
targetSelect.addEventListener('change', () => {
    renderControls();
    status.textContent = 'Завантаження прикладу…';
    frame.src = targets[targetSelect.value].page;
});
widthSelect.addEventListener('change', () => {
    frame.toggleAttribute('data-mobile', widthSelect.value === 'mobile');
});
renderControls();
if (frame.contentDocument?.readyState === 'complete' && frame.contentWindow.RNDRCRAFT) {
    applyState('ready');
}
