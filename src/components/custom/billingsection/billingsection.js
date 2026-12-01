import "../../forms/form/form.js";
import { createConfirmationModal } from "../confirmationmodal/confirmationmodal.js";
import { registerBillingController } from "../../../js/integration.js";

import "@components/custom/accountform/accountform.scss";
import "./billingsection.scss";

document.querySelectorAll("[data-fls-billingsection]").forEach((section) => {
	const form = section.querySelector("[data-billing-form]");
	const companyFields = section.querySelector("[data-billing-company]");
	const companyPanel = section.querySelector("[data-billing-company-panel]");

	if (!form || !companyFields || !companyPanel) {
		return;
	}

	const eventController = new AbortController();
	const eventOptions = { signal: eventController.signal };

	function updateCompanyFields() {
		const selectedCustomerType = form.querySelector('[name="billing_customer_type"]:checked');
		const isCompany = selectedCustomerType?.value === "company";

		if (!isCompany && companyFields.contains(document.activeElement)) {
			selectedCustomerType?.focus({ preventScroll: true });
		}

		companyPanel.hidden = false;
		companyPanel.inert = !isCompany;
		companyPanel.setAttribute("aria-hidden", String(!isCompany));
		companyPanel.classList.toggle("billingsection__collapsible--expanded", isCompany);
		companyFields.disabled = !isCompany;
	}

	form.addEventListener("change", (event) => {
		if (event.target instanceof HTMLInputElement && event.target.name === "billing_customer_type") {
			updateCompanyFields();
		}
	}, eventOptions);

	form.addEventListener("reset", () => {
		queueMicrotask(updateCompanyFields);
	}, eventOptions);

	updateCompanyFields();
	const leaveDialog = section.querySelector("[data-billing-leave-dialog]");
	let leaveConfirmation = null;
	let unregisterBilling = null;

	if (leaveDialog && form.hasAttribute("data-billing-unsaved-guard")) {
		leaveConfirmation = createConfirmationModal(leaveDialog);
		let shouldAllowNavigation = false;
		let pendingDestination = null;

		function getFormSnapshot() {
			return JSON.stringify(Array.from(new FormData(form).entries()));
		}

		let initialSnapshot = getFormSnapshot();

		form.addEventListener("selectCountryInitialized", (event) => {
			const countrySelect = event.target;
			// Update only the initialized country; retain any other unsaved edits.
			const initialEntries = JSON.parse(initialSnapshot).map(([name, value]) => {
				return [name, name === countrySelect.name ? countrySelect.value : value];
			});
			initialSnapshot = JSON.stringify(initialEntries);
		}, eventOptions);

		function hasUnsavedChanges() {
			return form.hasAttribute("data-billing-unsaved-guard") && getFormSnapshot() !== initialSnapshot;
		}

		function markSaved() {
			initialSnapshot = getFormSnapshot();
			shouldAllowNavigation = false;
		}

		unregisterBilling = registerBillingController(form, { markSaved, hasUnsavedChanges });

		leaveDialog.addEventListener("rndrcraft:confirm", (event) => {
			// Let bubbling integration handlers override the default navigation.
			queueMicrotask(() => {
				if (event.defaultPrevented || !pendingDestination || !leaveDialog.open) {
					return;
				}
				shouldAllowNavigation = true;
				window.location.assign(pendingDestination.href);
			});
		}, eventOptions);

		leaveDialog.addEventListener("close", () => {
			pendingDestination = null;
		}, eventOptions);

		document.addEventListener("click", (event) => {
			if (shouldAllowNavigation || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !hasUnsavedChanges()) {
				return;
			}

			const link = event.target instanceof Element ? event.target.closest("a[href]") : null;

			if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) {
				return;
			}

			const destination = new URL(link.href, window.location.href);

			if (!/^https?:$/.test(destination.protocol)) {
				return;
			}

			if (destination.origin === window.location.origin && destination.pathname === window.location.pathname && destination.search === window.location.search) {
				return;
			}

			event.preventDefault();

			if (leaveDialog.open) {
				return;
			}

			pendingDestination = destination;
			leaveConfirmation.open(link, { action: "billing-leave", destination: destination.href });
		}, eventOptions);

		form.addEventListener("submit", (event) => {
			// An accepted native submit navigates to WooCommerce; prevented preview/AJAX submits keep the guard active.
			queueMicrotask(() => {
				const target = event.submitter?.formTarget || form.target || "_self";
				shouldAllowNavigation = !event.defaultPrevented && target === "_self";
			});
		}, eventOptions);

		window.addEventListener("beforeunload", (event) => {
			if (!shouldAllowNavigation && hasUnsavedChanges()) {
				event.preventDefault();
				event.returnValue = "";
			}
		}, eventOptions);
	}

	if (import.meta.hot) {
		import.meta.hot.dispose(() => {
			eventController.abort();
			leaveConfirmation?.destroy();
			unregisterBilling?.();
		});
	}
});
