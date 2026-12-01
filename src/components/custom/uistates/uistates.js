import './uistates.scss';

const listControllers = new WeakMap();
const validListStates = new Set(['ready', 'loading', 'empty', 'error', 'end']);
const downloadStates = {
    ready: {
        label: 'Download',
        disabled: false,
        message: '',
    },
    loading: {
        label: 'Preparing…',
        disabled: true,
        message: 'Your file is being prepared. This may take a moment.',
    },
    error: {
        label: 'Try again',
        disabled: false,
        message: 'We could not prepare your file. Please try again.',
    },
    unavailable: {
        label: 'Unavailable',
        disabled: true,
        message: 'This file is temporarily unavailable. Please contact support if you need help.',
    },
    expired: {
        label: 'Access expired',
        disabled: true,
        message: 'Your download access has expired. Please contact support to request access.',
    },
    'limit-reached': {
        label: 'Limit reached',
        disabled: true,
        message: 'Your download limit has been reached. Please contact support if you need more downloads.',
    },
    'pending-payment': {
        label: 'Payment pending',
        disabled: true,
        message: 'Complete payment for your order to unlock this download.',
    },
    processing: {
        label: 'Processing',
        disabled: true,
        message: 'Your payment is confirmed. This file will be available when your order is ready.',
    },
    refunded: {
        label: 'Refunded',
        disabled: true,
        message: 'Access to this file was removed after the order was refunded.',
    },
    cancelled: {
        label: 'Cancelled',
        disabled: true,
        message: 'This order was cancelled. Download access is not available.',
    },
};

export function setNotice(element, message = '', state = 'error') {
    if (!element) {
        return false;
    }
    element.textContent = message;
    element.dataset.state = state;
    element.setAttribute('role', state === 'error' ? 'alert' : 'status');
    element.hidden = !message;
    return true;
}

export function getListController(root) {
    if (!(root instanceof HTMLElement) || !root.matches('[data-list-root]')) {
        return null;
    }
    if (listControllers.has(root)) {
        return listControllers.get(root);
    }

    const feedback = root.querySelector('[data-list-feedback]');
    const title = feedback?.querySelector('[data-list-title]');
    const message = feedback?.querySelector('[data-list-message]');
    const retry = feedback?.querySelector('[data-list-retry]');
    const end = root.querySelector('[data-list-end]');
    const content = Array.from(root.querySelectorAll('[data-list-content]'));
    const moreControls = Array.from(root.querySelectorAll('[data-list-more], [data-account-load-more]'));
    let currentState = 'ready';

    function setState(state, options = {}) {
        if (!validListStates.has(state)) {
            return false;
        }
        currentState = state;
        const isLoading = state === 'loading';
        const isEmpty = state === 'empty';
        const isError = state === 'error';
        const hasOverlay = root.matches('[data-fls-catalogloader], [data-fls-search]');

        if ((isLoading || isEmpty) && content.some((element) => element.contains(document.activeElement))) {
            root.tabIndex = -1;
            root.focus({ preventScroll: true });
        }

        root.dataset.listState = state;
        root.setAttribute('aria-busy', String(isLoading));
        if (root.hasAttribute('data-fls-catalogloader')) {
            root.classList.toggle('--loading', isLoading);
        }
        if (root.hasAttribute('data-fls-search')) {
            root.classList.toggle('_search-load', isLoading);
        }
        content.forEach((element) => {
            element.hidden = isEmpty;
            element.inert = isLoading;
        });
        moreControls.forEach((control) => {
            control.hidden = isEmpty || state === 'end';
            if (control instanceof HTMLButtonElement) {
                control.disabled = isLoading;
            }
            control.setAttribute('aria-disabled', String(isLoading));
        });
        root.querySelectorAll('[data-list-summary], [data-list-pagination]').forEach((element) => {
            element.hidden = isEmpty;
        });

        if (feedback) {
            feedback.hidden = !(isEmpty || isError || (isLoading && !hasOverlay));
            feedback.dataset.state = state;
            feedback.setAttribute('role', isError ? 'alert' : 'status');
        }
        let defaultTitle = root.dataset.listEmptyTitle || 'No results found';
        let defaultMessage = root.dataset.listEmptyMessage || 'Try a different search or change your filters.';
        if (isError) {
            defaultTitle = 'Something went wrong';
            defaultMessage = 'We could not update this list. Your previous results are still here. Please try again.';
        } else if (isLoading) {
            defaultTitle = 'Loading your results';
            defaultMessage = 'Just a moment. Your results are on their way.';
        }
        if (title) {
            title.textContent = options.title || defaultTitle;
        }
        if (message) {
            message.textContent = options.message || defaultMessage;
        }
        if (retry) {
            retry.hidden = !isError;
        }
        if (end) {
            end.hidden = state !== 'end';
            end.textContent = options.endMessage || "You're all caught up. You've reached the end of this list.";
        }
        return true;
    }

    const eventController = new AbortController();
    retry?.addEventListener('click', () => {
        root.dispatchEvent(new CustomEvent('rndrcraft:retry', {
            bubbles: true,
            detail: { root, state: currentState },
        }));
    }, { signal: eventController.signal });

    const controller = {
        setState,
        getState: () => currentState,
        destroy() {
            setState('ready');
            eventController.abort();
            listControllers.delete(root);
        },
    };
    listControllers.set(root, controller);
    setState(root.dataset.listState || 'ready');
    return controller;
}

export function setDownloadState(button, state, reason = '') {
    if (!(button instanceof HTMLButtonElement) || !Object.hasOwn(downloadStates, state)) {
        return false;
    }
    const label = button.querySelector('[data-download-label]');
    const feedback = button.closest('[data-fls-purchaseproduct]')?.querySelector('[data-download-feedback]');
    button.dataset.downloadState = state;
    const options = downloadStates[state];
    button.disabled = options.disabled;
    button.toggleAttribute('data-download-action', !options.disabled);
    button.setAttribute('aria-busy', String(state === 'loading'));
    if (label) {
        label.textContent = options.label;
    }
    const productTitle = button.closest('[data-fls-purchaseproduct]')?.querySelector('.purchaseProduct__title')?.textContent.trim();
    const feedbackMessage = state === 'ready' ? '' : reason || options.message;
    const accessibleLabel = [options.label, productTitle, feedbackMessage].filter(Boolean).join(': ');
    button.setAttribute('aria-label', accessibleLabel);
    button.title = feedbackMessage || options.label;
    const feedbackState = state === 'error' ? 'error' : 'info';
    setNotice(feedback, feedbackMessage, feedbackState);
    feedback?.toggleAttribute('data-download-visible', Boolean(feedbackMessage));
    return true;
}

export function setOrderResult(root, state) {
    if (!(root instanceof HTMLElement) || !['paid', 'pending', 'failed'].includes(state)) {
        return false;
    }
    root.dataset.orderResultState = state;
    root.querySelectorAll('[data-order-result]').forEach((panel) => {
        panel.hidden = panel.dataset.orderResult !== state;
    });
    return true;
}
