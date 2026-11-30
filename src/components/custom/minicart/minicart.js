import "./minicart.scss";

document.querySelectorAll("[data-fls-minicart]").forEach((miniCart, index) => {
	const toggle = miniCart.querySelector("[data-mini-cart-toggle]");
	const menu = miniCart.querySelector("[data-mini-cart-menu]");
	const closeButton = miniCart.querySelector("[data-mini-cart-close]");

	if (!toggle || !menu || !closeButton) {
		return;
	}

	const eventController = new AbortController();
	const eventOptions = { signal: eventController.signal };
	menu.id = `mini-cart-menu-${index + 1}`;
	toggle.setAttribute("aria-controls", menu.id);

	function setMenuOpen(isOpen, shouldRestoreFocus = false) {
		if (!isOpen && shouldRestoreFocus) {
			toggle.focus({ preventScroll: true });
		}

		miniCart.classList.toggle("_active-menu", isOpen);
		toggle.setAttribute("aria-expanded", String(isOpen));
		menu.inert = !isOpen;
	}

	setMenuOpen(false);

	toggle.addEventListener("click", () => {
		setMenuOpen(!miniCart.classList.contains("_active-menu"));
	}, eventOptions);

	closeButton.addEventListener("click", () => {
		setMenuOpen(false, true);
	}, eventOptions);

	document.addEventListener("click", (event) => {
		if (miniCart.classList.contains("_active-menu") && !miniCart.contains(event.target)) {
			setMenuOpen(false, menu.contains(document.activeElement));
		}
	}, eventOptions);

	document.addEventListener("keydown", (event) => {
		if (event.key === "Escape" && miniCart.classList.contains("_active-menu")) {
			event.preventDefault();
			setMenuOpen(false, true);
		}
	}, eventOptions);

	miniCart.addEventListener("focusout", (event) => {
		if (event.relatedTarget instanceof Node && !miniCart.contains(event.relatedTarget)) {
			setMenuOpen(false);
		}
	}, eventOptions);

	if (import.meta.hot) {
		import.meta.hot.dispose(() => {
			eventController.abort();
			setMenuOpen(false, menu.contains(document.activeElement));
		});
	}
});
