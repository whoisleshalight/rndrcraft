import "./minicart.scss";

document.querySelectorAll("[data-fls-minicart]").forEach((miniCart, index) => {
	const toggle = miniCart.querySelector("[data-mini-cart-toggle]");
	const menu = miniCart.querySelector("[data-mini-cart-menu]");
	const closeButton = miniCart.querySelector("[data-mini-cart-close]");
	const body = miniCart.querySelector(".menu-mini-cart__body");
	const productList = body?.querySelector(".menu-mini-cart__box");

	if (!toggle || !menu || !closeButton || !body || !productList) {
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

	function syncLoadingState() {
		const isLoading = body.classList.contains("--loading");

		if (isLoading && productList.contains(document.activeElement)) {
			closeButton.focus({ preventScroll: true });
		}

		body.setAttribute("aria-busy", String(isLoading));
		productList.inert = isLoading;
	}

	// WP updates the list inside the box and controls loading through the body class.
	const loadingObserver = new MutationObserver(syncLoadingState);
	loadingObserver.observe(body, { attributes: true, attributeFilter: ["class"] });
	syncLoadingState();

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
			loadingObserver.disconnect();
			productList.inert = false;
			body.setAttribute("aria-busy", "false");
			setMenuOpen(false, menu.contains(document.activeElement));
		});
	}
});
