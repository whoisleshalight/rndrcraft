import "./confirmationmodal.scss";

const modalControllers = new WeakMap();

export function createConfirmationModal(dialog) {
	const existingController = modalControllers.get(dialog);

	if (existingController) {
		return existingController;
	}

	const eventController = new AbortController();
	const eventOptions = { signal: eventController.signal };
	const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
	const cancelButton = dialog.querySelector("[data-confirmation-cancel]");
	let openingTrigger = null;
	let isClosing = false;
	let isDestroyed = false;
	let closeVersion = 0;
	let context = null;
	let busyControls = null;
	let previousBusyAttribute = null;

	function setFeedback(message = "", state = "error") {
		const feedback = dialog.querySelector("[data-confirmation-feedback]");
		if (!feedback) {
			return false;
		}
		feedback.textContent = message;
		feedback.dataset.state = state;
		feedback.hidden = !message;
		feedback.setAttribute("role", state === "error" ? "alert" : "status");
		return true;
	}

	function setBusy(isBusy) {
		if (isBusy && !busyControls) {
			previousBusyAttribute = dialog.getAttribute("aria-busy");
			busyControls = Array.from(dialog.querySelectorAll("button")).map((button) => ({
				button,
				wasDisabled: button.disabled,
			}));
			busyControls.forEach(({ button }) => {
				button.disabled = true;
			});
			dialog.setAttribute("aria-busy", "true");
		} else if (!isBusy && busyControls) {
			busyControls.forEach(({ button, wasDisabled }) => {
				button.disabled = wasDisabled;
			});
			busyControls = null;
			if (previousBusyAttribute === null) {
				dialog.removeAttribute("aria-busy");
			} else {
				dialog.setAttribute("aria-busy", previousBusyAttribute);
			}
		}
	}

	function finishClose() {
		if (dialog.open && isClosing) {
			dialog.close();
		}
	}

	function open(trigger = document.activeElement, actionContext = null) {
		if (isDestroyed || dialog.open || isClosing || !dialog.isConnected) {
			return false;
		}

		openingTrigger = trigger;
		context = actionContext;
		setFeedback();
		dialog.showModal();
		return true;
	}

	function close() {
		if (isDestroyed || !dialog.open || isClosing) {
			return;
		}

		isClosing = true;
		const currentCloseVersion = ++closeVersion;

		if (reducedMotion.matches) {
			finishClose();
			return;
		}

		dialog.classList.add("confirmationModal--closing");
		const animations = dialog.getAnimations();

		if (animations.length === 0) {
			finishClose();
			return;
		}

		// Wait for the actual exit animation, including cancellation; no timing fallback is needed.
		Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
			if (!isDestroyed && currentCloseVersion === closeVersion) {
				finishClose();
			}
		});
	}

	cancelButton?.addEventListener("click", () => close(), eventOptions);

	dialog.addEventListener("cancel", (event) => {
		event.preventDefault();
		if (!busyControls) {
			close();
		}
	}, eventOptions);

	dialog.querySelector("[data-confirmation-confirm]")?.addEventListener("click", () => {
		if (!dialog.open || isClosing || busyControls) {
			return;
		}
		dialog.dispatchEvent(new CustomEvent("rndrcraft:confirm", {
			bubbles: true,
			cancelable: true,
			detail: { dialog, trigger: openingTrigger, context, controller },
		}));
	}, eventOptions);

	dialog.addEventListener("close", () => {
		closeVersion++;
		isClosing = false;
		dialog.classList.remove("confirmationModal--closing");
		const trigger = openingTrigger;
		openingTrigger = null;
		context = null;
		setBusy(false);

		if (trigger?.isConnected) {
			trigger.focus({ preventScroll: true });
		}
	}, eventOptions);

	reducedMotion.addEventListener("change", () => {
		if (reducedMotion.matches) {
			finishClose();
		}
	}, eventOptions);

	function destroy() {
		isDestroyed = true;
		closeVersion++;
		eventController.abort();
		setBusy(false);
		dialog.close();
		dialog.classList.remove("confirmationModal--closing");
		openingTrigger = null;
		context = null;
		modalControllers.delete(dialog);
	}

	const controller = { open, close, destroy, setBusy, setFeedback, getContext: () => context };
	modalControllers.set(dialog, controller);
	return controller;
}
