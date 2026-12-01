import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { once } from 'node:events';

const baseUrl = process.env.TEST_BASE_URL || 'http://localhost:4173';
const chromePath = process.env.CHROME_PATH || [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
].find((candidate) => existsSync(candidate));
assert.ok(chromePath, 'Set CHROME_PATH to a Chrome/Chromium executable.');

const profile = await mkdtemp(path.join(tmpdir(), 'rndrcraft-check-'));
const chrome = spawn(chromePath, [
    '--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--remote-debugging-port=0', '--disable-extensions', `--user-data-dir=${profile}`, 'about:blank',
    ...(process.env.CHROME_NO_SANDBOX === '1' ? ['--no-sandbox'] : []),
], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
let socket;

async function waitFor(check, description, timeout = 15000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
        if (await check()) {
            return;
        }
        await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error(`Timed out: ${description}`);
}

try {
    const debuggerUrl = await new Promise((resolve, reject) => {
        let output = '';
        const timeout = setTimeout(() => reject(new Error('Chrome did not start.')), 15000);
        chrome.once('error', reject);
        chrome.stderr.on('data', (chunk) => {
            if (process.env.DEBUG_CDP) console.log('Chrome', chunk.toString().slice(0, 1000));
            output += chunk.toString();
            const match = output.match(/DevTools listening on (ws:\/\/[^\s]+)/);
            if (match) {
                clearTimeout(timeout);
                resolve(match[1]);
            }
        });
    });
    const debugOrigin = debuggerUrl.replace(/^ws:/, 'http:').split('/devtools/')[0];
    const target = await fetch(`${debugOrigin}/json/new?about:blank`, { method: 'PUT' }).then((response) => response.json());
    if (process.env.DEBUG_CDP) console.log('Target', target);
    socket = new WebSocket(target.webSocketDebuggerUrl);
    await once(socket, 'open');
    let nextId = 0;
    const pending = new Map();
    const requests = [];
    const runtimeErrors = [];
    const dialogs = [];
    socket.addEventListener('message', ({ data }) => {
        const message = JSON.parse(data);
        if (process.env.DEBUG_CDP) console.log('CDP', JSON.stringify(message).slice(0, 300));
        if (message.id) {
            const request = pending.get(message.id);
            pending.delete(message.id);
            if (message.error) {
                request.reject(new Error(message.error.message));
            } else {
                request.resolve(message.result);
            }
        }
        if (message.method === 'Network.requestWillBeSent') {
            requests.push(message.params.request.url);
        }
        if (message.method === 'Runtime.exceptionThrown') {
            const details = message.params.exceptionDetails;
            runtimeErrors.push(details.exception?.description || details.text);
            if (process.env.DEBUG_CDP) console.log('Runtime error', runtimeErrors.at(-1));
        }
        if (message.method === 'Page.javascriptDialogOpening') {
            dialogs.push(message.params.type);
            void send('Page.handleJavaScriptDialog', { accept: false });
        }
    });
    socket.addEventListener('close', (event) => {
        if (process.env.DEBUG_CDP) console.log('CDP closed', event.code, event.reason);
    });

    function send(method, params = {}) {
        const id = ++nextId;
        return new Promise((resolve, reject) => {
            const timeout = setTimeout(() => reject(new Error(`CDP timed out: ${method}`)), 15000);
            pending.set(id, {
                resolve(result) { clearTimeout(timeout); resolve(result); },
                reject(error) { clearTimeout(timeout); reject(error); },
            });
            socket.send(JSON.stringify({ id, method, params }));
        });
    }

    async function evaluate(expression) {
        const result = await send('Runtime.evaluate', {
            expression, awaitPromise: true, returnByValue: true, userGesture: true,
        });
        if (result.exceptionDetails) {
            throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
        }
        return result.result.value;
    }

    async function navigate(page) {
        await send('Page.navigate', { url: `${baseUrl}/${page}` });
        await waitFor(async () => {
            try {
                return await evaluate(`document.readyState === 'complete' && !!window.RNDRCRAFT && location.href.includes(${JSON.stringify(page.split('#')[0])})`);
            } catch {
                return false;
            }
        }, `load ${page}`, 30000).catch(async (error) => {
            console.error(await evaluate('JSON.stringify({url:location.href,state:document.readyState,api:typeof window.RNDRCRAFT,body:document.body?.innerText.slice(0,200)})'));
            console.error(runtimeErrors);
            throw error;
        });
    }

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Network.enable');
    await navigate('billingcards.html');
    assert.equal(await evaluate(`(() => {
        const form = document.querySelector('[data-billing-form]');
        const controller = RNDRCRAFT.billing.get(form);
        if (controller.hasUnsavedChanges()) throw Error('Initial billing state is dirty');
        form.elements.billing_first_name.value = 'Edited';
        if (!controller.hasUnsavedChanges()) throw Error('Edit was not detected');
        const link = document.querySelector('a[href="dashboard.html"]');
        link.click();
        const dialog = document.querySelector('[data-billing-leave-dialog]');
        if (!dialog.open || !RNDRCRAFT.modals.get(dialog).getContext().destination.endsWith('/dashboard.html')) throw Error('Wrong leave context');
        dialog.querySelector('[data-confirmation-cancel]').click();
        return true;
    })()`), true);
    await waitFor(() => evaluate(`!document.querySelector('[data-billing-leave-dialog]').open`), 'cancel animation');
    assert.equal(await evaluate(`(() => {
        const form = document.querySelector('[data-billing-form]');
        const controller = RNDRCRAFT.billing.get(form);
        if (!controller.hasUnsavedChanges()) throw Error('Cancel discarded dirty state');
        controller.markSaved();
        if (controller.hasUnsavedChanges()) throw Error('markSaved failed');
        form.elements.billing_first_name.value = 'Edited again';
        document.querySelector('a[href="dashboard.html"]').click();
        document.querySelector('[data-billing-leave-dialog] [data-confirmation-confirm]').click();
        return true;
    })()`), true);
    await waitFor(() => evaluate(`location.pathname.endsWith('/dashboard.html') && document.readyState === 'complete'`), 'confirmed leave');
    assert.deepEqual(dialogs, [], 'Confirmed leave must not open a second browser warning.');
    console.log('PASS billing dirty state, cancel, markSaved and confirmed destination');

    await navigate('billingcards.html');
    assert.equal(await evaluate(`(() => {
        const trigger = document.querySelector('[data-payment-action="remove"]');
        trigger.closest('li').dataset.paymentMethodId = 'test-token';
        trigger.click();
        const dialog = document.querySelector('[data-payment-remove-dialog]');
        const controller = RNDRCRAFT.modals.get(dialog);
        if (controller.getContext().paymentMethodId !== 'test-token') throw Error('Missing token context');
        let count = 0;
        dialog.addEventListener('rndrcraft:confirm', (event) => {
            if (event.detail.context.action !== 'payment-remove') throw Error('Wrong action');
            count++;
            controller.setBusy(true);
        });
        const confirm = dialog.querySelector('[data-confirmation-confirm]');
        confirm.click();
        confirm.click();
        if (count !== 1 || dialog.getAttribute('aria-busy') !== 'true') throw Error('Duplicate confirmation');
        controller.setBusy(false);
        if (confirm.disabled) throw Error('Busy state was not restored');
        controller.close();
        return true;
    })()`), true);
    console.log('PASS modal context, public API and duplicate confirmation prevention');

    assert.equal(await evaluate(`(async () => {
        const form = document.createElement('form');
        form.dataset.flsForm = 'ajax';
        form.action = '/test-handler';
        form.method = 'post';
        form.innerHTML = '<div style="position:relative"><input name="email" type="email" required value="user@example.com"></div><button type="submit">Send</button><button type="submit" disabled>Disabled</button>';
        document.body.append(form);
        RNDRCRAFT.forms.init(form);
        RNDRCRAFT.forms.init(form);
        const field = form.elements.email;
        let sent = 0;
        let requests = 0;
        document.addEventListener('formSent', (event) => { if (event.detail.form === form) sent++; });
        field.value = '';
        form.requestSubmit();
        if (field.getAttribute('aria-invalid') !== 'true') throw Error('Dynamic form validation failed');
        field.value = 'preserve@example.com';
        const originalFetch = window.fetch;
        try {
            const failures = [
                () => Promise.resolve(new Response('{}', { status: 200 })),
                () => Promise.resolve(new Response('{"success":false}', { status: 200 })),
                () => Promise.resolve(new Response('error', { status: 500 })),
                () => Promise.resolve(new Response('invalid-json', { status: 200 })),
                () => Promise.reject(new TypeError('Network failure')),
            ];
            for (const failure of failures) {
                window.fetch = () => { requests++; return failure(); };
                form.requestSubmit();
                await new Promise((resolve) => setTimeout(resolve, 30));
                if (sent || field.value !== 'preserve@example.com' || form.classList.contains('--sending')) throw Error('False success or stuck loader');
                if (form.querySelector('[data-form-feedback]').hidden) throw Error('Missing visible error');
            }
            if (requests !== failures.length) throw Error('Duplicate form handlers');
            let finish;
            window.fetch = () => { requests++; return new Promise((resolve) => { finish = resolve; }); };
            form.requestSubmit();
            form.requestSubmit();
            if (requests !== failures.length + 1 || form.getAttribute('aria-busy') !== 'true') throw Error('Duplicate request');
            finish(new Response('{"success":true}', { status: 200 }));
            await new Promise((resolve) => setTimeout(resolve, 30));
            if (sent !== 1 || form.querySelector('button').disabled || !form.querySelectorAll('button')[1].disabled) throw Error('Incorrect success or control restoration');
            form.dataset.uiPreviewForm = '';
            field.value = 'preview@example.com';
            form.requestSubmit();
            if (sent !== 1 || field.value !== 'preview@example.com') throw Error('Preview reported success');
        } finally {
            window.fetch = originalFetch;
            form.remove();
            RNDRCRAFT.forms.init();
        }
        return true;
    })()`), true);
    console.log('PASS forms validation, five failure paths, busy cleanup, duplicate prevention and preview safety');

    await navigate('login.html#forgot-password');
    assert.equal(await evaluate(`(async () => {
        const form = document.querySelector('[data-login-recovery-form="request"]');
        form.elements.email.value = 'user@example.com';
        form.requestSubmit();
        await new Promise((resolve) => setTimeout(resolve, 50));
        if (location.hash !== '#forgot-password' || form.querySelector('[data-login-feedback]').hidden) throw Error('Recovery simulated success');
        return true;
    })()`), true);
    console.log('PASS recovery without endpoint shows an error and preserves the view');
    assert.equal(await evaluate(`(() => {
        const form = document.querySelector('[data-login-recovery-form="request"]');
        form.dataset.loginRecoveryMode = 'native';
        return form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    })()`), true, 'Native recovery must not be intercepted by the built-in AJAX owner.');

    await navigate('asettings.html');
    assert.equal(await evaluate(`(() => {
        const form = document.querySelector('[data-fls-accountform]');
        form.dataset.accountFormMode = 'native';
        form.querySelectorAll('input[required]').forEach((input) => {
            input.value = input.type === 'email' ? 'user@example.com' : 'Valid input';
        });
        return form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    })()`), true, 'Native account save must not be intercepted by built-in AJAX.');
    console.log('PASS native Woo submit opt-out for recovery and account');

    const countryHook = await send('Page.addScriptToEvaluateOnNewDocument', { source: `
        const countryObserver = new MutationObserver(() => {
            const select = document.querySelector('select[name="billing_country"]');
            if (!select) return;
            countryObserver.disconnect();
            select.replaceChildren(new Option('Choose', ''), new Option('Woo allowed country', 'GB', true, true));
            select.dataset.flsSelectCountriesSource = 'server';
        });
        countryObserver.observe(document, { childList: true, subtree: true });
    ` });
    await navigate('billing.html');
    assert.deepEqual(await evaluate(`(() => {
        const select = document.querySelector('select[name="billing_country"]');
        return [select.options.length, select.value, select.options[1].textContent];
    })()`), [2, 'GB', 'Woo allowed country']);
    await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: countryHook.identifier });
    assert.ok(!requests.some((url) => url.startsWith('https://api.country.is/')), 'Unexpected geo-IP request');
    console.log('PASS Woo country options preserved and geo-IP disabled by default');

    await navigate('search.html');
    assert.equal(await evaluate(`(() => {
        const input = document.querySelector('[data-search-field-input]');
        let inputs = 0;
        let changes = 0;
        input.addEventListener('input', () => inputs++);
        input.addEventListener('change', () => changes++);
        input.value = 'test';
        document.querySelector('[data-search-field-clear]').click();
        if (input.value || inputs !== 1 || changes !== 1) throw Error('Clear events missing');
        const form = document.querySelector('.search__form');
        return form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    })()`), true);
    console.log('PASS clear input/change events and native search submit');

    await navigate('contacts.html');
    for (const selector of ['.contacts__form', '.form-subscribe']) {
        assert.equal(await evaluate(`(async () => {
            const form = document.querySelector(${JSON.stringify(selector)});
            const dialog = document.querySelector(form.dataset.formSuccessDialog);
            form.querySelectorAll('input, textarea, select').forEach((field) => {
                if (field instanceof HTMLSelectElement) {
                    field.value = Array.from(field.options).find((option) => option.value)?.value || '';
                } else {
                    field.value = field.type === 'email' ? 'user@example.com' : 'Test message';
                }
            });
            form.requestSubmit();
            if (dialog.open) throw Error('Preview opened success dialog');
            form.removeAttribute('data-ui-preview-form');
            form.dataset.flsForm = 'ajax';
            form.action = '/test-handler';
            const originalFetch = window.fetch;
            try {
                window.fetch = async () => new Response('{"success":false}');
                form.requestSubmit();
                await new Promise((resolve) => setTimeout(resolve, 30));
                if (dialog.open) throw Error('Failure opened success dialog');
                window.fetch = async () => new Response('{"success":true}');
                form.requestSubmit();
                await new Promise((resolve) => setTimeout(resolve, 30));
                if (!dialog.open) throw Error('Success did not open dialog');
                if (form.classList.contains('--sending')) throw Error('Success loader stuck');
            } finally {
                window.fetch = originalFetch;
            }
            return true;
        })()`), true);
        await evaluate(`Promise.allSettled(document.querySelector('dialog[open]').getAnimations().map((animation) => animation.finished))`);
        if (process.env.TEST_SCREENSHOTS_DIR) {
            const directory = path.resolve(process.env.TEST_SCREENSHOTS_DIR);
            await mkdir(directory, { recursive: true });
            const screenshot = await send('Page.captureScreenshot', { format: 'png' });
            const filename = selector === '.contacts__form' ? 'contact-success.png' : 'subscribe-success.png';
            await writeFile(path.join(directory, filename), Buffer.from(screenshot.data, 'base64'));
        }
        await evaluate(`document.querySelector('dialog[open] [data-confirmation-cancel]').click()`);
        await waitFor(() => evaluate(`!document.querySelector('dialog[open]')`), 'success dialog close');
        assert.equal(await evaluate(`document.querySelector(${JSON.stringify(selector)}).contains(document.activeElement)`), true, 'Return focus to successful form');
    }
    await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
    await evaluate(`RNDRCRAFT.forms.showSuccess(document.querySelector('.form-subscribe'))`);
    await evaluate(`Promise.allSettled(document.querySelector('dialog[open]').getAnimations().map((animation) => animation.finished))`);
    if (process.env.DEBUG_CDP) console.log('Mobile viewport', await evaluate(`JSON.stringify({innerWidth,clientWidth:document.documentElement.clientWidth,visualWidth:visualViewport.width,dialogWidth:document.querySelector('dialog[open]').getBoundingClientRect().width})`));
    assert.equal(await evaluate(`(() => {
        const bounds = document.querySelector('dialog[open]').getBoundingClientRect();
        return bounds.width <= innerWidth && bounds.left >= 0 && bounds.right <= innerWidth;
    })()`), true, 'Mobile success dialog must fit viewport');
    if (process.env.TEST_SCREENSHOTS_DIR) {
        const screenshot = await send('Page.captureScreenshot', { format: 'png' });
        await writeFile(path.join(path.resolve(process.env.TEST_SCREENSHOTS_DIR), 'subscribe-success-mobile.png'), Buffer.from(screenshot.data, 'base64'));
    }
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await waitFor(() => evaluate(`!document.querySelector('dialog[open]')`), 'Escape closes success dialog');
    console.log('PASS Contacts/Subscribe success dialogs, failure/preview safety, focus, Escape and mobile width');

    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    for (const [page, selector] of [
        ['asettings.html', '[data-fls-accountform]'], ['billing.html', '[data-billing-form]'],
        ['contacts.html', '.form-subscribe'], ['billingaddcard.html', '[data-payment-form]'],
    ]) {
        await navigate(page);
        assert.equal(await evaluate(`(() => {
            const form = document.querySelector(${JSON.stringify(selector)});
            const button = form.querySelector('button[type="submit"]');
            RNDRCRAFT.forms.setBusy(form, true);
            const spinner = getComputedStyle(button, '::after');
            const isVisible = spinner.content !== 'none' && spinner.width === '22px' && button.disabled;
            RNDRCRAFT.forms.setBusy(form, false);
            return isVisible && !button.disabled;
        })()`), true, `Visible busy spinner: ${page}`);
    }
    console.log('PASS visible form spinners and restored submit buttons');

    for (const page of ['all_mockups.html', 'devices.html', 'collections.html', 'search.html', 'downloads.html', 'orders.html']) {
        await navigate(page);
        assert.equal(await evaluate(`(() => {
            const roots = Array.from(document.querySelectorAll('[data-list-root]'));
            if (!roots.length) throw Error('Missing list root');
            roots.forEach((root) => {
                const controller = RNDRCRAFT.lists.get(root);
                const content = root.querySelector('[data-list-content]');
                const feedback = root.querySelector('[data-list-feedback]');
                let retries = 0;
                root.addEventListener('rndrcraft:retry', () => retries++);
                controller.setState('loading');
                if (!content.inert || root.getAttribute('aria-busy') !== 'true') throw Error('List not busy');
                controller.setState('empty');
                if (!content.hidden || feedback.hidden) throw Error('Empty state missing');
                controller.setState('error', { message: 'Retry this operation.' });
                if (content.hidden || feedback.hidden || feedback.getAttribute('role') !== 'alert') throw Error('Error state missing');
                root.querySelector('[data-list-retry]').click();
                if (retries !== 1 || controller.getState() !== 'error') throw Error('Retry should notify without faking a result');
                controller.setState('end');
                if (root.querySelector('[data-list-end]').hidden || content.hidden) throw Error('End state missing');
                root.querySelectorAll('[data-list-more], [data-account-load-more]').forEach((button) => {
                    if (!button.hidden || getComputedStyle(button).display !== 'none') throw Error('Load more still visible at end');
                });
                controller.setState('ready');
                if (content.inert || content.hidden) throw Error('Content not restored');
            });
            return true;
        })()`), true, `List states: ${page}`);
    }
    assert.equal(await evaluate(`new Set(Array.from(document.querySelectorAll('.orderTable__statusLabel')).map((label) => label.dataset.orderStatus)).size`), 7);
    console.log('PASS catalog/search/downloads/orders loading, empty, error, retry, end and order statuses');

    await navigate('downloads.html');
    assert.equal(await evaluate(`(() => {
        const expectedStates = ['ready', 'loading', 'error', 'unavailable', 'expired', 'limit-reached', 'pending-payment', 'processing', 'refunded', 'cancelled'];
        const buttons = Array.from(document.querySelectorAll('[data-download-state]'));
        if (JSON.stringify(buttons.map((button) => button.dataset.downloadState)) !== JSON.stringify(expectedStates)) throw Error('Download examples missing');
        buttons.forEach((button) => {
            const state = button.dataset.downloadState;
            const feedback = button.closest('article').querySelector('[data-download-feedback]');
            const shouldDisable = state !== 'ready' && state !== 'error';
            if (button.disabled !== shouldDisable) throw Error('Incorrect download availability: ' + state);
            if (feedback.hidden !== (state === 'ready')) throw Error('Incorrect download message visibility: ' + state);
            if (state !== 'ready' && feedback.textContent !== button.dataset.downloadReason) throw Error('Incorrect download reason: ' + state);
            if (state === 'error' && feedback.getAttribute('role') !== 'alert') throw Error('Download failure not announced');
        });
        const button = document.querySelector('[data-download-state="unavailable"]');
        const feedback = button.closest('article').querySelector('[data-download-feedback]');
        if (!button.disabled || feedback.hidden) throw Error('Unavailable file is actionable');
        RNDRCRAFT.downloads.setState(button, 'loading');
        if (!button.disabled || button.getAttribute('aria-busy') !== 'true') throw Error('Download not busy');
        RNDRCRAFT.downloads.setState(button, 'error', 'Please retry.');
        if (button.disabled || feedback.textContent !== 'Please retry.') throw Error('Download retry missing');
        for (const state of expectedStates) {
            if (!RNDRCRAFT.downloads.setState(button, state)) throw Error('Unsupported download state: ' + state);
            if (button.disabled !== (state !== 'ready' && state !== 'error')) throw Error('Download state transition failed: ' + state);
            if (feedback.hidden !== (state === 'ready')) throw Error('Download feedback transition failed: ' + state);
        }
        RNDRCRAFT.downloads.setState(button, 'ready');
        return !button.disabled && feedback.hidden;
    })()`), true);
    await navigate('cartsingle.html');
    assert.equal(await evaluate(`(() => {
        const dialog = document.querySelector('#cart-remove-dialog');
        const controller = RNDRCRAFT.modals.get(dialog);
        controller.open(document.body);
        const description = dialog.querySelector('[data-confirmation-description]').textContent;
        controller.setFeedback('Could not remove item.');
        if (dialog.querySelector('[data-confirmation-feedback]').hidden) throw Error('No modal feedback');
        if (dialog.querySelector('[data-confirmation-description]').textContent !== description) throw Error('Description overwritten');
        controller.setBusy(true);
        if (getComputedStyle(dialog.querySelector('[data-confirmation-confirm]'), '::after').width !== '22px') throw Error('No modal spinner');
        controller.setBusy(false);
        controller.close();
        for (const root of [document.querySelector('[data-fls-curtsinglesection]'), document.querySelector('[data-fls-minicart]')]) {
            if (!RNDRCRAFT.cart.setFeedback(root, 'Cart update failed.')) throw Error('No cart feedback slot');
            if (root.querySelector('[data-cart-feedback]').hidden) throw Error('Cart error hidden');
            RNDRCRAFT.cart.setFeedback(root);
        }
        return true;
    })()`), true);
    console.log('PASS ten download examples, state transitions, retry and separate modal/cart errors');

    // Hosted payment actions are tested below; payment UI belongs to Stripe.

    async function screenshot(name) {
        if (!process.env.TEST_SCREENSHOTS_DIR) return;
        await waitFor(() => evaluate(`document.documentElement.hasAttribute('data-fls-loaded')`), 'page reveal');
        await evaluate(`Promise.allSettled(document.getAnimations().filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity).map((animation) => animation.finished))`);
        await waitFor(() => evaluate(`(() => {
            const preloader = document.querySelector('[data-fls-webpreloader]');
            return getComputedStyle(document.body).opacity === '1' && (!preloader || getComputedStyle(preloader, '::before').opacity === '0');
        })()`), 'finished preloader reveal');
        const directory = path.resolve(process.env.TEST_SCREENSHOTS_DIR);
        await mkdir(directory, { recursive: true });
        const result = await send('Page.captureScreenshot', { format: 'png' });
        await writeFile(path.join(directory, `${name}.png`), Buffer.from(result.data, 'base64'));
    }

    for (const width of [1440, 375]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 1000, deviceScaleFactor: 1, mobile: width < 600 });
        for (const page of ['emailverification.html', 'cartsingle.html', 'cartsinglepromo.html', 'order-received.html', 'order-details.html']) {
            await navigate(page);
            assert.equal(await evaluate(`document.documentElement.scrollWidth <= innerWidth`), true, `No overflow: ${page} at ${width}`);
            assert.equal(await evaluate(`document.querySelectorAll('include, template[src]').length`), 0, `Resolved includes: ${page}`);
            await screenshot(`${page.replace('.html', '')}-${width}`);
            if (page === 'order-received.html') {
                assert.equal(await evaluate(`(() => {
                    const root = document.querySelector('[data-order-result-state]');
                    for (const state of ['pending', 'failed', 'paid']) {
                        RNDRCRAFT.orderResults.setState(root, state);
                        const visible = Array.from(root.querySelectorAll('[data-order-result]')).filter((panel) => !panel.hidden);
                        if (visible.length !== 1 || visible[0].dataset.orderResult !== state) throw Error('Invalid result visibility');
                    }
                    return true;
                })()`), true);
            }
        }
    }
    const orderExamples = [
        ['order-details.html', 'completed', false, true],
        ['order-details-processing.html', 'processing', false, false],
        ['order-details-pending.html', 'pending-payment', true, false],
        ['order-details-on-hold.html', 'on-hold', false, false],
        ['order-details-failed.html', 'failed', true, false],
        ['order-details-refunded.html', 'refunded', false, false],
        ['order-details-cancelled.html', 'cancelled', false, false],
    ];
    for (const width of [375, 1024, 1440, 1920]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 1000, deviceScaleFactor: 1, mobile: width < 600 });
        await navigate('orders.html');
        const accountHeadingFonts = await evaluate(`[
            getComputedStyle(document.querySelector('.accountHeading__title')).fontSize,
            getComputedStyle(document.querySelector('.accountHeading__description')).fontSize
        ]`);
        const examples = width === 1024 || width === 1920 ? orderExamples.slice(0, 1) : orderExamples;
        for (const [page, state, canPay, canDownload] of examples) {
            await navigate(page);
            assert.deepEqual(await evaluate(`[
                getComputedStyle(document.querySelector('.accountHeading__title')).fontSize,
                getComputedStyle(document.querySelector('.accountHeading__description')).fontSize
            ]`), accountHeadingFonts, `Shared account typography: ${page} at ${width}`);
            assert.deepEqual(await evaluate(`(() => {
                const root = document.querySelector('[data-fls-orderdetails]');
                const navigation = root.querySelector('[data-fls-accountsidebar]');
                const activeLink = navigation.querySelector('.dashboard-nav__panel a[aria-current="page"]');
                return [
                    root.querySelector('[data-order-status]').dataset.orderStatus,
                    !!root.querySelector('[data-hosted-order-pay]'),
                    !!root.querySelector('.commerceFlow__actions a[href="downloads.html"]'),
                    activeLink.getAttribute('href'),
                    document.documentElement.scrollWidth <= innerWidth,
                    document.body.textContent.includes('[['),
                ];
            })()`), [state, canPay, canDownload, 'orders.html', true, false], `Order example: ${page} at ${width}`);
            if (width === 375) {
                assert.equal(await evaluate(`(() => {
                    const toggle = document.querySelector('[data-dashboard-menu-toggle]');
                    const panel = document.getElementById(toggle.getAttribute('aria-controls'));
                    if (toggle.hidden || !panel.inert) throw Error('Mobile menu not collapsed');
                    toggle.click();
                    if (panel.inert || toggle.getAttribute('aria-expanded') !== 'true') throw Error('Mobile menu did not open');
                    toggle.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
                    return panel.inert && toggle.getAttribute('aria-expanded') === 'false';
                })()`), true, 'Order details mobile navigation');
            }
            if ((width === 1440 && state === 'completed') || (width === 375 && state === 'failed') || width === 1920) {
                await screenshot(`${page.replace('.html', '')}-${width}`);
            }
        }
    }
    console.log('PASS all order detail statuses, account typography, responsive sidebar and payment context');
    if (process.env.TEST_SCREENSHOTS_DIR) {
        await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 1000, deviceScaleFactor: 1, mobile: true });
        await navigate('all_mockups.html');
        await evaluate(`RNDRCRAFT.lists.get(document.querySelector('[data-list-root="catalog"]')).setState('empty')`);
        await evaluate(`document.querySelector('[data-list-root="catalog"] [data-list-feedback]').scrollIntoView({ block: 'center' })`);
        await screenshot('catalog-empty-mobile');
        await navigate('downloads.html');
        assert.equal(await evaluate(`document.documentElement.scrollWidth <= innerWidth`), true, 'Download cards fit mobile viewport');
        await evaluate(`document.querySelector('[data-download-state="unavailable"]').closest('article').scrollIntoView({ block: 'center' })`);
        await screenshot('download-unavailable-mobile');
        for (const state of ['ready', 'error', 'limit-reached']) {
            await evaluate(`document.querySelector('[data-download-state="${state}"]').closest('article').scrollIntoView({ block: 'center' })`);
            await screenshot(`download-${state}-mobile`);
        }
        await navigate('contacts.html');
        await evaluate(`(() => {
            const form = document.querySelector('.form-subscribe');
            RNDRCRAFT.forms.setBusy(form, true);
            form.scrollIntoView({ block: 'center' });
        })()`);
        await screenshot('subscribe-loading-mobile');
        await navigate('cartsingle.html');
        await evaluate(`(() => {
            const controller = RNDRCRAFT.modals.get(document.querySelector('#cart-remove-dialog'));
            controller.open(document.body);
            controller.setFeedback('This item could not be removed. Please try again.');
        })()`);
        await screenshot('confirmation-error-mobile');
    }
    for (const [page, selector, orderNumber] of [
        ['cartsingle.html', '[data-hosted-checkout]', null],
        ['cartsinglepromo.html', '[data-hosted-checkout]', null],
        ['order-details-pending.html', '[data-hosted-order-pay]', 'RC-10240'],
        ['order-details-failed.html', '[data-hosted-order-pay]', 'RC-10238'],
        ['order-received.html', '[data-hosted-order-pay]', 'RC-10238'],
    ]) {
        await navigate(page);
        const previousRequestCount = requests.length;
        assert.equal(await evaluate(`(() => {
            const result = document.querySelector('[data-order-result-state]');
            if (result) RNDRCRAFT.orderResults.setState(result, 'failed');
            const form = document.querySelector(${JSON.stringify(selector)});
            if (!form?.hasAttribute('data-ui-preview-form')) throw Error('Hosted payment preview is not protected');
            if (form.dataset.orderNumber !== ${JSON.stringify(orderNumber)} && ${JSON.stringify(orderNumber)} !== null) throw Error('Payment retry lost order context');
            if (form.querySelector('[name="payment_method"], [name^="billing_"]')) throw Error('Local payment fields remain');
            const button = form.querySelector('button[type="submit"]');
            const feedback = form.querySelector('[data-form-feedback]');
            RNDRCRAFT.forms.setBusy(form, true);
            if (!button.disabled || getComputedStyle(button, '::after').width !== '22px') throw Error('Hosted payment spinner absent');
            form.requestSubmit();
            if (!feedback.hidden) throw Error('Duplicate busy submission was not blocked');
            RNDRCRAFT.forms.setBusy(form, false);
            form.requestSubmit();
            if (feedback.hidden || feedback.dataset.state !== 'error' || button.disabled) throw Error('Preview created a fake redirect or did not restore the button');
            if (document.querySelector('a[href*="checkout.html"], a[href^="order-pay"]')) throw Error('Link to removed payment page remains');
            return true;
        })()`), true, `Hosted payment action: ${page}`);
        assert.equal(requests.length, previousRequestCount, 'Preview sends no payment requests');
    }
    console.log('PASS hosted Stripe action previews, loading, duplicate prevention, retry order context and no local payment form');
    await navigate('ui-preview.html');
    await waitFor(() => evaluate(`!!document.querySelector('[data-preview-frame]').contentWindow.RNDRCRAFT`), 'preview frame API');
    await evaluate(`document.querySelector('[data-preview-controls] [data-state="loading"]').click()`);
    assert.equal(await evaluate(`document.querySelector('[data-preview-frame]').contentDocument.querySelector('[data-fls-accountform]').getAttribute('aria-busy')`), 'true');
    await evaluate(`(() => {
        const select = document.querySelector('[data-preview-target]');
        select.value = 'catalog';
        select.dispatchEvent(new Event('change'));
    })()`);
    await waitFor(() => evaluate(`!!document.querySelector('[data-preview-frame]').contentDocument?.querySelector('[data-list-root="catalog"]') && !!document.querySelector('[data-preview-frame]').contentWindow.RNDRCRAFT`), 'catalog preview');
    await evaluate(`document.querySelector('[data-preview-controls] [data-state="empty"]').click()`);
    assert.equal(await evaluate(`document.querySelector('[data-preview-frame]').contentDocument.querySelector('[data-list-root="catalog"]').dataset.listState`), 'empty');
    for (const target of ['password', 'login', 'registration', 'recovery', 'reset', 'billing', 'contacts', 'subscribe', 'card', 'devices', 'collections', 'search', 'liveSearch', 'downloads', 'orders', 'modal', 'coupon', 'paymentRemove', 'paymentDefault', 'billingLeave', 'logout', 'cart', 'download', 'result', 'verification', 'checkout', 'payment', 'notFound']) {
        await evaluate(`(() => {
            const select = document.querySelector('[data-preview-target]');
            select.value = ${JSON.stringify(target)};
            select.dispatchEvent(new Event('change'));
        })()`);
        await waitFor(() => evaluate(`!document.querySelector('[data-preview-status]').textContent.includes('Завантаження') && !document.querySelector('[data-preview-status]').textContent.includes('завантажується')`), `preview target: ${target}`);
        await evaluate(`document.querySelector('[data-preview-controls] button:last-child').click()`);
        assert.equal(await evaluate(`document.querySelector('[data-preview-controls] button:last-child').getAttribute('aria-pressed')`), 'true', `Preview state: ${target}`);
    }
    await evaluate(`(() => {
        const select = document.querySelector('[data-preview-target]');
        select.value = 'account';
        select.dispatchEvent(new Event('change'));
    })()`);
    await waitFor(() => evaluate(`!document.querySelector('[data-preview-reload]').disabled`), 'account preview ready');
    assert.equal(await evaluate(`(() => {
        const page = document.querySelector('[data-preview-frame]').contentDocument;
        const form = page.querySelector('[data-account-form="personal-information"]');
        const values = Array.from(form.querySelectorAll('input'), (field) => field.value);
        const height = form.getBoundingClientRect().height;
        document.querySelector('[data-state="validation"]').click();
        const error = form.querySelector('[data-fls-form-error]');
        if (!error || page.defaultView.getComputedStyle(error).position !== 'absolute') throw Error('Validation error is not absolute');
        if (Math.abs(form.getBoundingClientRect().height - height) > 1) throw Error('Validation shifted the form');
        if (JSON.stringify(values) !== JSON.stringify(Array.from(form.querySelectorAll('input'), (field) => field.value))) throw Error('Preview cleared field values');
        document.querySelector('[data-state="ready"]').click();
        return !form.querySelector('[aria-invalid="true"]');
    })()`), true, 'Preview validation preserves values, spacing and reset');
    for (const width of ['compact', 'mobile', 'tablet', 'desktop']) {
        const expectedWidth = { compact: 320, mobile: 375, tablet: 768 }[width];
        await evaluate(`(() => {
            const select = document.querySelector('[data-preview-width]');
            select.value = ${JSON.stringify(width)};
            select.dispatchEvent(new Event('change'));
        })()`);
        if (expectedWidth) {
            await waitFor(() => evaluate(`document.querySelector('[data-preview-frame]').contentWindow.innerWidth === ${expectedWidth}`), `preview viewport: ${width}`);
        }
    }
    await evaluate(`(() => {
        const select = document.querySelector('[data-preview-target]');
        select.value = 'logout';
        select.dispatchEvent(new Event('change'));
    })()`);
    await waitFor(() => evaluate(`!!document.querySelector('[data-preview-frame]').contentDocument?.querySelector('[data-account-logout-dialog][open]')`), 'logout preview');
    assert.equal(await evaluate(`(() => {
        const frame = document.querySelector('[data-preview-frame]');
        frame.contentDocument.querySelector('[data-account-logout-dialog] [data-confirmation-confirm]').click();
        return frame.contentDocument.querySelector('[data-confirmation-feedback]').dataset.state;
    })()`), 'info', 'Preview prevents real confirmation');
    // Let the normal logout handler's microtask run before checking navigation.
    assert.equal(await evaluate(`new URL(document.querySelector('[data-preview-frame]').contentWindow.location.href).pathname.endsWith('/dashboard.html')`), true, 'Preview does not log out');
    await evaluate(`(() => {
        const select = document.querySelector('[data-preview-target]');
        select.value = 'orderDetails';
        select.dispatchEvent(new Event('change'));
    })()`);
    await waitFor(() => evaluate(`!document.querySelector('[data-preview-reload]').disabled`), 'order details preview');
    for (const state of ['completed', 'processing', 'pending', 'on-hold', 'failed', 'refunded', 'cancelled']) {
        await evaluate(`document.querySelector('[data-preview-controls] [data-state="${state}"]').click()`);
        await waitFor(() => evaluate(`!document.querySelector('[data-preview-reload]').disabled && document.querySelector('[data-state="${state}"]').getAttribute('aria-pressed') === 'true'`), `order preview: ${state}`);
        assert.equal(await evaluate(`document.querySelector('[data-preview-frame]').contentDocument.querySelector('[data-order-status]').dataset.orderStatus`), state === 'pending' ? 'pending-payment' : state);
    }
    await evaluate(`document.querySelector('[data-preview-reload]').click()`);
    await waitFor(() => evaluate(`!document.querySelector('[data-preview-reload]').disabled && document.querySelector('[data-state="cancelled"]').getAttribute('aria-pressed') === 'true'`), 'reload preserves selected state');
    console.log('PASS new commerce screens at desktop/mobile, order results and interactive preview');
    assert.deepEqual(runtimeErrors, [], 'Uncaught browser exceptions');
} finally {
    socket?.close();
    if (chrome.exitCode === null && chrome.signalCode === null) {
        const closed = once(chrome, 'exit');
        chrome.kill();
        await closed;
    }
    assert.equal(path.dirname(path.resolve(profile)), path.resolve(tmpdir()));
    assert.ok(path.basename(profile).startsWith('rndrcraft-check-'));
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
