import { createConfirmationModal } from "../confirmationmodal/confirmationmodal.js";

document.querySelectorAll("[data-fls-cartpromoremoveconfirmation]").forEach((dialog) => {
	const summary = dialog.closest("[data-fls-cartsummary]");
	if (!summary) {
		return;
	}

	const eventController = new AbortController();
	const confirmation = createConfirmationModal(dialog);

	summary.addEventListener("click", (event) => {
		const trigger = event.target instanceof Element ? event.target.closest("[data-cart-promo-remove]") : null;
		if (!trigger || event.defaultPrevented) {
			return;
		}

		event.preventDefault();
		confirmation.open(trigger, {
			action: "coupon-remove",
			couponCode: trigger.dataset.couponCode || null,
		});
	}, { signal: eventController.signal });

	if (import.meta.hot) {
		import.meta.hot.dispose(() => {
			eventController.abort();
			confirmation.destroy();
		});
	}
});
