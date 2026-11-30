// Підключення функціоналу "Чортоги Фрілансера"
import {
	addTouchAttr,
	addLoadedAttr,
	isMobile,
	FLS
} from "@js/common/functions.js"

import "./minicart.scss"



const miniCart = document.querySelector('.mini-cart');
if (miniCart) {
	const miniCartBtn = miniCart.querySelector('.cart-btn');
	const miniCartMenu = miniCart.querySelector('.menu-mini-cart');
	if (miniCartBtn && miniCartMenu) {
		miniCartBtn.addEventListener("click", function (e) {
			miniCart.classList.toggle('_active-menu')
		});

		document.addEventListener("click", function (event) {
			if (miniCart.classList.contains('_active-menu') && !miniCart.contains(event.target)) {
				miniCart.classList.remove('_active-menu');
			}
		});
	}
}
