import "./accountfield.scss";

document.querySelectorAll("[data-fls-accountfield]").forEach((field) => {
	const toggle = field.querySelector("[data-account-password-toggle]");
	const input = field.querySelector("input");

	if (!toggle || !input) {
		return;
	}

	const eventController = new AbortController();

	function setPasswordVisibility(shouldShowPassword) {
		input.type = shouldShowPassword ? "text" : "password";
		toggle.setAttribute("aria-pressed", String(shouldShowPassword));
		toggle.setAttribute("aria-label", shouldShowPassword ? "Hide password" : "Show password");
	}

	toggle.addEventListener("click", () => {
		setPasswordVisibility(input.type === "password");
	}, { signal: eventController.signal });

	input.form?.addEventListener("reset", () => {
		setPasswordVisibility(false);
	}, { signal: eventController.signal });

	if (import.meta.hot) {
		import.meta.hot.dispose(() => eventController.abort());
	}
});
