import "../../forms/form/form.js";

import "./accountform.scss";

document.querySelectorAll("[data-fls-accountform]").forEach((form) => {
	const submitButton = form.querySelector('button[type="submit"]');
	const feedback = form.querySelector("[data-account-form-feedback]");
	const eventController = new AbortController();
	const eventOptions = { signal: eventController.signal };
	let activeRequest = null;

	function setFeedback(message = "", state = "error") {
		feedback.textContent = message;
		feedback.dataset.state = state;
		feedback.hidden = !message;
	}

	form.addEventListener("input", () => setFeedback(), eventOptions);

	form.addEventListener("submit", async (event) => {
		if (event.defaultPrevented) {
			return;
		}

		event.preventDefault();

		if (activeRequest) {
			return;
		}

		setFeedback();
		const endpoint = form.dataset.accountFormEndpoint;

		// The account API supplies this URL; an unsaved change must never be reported as successful.
		if (!endpoint) {
			setFeedback("Changes have not been saved. Account updates are not connected yet.");
			return;
		}

		const requestController = new AbortController();
		activeRequest = requestController;
		submitButton.disabled = true;
		form.setAttribute("aria-busy", "true");

		try {
			const response = await fetch(endpoint, {
				method: "POST",
				body: new FormData(form),
				headers: { Accept: "application/json" },
				credentials: "same-origin",
				signal: requestController.signal,
			});

			if (!response.ok) {
				throw new Error(`Account update failed with status ${response.status}.`);
			}

			const result = await response.json();

			if (!result || typeof result !== "object" || result.success !== true) {
				throw new Error("The account API did not confirm success.");
			}

			if (form.dataset.accountForm === "password") {
				form.reset();
				setFeedback("Your password has been updated.", "success");
			} else {
				setFeedback("Your personal information has been updated.", "success");
			}
		} catch (error) {
			if (!requestController.signal.aborted) {
				setFeedback("We could not save your changes. Please try again.");
				console.error("Account update failed.", error);
			}
		} finally {
			activeRequest = null;
			submitButton.disabled = false;
			form.removeAttribute("aria-busy");
		}
	}, eventOptions);

	if (import.meta.hot) {
		import.meta.hot.dispose(() => {
			eventController.abort();
			activeRequest?.abort();
		});
	}
});
