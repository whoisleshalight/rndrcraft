import gsap from "gsap";

import "./pnfsection.scss";

document.querySelectorAll("[data-fls-pnfsection]").forEach((section) => {
	const missingDigit = section.querySelector(".pnf__missing");
	const solidDigit = section.querySelector(".pnf__digit--fill");
	const selection = section.querySelector(".pnf__selection");
	const selectionLabel = section.querySelector(".pnf__selectionLabel");
	const cursor = section.querySelector(".pnf__cursor");
	const sticker = section.querySelector(".pnf__sticker");

	if (!missingDigit || !solidDigit || !selection || !selectionLabel || !cursor || !sticker) {
		return;
	}

	const eventController = new AbortController();
	const media = gsap.matchMedia();
	let animation = null;
	let isPageLoaded = document.readyState === "complete";
	let areFontsReady = false;
	let hasStarted = false;
	let isDisposed = false;

	function startAnimationWhenReady() {
		if (isDisposed || hasStarted || !isPageLoaded || !areFontsReady || !animation) {
			return;
		}

		hasStarted = true;
		animation.play();
	}

	media.add({
		reducedMotion: "(prefers-reduced-motion: reduce)",
		allowMotion: "(prefers-reduced-motion: no-preference)",
		mobile: "(max-width: 767.98px)",
	}, (context) => {
		const { reducedMotion, mobile } = context.conditions;

		// On a breakpoint or motion preference change, revert to the static final state.
		if (reducedMotion || hasStarted) {
			return;
		}

		gsap.set(missingDigit, { "--pnf-selection-progress": 0 });
		gsap.set(solidDigit, { opacity: 1 });
		gsap.set(selection, { autoAlpha: 0 });
		gsap.set(selectionLabel, { autoAlpha: 0, y: 5 });
		gsap.set(cursor, { autoAlpha: 0, x: -34, y: -28 });
		gsap.set(sticker, { autoAlpha: 0, y: -160, rotation: -8, scale: 1.08 });

		animation = gsap.timeline({ paused: true });
		animation
			.addLabel("approach")
			.to(cursor, {
				autoAlpha: 1,
				x: mobile ? -4 : 0,
				y: mobile ? -16 : 0,
				duration: 0.45,
				ease: "power2.out",
			}, "approach")
			.addLabel("drawSelection", ">+=0.12")
			.set(selection, { autoAlpha: 1 }, "drawSelection")
			.to(missingDigit, {
				"--pnf-selection-progress": 1,
				duration: 1.2,
				ease: "power2.inOut",
			}, "drawSelection")
			.set(solidDigit, { opacity: 0 })
			.addLabel("revealResult", ">+=0.08")
			.to(selectionLabel, {
				autoAlpha: 1,
				y: 0,
				duration: 0.25,
				ease: "power2.out",
			}, "revealResult")
			.to(sticker, { autoAlpha: 1, duration: 0.12 }, "revealResult")
			.to(sticker, {
				y: 0,
				rotation: 9,
				scale: 1,
				duration: 0.85,
				ease: "bounce.out",
				clearProps: "transform",
			}, "revealResult")
			.to(cursor, {
				x: 0,
				y: 0,
				duration: 0.3,
				ease: "power2.out",
			}, "revealResult");

		startAnimationWhenReady();

		return () => {
			animation = null;
		};
	}, section);

	window.addEventListener("load", () => {
		isPageLoaded = true;
		startAnimationWhenReady();
	}, { once: true, signal: eventController.signal });

	document.fonts.ready.then(() => {
		areFontsReady = true;
		startAnimationWhenReady();
	});

	function disposeAnimation() {
		isDisposed = true;
		eventController.abort();
		media.revert();
	}

	window.addEventListener("pagehide", disposeAnimation, {
		once: true,
		signal: eventController.signal,
	});

	if (import.meta.hot) {
		import.meta.hot.dispose(disposeAnimation);
	}
});
