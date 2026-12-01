# Інтеграція RNDRCRAFT з WordPress і WooCommerce

Актуально для стану верстки на 1 грудня 2026 року. Посібник призначений розробнику, який переносить компонентну HTML/JavaScript/SCSS-верстку у тему WordPress і підключає WooCommerce.

**Верстка не є готовим магазином.** Вона містить інтерфейси та демонстраційні стани. Користувачі, сесія кошика, ціни, купони, адреси, платіжні токени, замовлення, листи й доступ до файлів мають визначатися сервером WordPress/WooCommerce та встановленими плагінами. Перемикання класу, показ модалки або відкриття сторінки успіху не підтверджує виконання операції.

## Як користуватися передачею

1. Прочитати цей файл: сценарії користувача та точки підключення.
2. Прочитати [аудит скриптів](woocommerce-script-audit.md): що залишити, адаптувати й не підключати.
3. Реалізовувати та перевіряти за [чеклістом приймання](woocommerce-acceptance-checklist.md).
4. Для підключення ресурсів звірятися з [картою JS і CSS](woocommerce-assets-map.json), згенерованою з production HTML. Це довідник, не готовий WordPress manifest.
5. [Коротка інструкція білінгу](billing-integration.md) залишається допоміжною; повний порядок дій описано нижче.

Шляхи `src/...` далі відраховуються від кореня вихідного проєкту. Документація у `src/files/` копіюється у `dist/files/` під час збірки. Передати її разом із вихідним кодом і збіркою; службові Markdown/JSON-файли не потрібні у публічному каталозі production-сайту.

## 1. Що визначити до інтеграції

У репозиторії не зафіксовані версії WordPress/WooCommerce, платіжний gateway та плагіни податків, верифікації пошти, рахунків і підписки. Не обирати за них поведінку мовчки.

| Рішення | Що зафіксувати з власником проєкту |
| --- | --- |
| Тема та checkout | Classic PHP templates чи block theme; classic checkout чи Checkout Block. Це окремі рішення |
| Оплата | Gateway, підтримка збережених карток, 3DS, webhook, test/live режими |
| Гість | Чи можна купувати без акаунта; чи обов’язкова реєстрація до оплати |
| Підтвердження пошти | Яка система перевіряє адресу, чи блокується вхід/checkout до перевірки, чи дозволений автоматичний вхід після неї |
| Товари | Окремий mockup, collection, набір; які саме файли отримує покупець |
| Ліцензії | Одна Standard license чи кілька варіантів; чи змінюється ціна та склад файлів |
| Повторна покупка | Дозволяти, попереджати чи спрямовувати до вже доступного завантаження |
| Валюта й податки | Валюта магазину, формат ціни, правила країни/штату/VAT та плагін їх перевірки |
| Компанія | Де зберігаються customer type і VAT ID; чи потрібні перевірка VAT та рахунок |
| Підписка | Сервіс розсилки та поведінка checkbox `newsletter`, який зараз обов’язковий у preview |
| Знижка за акаунт | У банерах є `-15%`, а в кошику — приклад `WELCOME10`; це ще не реалізовані правила магазину |
| Завантаження | Ліміти, строк доступу, поведінка refund/часткового refund, оновлення файлів набору |

Для цієї HTML-верстки classic templates — прямий шлях перенесення розмітки. Якщо обрано Cart/Checkout Blocks, інтегрувати їх через API блоків і перевірити сумісність gateway; не переносити classic jQuery events/хуки як універсальне рішення. [Офіційна документація Blocks](https://developer.woocommerce.com/docs/block-development/extensible-blocks/cart-and-checkout-blocks), [платежі у Checkout Block](https://developer.woocommerce.com/docs/block-development/extensible-blocks/cart-and-checkout-blocks/checkout-payment-methods/payment-method-integration/).

## 2. Структура проєкту та підключення у WordPress

### 2.1. Джерела і готова збірка

| Розташування | Призначення |
| --- | --- |
| `src/*.html` | Вхідні сторінки Vite, locals і підключення шаблонів |
| `src/components/templates/main/` | HTML-оболонка сторінки |
| `src/components/layout/` | Header, footer, menu, tabs та інші модулі оболонки |
| `src/components/pages/` | Композиція секцій конкретної сторінки |
| `src/components/custom/` | Секції, акаунт, кошик, модалки та дизайн-компоненти |
| `src/components/forms/` | Валідація, select, checkbox, input |
| `src/js/app.js` | Старт сторінки, стани полів, загальне перехоплення search submit |
| `src/js/common/functions.js` | Loaded-state, body lock, slide helpers та спільні функції |
| `src/styles/`, `src/assets/` | Загальні стилі, шрифти, ілюстрації та preview-зображення |
| `dist/` | Результат `npm run build`; це еталон кінцевої HTML-структури й підключень |
| `src/components/wordpress/` | Допоміжний FLS scaffold, а не готова інтеграція RNDRCRAFT |
| `template_modules/` | Інструменти збірки; не браузерні скрипти магазину |

Команди: `npm ci` для встановлення за lock-файлом, `npm run dev` для перегляду на `http://localhost:1111`, `npm run build` для передачі, `npm run preview` для перевірки готової збірки. У PowerShell із забороною `.ps1` використовувати `npm.cmd`.

Не переносити React/Vue/Tailwind через сам факт їх наявності у `package.json`: у налаштуваннях цього проєкту вони вимкнені. Не копіювати `node_modules` на сервер WordPress.

### 2.2. Чому одного app.min.js недостатньо

Збірка зараз багатосторінкова: `manifest: false`, `styles.codesplit: true`, `js.bundle.enable: false`. Склад ресурсів відрізняється між сторінками. Наприклад, auth має власний entry, а billing використовує кілька спільних chunks.

1. Взяти всі `<script type="module">` та `<link rel="stylesheet">` з відповідної сторінки `dist/` або карти ресурсів.
2. Скопіювати дерево JS/CSS/fonts/images зі збереженням відносних шляхів. ES imports у chunks повинні продовжити працювати.
3. Зареєструвати ресурси в темі й підключати на відповідних шаблонах. Не додавати всі entry зі всіх сторінок одночасно.
4. Зберегти module-семантику для ES modules. У відповідних версіях WordPress доступний `wp_enqueue_script_module()`; перевірити версію встановленого WP. [Довідка WordPress](https://developer.wordpress.org/reference/functions/wp_enqueue_script_module/).
5. Зберегти порядок CSS: спочатку базові стилі й шрифти, потім компонентні стилі у порядку зі збірки. Не змішувати навмання старі й нові збірки.
6. Не застосовувати `async`, delay-until-interaction чи інше відкладення до стартових модулів без перевірки: частина ініціалізацій підписується на `window.load`.

`data-fls-*` **не завантажує JS самостійно у WordPress**. У Vite це робить `template_modules/scripts.js` під час обробки HTML. Додавання такого атрибута через PHP або AJAX після завантаження документа нічого автоматично не ініціалізує.

Не використовувати `src/components/wordpress/fls-theme/inc/assets-include.php` як готову конфігурацію: там зашиті інші назви/шляхи `app.min.*`, `custom.*` та localhost. Команди `wp`/`wpbuild` — інший FLS workflow; спочатку адаптувати його entry і підключення під цей магазин. Не запускати його як заміну звичайній передачі без перевірки.

### 2.3. Перенесення шаблонів

У PHP зберегти класи, вкладеність, `data-*`, IDs, зв’язки label/ARIA й DOM-обгортки, від яких залежать скрипти. Динамічними зробити дані та URL. `<include>`, `<each>`, `<if>`, `[[...]]` — інструкції збірки, а не синтаксис WordPress: замінити їх PHP-шаблонами/циклами.

WooCommerce overrides розміщуються у темі зі структурою відповідних templates. Не редагувати файли самого WooCommerce або gateway. Зберегти потрібні hooks/nonces і стежити за оновленням overrides. [Classic theme handbook](https://developer.woocommerce.com/docs/theming/theme-development/classic-theme-developer-handbook).

## 3. Карта всіх сторінок

Назви `.html` — адреси preview, а не обов’язкові production URL. Для WooCommerce генерувати URL його засобами, враховуючи налаштування endpoints і permalink. [WooCommerce endpoints](https://developer.woocommerce.com/docs/best-practices/urls-and-routing/woocommerce-endpoints/).

| Preview | Що переносити та коли показувати |
| --- | --- |
| `index.html`, `home.html` | Одна й та сама головна; у WP обрати одну canonical головну |
| `all_mockups.html` | Каталог товарів із фільтрами, сортуванням і Load more |
| `devices.html` | Каталог із початковим обмеженням категорією Devices |
| `collections.html` | Список collections; визначити модель даних collection |
| `collections-single.html` | Одна collection: склад, preview, ціна, Buy, споріднені товари |
| `product-single.html` | Детальна сторінка одного mockup, preview і блок покупки |
| `search.html` | Повні результати у двох вкладках: mockups/collections |
| `contacts.html` | Контакти й форма звернення; поточна відправка не є WP-обробником |
| `documents-template.html` | Terms, License, Privacy, Copyright у вкладках |
| `login.html` | Вхід і окремі hash-стани відновлення пароля |
| `registration.html` | Створення акаунта; поки тільки preview валідації |
| `emailconfirmed.html` | Результат успішної **серверної** перевірки email-link |
| `emailconfirmationerror.html` | Результат недійсного/простроченого email-link |
| `dashboard.html` | Захищений огляд акаунта: ім’я, статистика, покупки, замовлення |
| `downloads.html` | Доступні цьому користувачу файли, пошук/категорія, пагінація |
| `orders.html` | Замовлення цього користувача та View details |
| `asettings.html` | Особиста інформація і зміна пароля; дві окремі форми |
| `billing.html` | Billing address + стан без збережених payment methods |
| `billingcard.html` | Той самий billing, приклад однієї Default-картки |
| `billingcards.html` | Той самий billing, приклад кількох карток |
| `billingaddcard.html` | Той самий billing, приклад розгорнутої форми додавання |
| `cartsingle.html` | Кошик із товарами без застосованого купона |
| `cartsinglepromo.html` | Той самий кошик із застосованим купоном |
| `cartsinglenodata.html` | Той самий кошик, коли він порожній |
| `404.html` | Справжня 404 з HTTP-статусом 404 та робочими Home/All mockups |
| `blog.html`, `article.html` | Порожні вхідні файли: готової верстки цих двох сторінок немає |

`_components.html` — допоміжна сторінка компонентів, виключена зі звичайного production entry. `pages2.html` генерується як індекс передачі, не сторінка магазину.

**У передачі немає готових сторінок checkout, order received/thank you, order details, оплати наявного замовлення і стану очікування підтвердження email після реєстрації.** Потрібно підключити відповідні WooCommerce екрани або узгодити додаткову верстку. Посилання `order-details.html` у демоданих веде до відсутнього файла.

Billing-файли — чотири стани одного інтерфейсу, cart-файли — три стани одного кошика. Не створювати для них незалежні дублікати адрес і кошиків у production.

### 3.1. Чим замінювати preview URL у PHP

| Призначення | WooCommerce helper |
| --- | --- |
| Кошик | `wc_get_cart_url()` |
| Checkout | `wc_get_checkout_url()` |
| Dashboard/My account | `wc_get_page_permalink( 'myaccount' )` |
| Downloads | `wc_get_account_endpoint_url( 'downloads' )` |
| Orders | `wc_get_account_endpoint_url( 'orders' )` |
| Account Settings | `wc_get_account_endpoint_url( 'edit-account' )` |
| Billing address | `wc_get_endpoint_url( 'edit-address', 'billing', wc_get_page_permalink( 'myaccount' ) )` |
| Payment methods | `wc_get_account_endpoint_url( 'payment-methods' )` |
| Add payment method | `wc_get_account_endpoint_url( 'add-payment-method' )` |
| Logout із захистом Woo | `wc_get_account_endpoint_url( 'customer-logout' )` |
| View order | `$order->get_view_order_url()` для дозволеного поточному customer об’єкта |
| Pay існуючий order | `$order->get_checkout_payment_url()` лише коли Woo дозволяє оплату |

Якщо billing address і payment methods об’єднані в одному кастомному екрані, його routing визначає інтеграція. Стандартні helpers вище не створюють автоматично цю композицію. Аналогічно окрема `registration.html` може потребувати власного view маршруту My account.

Приклад посилання checkout у PHP-шаблоні після перевірки, що WooCommerce активний:

```php
<a class="accountButton cartSummary__button"
   href="<?php echo esc_url( wc_get_checkout_url() ); ?>">
  Proceed to checkout
</a>
```

URL у HTML екранувати через `esc_url`, значення атрибутів — `esc_attr`, звичайний текст — `esc_html`; не екранувати вже підготовлений HTML ціни як простий текст із втратою розмітки, використовувати дозволений формат виводу Woo. Наявність сформованого URL не скасовує серверну перевірку доступу до order/token/download.

Довідки helpers: [cart/checkout URLs](https://github.com/woocommerce/woocommerce/blob/trunk/plugins/woocommerce/includes/wc-core-functions.php), [account URLs](https://woocommerce.github.io/code-reference/files/woocommerce-includes-wc-account-functions.html), [order URLs](https://woocommerce.github.io/code-reference/classes/WC-Order), [endpoint URL builder](https://woocommerce.github.io/code-reference/namespaces/default.html).

## 4. Лоадери та блокування повторних операцій

### 4.1. Який лоадер коли вмикати

| Операція | Існуючий UI | Початок | Завершення |
| --- | --- | --- | --- |
| Повне завантаження головної | `[data-fls-webpreloader]` + `data-fls-loaded` на `<html>` | Автоматично при відкритті документа | Автоматично через `addLoadedAttr()` після load |
| Вхід, реєстрація, recovery, contact submit | `._loader-box.--sending` | Після успішної локальної валідації, перед запитом | В `finally`; при редиректі — до завершення відповіді/переходу |
| Save account / billing | Disabled submit + `aria-busy`; form loader після додавання його обгортки/стилів | Перед збереженням | Успіх/помилка/скасування запиту |
| Каталог, filters, sort, Load more | `[data-fls-catalogloader].--loading` | Перед запитом відповідного списку | Після вставки актуальних результатів або показу помилки |
| Mini-cart | `.menu-mini-cart__body.--loading` | При оновленні кошика | Після синхронізації списку, subtotal і badge |
| Live search | Клас `_search-load` на `[data-fls-search]` | Перед актуальним запитом | Після результатів/empty/error |
| Payment add/remove/default | Busy-стан відповідної форми/діалогу, SDK gateway | Після Confirm/submit | Після підтвердження сервера/gateway; 3DS має залишатися доступним |
| Checkout | Вбудований стан обраного Woo checkout/gateway | За життєвим циклом checkout | За результатом Woo/gateway, без другого незалежного submit |
| Файл | Busy-стан кнопки лише для запиту дозволу/генерації посилання | Якщо такий запит справді потрібний | Після одержання URL/помилки; не чекати завершення browser download через `fetch` |

Перший рядок таблиці: прелоадер закривається автоматично через `addLoadedAttr()`. Це не індикатор очікування сервера WooCommerce і не лоадер оплати.

Не показувати успіх і не приховувати лоадер за довільним таймером. На локальній помилці валідації запит не починається, тому лоадер не потрібний. На помилці мережі відновити можливість повторення й зберегти введені дані.

### 4.2. Form loader

Розмітка для вже наявного оформлення:

```html
<form class="_loader-box def-form" data-fls-formloader>
  <!-- Реальні поля та submit цієї форми -->
</form>
```

`data-fls-formloader` у збірці підключає стилі; `formloader.js` не виконує запитів і сам не додає `--sending`. Spinner намальований `::before`, окремий `<div class="loader">` для цього оформлення не потрібний.

Приклад UI-обгортки для **власного AJAX-обробника**, не для повторного обгортання штатного Woo checkout:

```js
async function runWithFormLoading(form, operation) {
  if (form.classList.contains('--sending')) {
    return;
  }

  const submitControls = Array.from(form.querySelectorAll(
    'button:not([type]), button[type="submit"], input[type="submit"]',
  )).map((control) => ({ control, wasDisabled: control.disabled }));

  form.classList.add('--sending');
  form.setAttribute('aria-busy', 'true');
  submitControls.forEach(({ control }) => {
    control.disabled = true;
  });

  try {
    return await operation();
  } finally {
    form.classList.remove('--sending');
    form.removeAttribute('aria-busy');
    submitControls.forEach(({ control, wasDisabled }) => {
      control.disabled = wasDisabled;
    });
  }
}
```

`operation` передає реальний обробник інтеграції. Помилки й повідомлення обробляє його викликач. Не вимикати всі inputs до збирання `FormData`: disabled-поля не потрапляють до неї. `pointer-events: none` не блокує клавіатуру; disabled, `inert` для відповідної області та захист від дубля потрібні окремо.

### 4.3. Catalog loader

```js
const catalog = document.querySelector('[data-fls-catalogloader]');
catalog?.classList.add('--loading');
catalog?.setAttribute('aria-busy', 'true');

// Після відмальовування актуальної відповіді або обробки помилки:
catalog?.classList.remove('--loading');
catalog?.removeAttribute('aria-busy');
```

У `search.html` дві обгортки: вибирати потрібну вкладку, не перший елемент документа. Зберігати `.catalog-loader__content` і сусідній `.catalog-loader__overlay`; оновлювати список усередині content. CSS перекриває товари й Load more, але фільтри залишаються доступними. Для клавіатури потрібне окреме блокування content і коректне переміщення фокуса.

Коли швидко змінюються фільтри: скасувати попередній read-only запит або ігнорувати його за версією; старий `finally` не повинен вимкнути spinner нового запиту. Помилка не повинна знищувати попередній робочий список.

### 4.4. Mini-cart та live search

Mini-cart: додавати `--loading` на `.menu-mini-cart__body`, **не на `.mini-cart`**. `minicart.js` відстежує цей клас: виставляє `aria-busy`, робить `.menu-mini-cart__box` inert, за потреби переносить фокус на Close. Зберігати body, box і сусідній loader; замінювати їхній вміст, не весь кореневий компонент. Footer і badge оновлювати також. Footer поза busy-областю — якщо його дії залежать від актуальних totals, заблокувати їх окремо на час мутації.

Live search: `_search-load` лише показує spinner у результатах. Запиту, debounce, захисту від застарілої відповіді та повного блокування старих результатів скрипт не містить. Це завдання інтеграції.

### 4.5. Два різні page preloaders

На головній підключений `custom/webpreloader/`; його критичні стилі містяться в `layout/head/head.html`. `addLoadedAttr()` очікує `window.load` і для сторінки з webpreloader витримує мінімум 1000 ms від свого запуску. Прогрес рахує eager images, готовність шрифтів та load, резервує фінальний крок до `data-fls-loaded`. Це не відсоток завантажених байтів.

Інший модуль `effects/preloader/` — старий FLS preloader. `preloader.enable` зараз `false` у вхідних сторінках. Не вмикати його паралельно з webpreloader і не переносити його localStorage-поведінку у кошик/checkout.

Загальні стилі приховують body внутрішніх сторінок до `data-fls-loaded`. Якщо прибрати стартовий `app.js`, відкласти його до взаємодії або він упаде раніше — сторінка може залишитися невидимою. Або зберегти весь механізм, або узгоджено прибрати залежні CSS-правила й забезпечити доступний fallback при помилці JS.

## 5. Форми й повідомлення

### 5.1. Поточні режими

| Атрибут | Поточна поведінка |
| --- | --- |
| `data-fls-form` | Спільна валідація; при валідній формі без інших режимів допускає native submit |
| `data-ui-preview-form` | Після валідації зупиняє надсилання. Прибрати тільки разом із підключенням реальної обробки |
| `data-fls-form="ajax"` | Сам виконує `fetch(form.action)` і показує `--sending` |
| `data-fls-form="dev"` | Локально викликає form success/clean без запиту. Не використовувати у production |
| `data-account-form-endpoint` | URL існуючого адаптера account save; у preview порожній |
| `data-login-endpoint` | URL існуючого recovery-адаптера, якщо його вирішено залишити |
| `data-login-demo` | Дозволяє recovery-переходи без листа та без зміни пароля. Обов’язково прибрати у production |

Не вішати на одну форму generic AJAX `data-fls-form="ajax"` та другий account/login/Woo AJAX-обробник. Має бути один власник submit і одна операція на сервері. Валідація FLS слухає submit у capture-фазі; адаптер має враховувати `event.defaultPrevented`.

`data-fls-form-novalidate` у поточному коді лише впливає на встановлення `form.noValidate`; він **не вимикає** JS-перевірку `getErrors()`.

### 5.2. Поля і серверні помилки

Спільні правила: required, email, minlength, pattern, повнота preview-маски, match паролів. Disabled, hidden та inert поля не блокують submit. Зелений стан `--form-success` означає локально валідне значення, а не успіх API.

Сервер повторно перевіряє всі дані. Для помилки конкретного поля можна використати наявні методи:

```js
import { formValidate } from '../components/forms/_functions.js';

function showEmailError(form, message) {
  const emailField = form.elements.namedItem('email');

  if (emailField instanceof HTMLInputElement) {
    formValidate.removeSuccess(emailField);
    formValidate.addError(emailField, message);
    formValidate.focusFirstError(form);
  }
}
```

Приклад шляху import розрахований на новий integration entry у `src/js/`, не на пряме вставлення source import у PHP-сторінку.

`.form__error[data-fls-form-error]` має бути абсолютно позиціонована відносно обгортки поля з `position: relative`. Зберігати місце між полями: помилка не повинна збільшувати висоту форми чи зсувати сусідів. Зберегти `aria-invalid`, `aria-describedby`, label/ID. Загальні помилки показувати окремим текстом у формі, не лише в console.

Generic `form.js` на успіху генерує `formSent` з `event.detail.form`, потім скидає форму. На помилці зараз лише пише в console. Його перевірка успіху слабка: відхиляє явне `{ success: false }`, але приймає інший JSON як успіх. Для інтеграції потрібна перевірка фактичного результату та видиме повідомлення. Не використовувати автоматичний reset для невдалого збереження.

## 6. Реєстрація, пошта, вхід і відновлення пароля

### 6.1. Реєстрація

Джерело: `custom/registrationsection/registrationsection.html`. Поля: `first_name`, `last_name`, `email`, `password`, `newsletter`. Preview-форма нічого не створює. Пароль має локальний мінімум 8 символів; серверна політика визначається WP/магазином.

Потрібний порядок:

1. Користувач заповнює форму. Помилки показуються біля полів, без лоадера.
2. Після валідного submit ввімкнути busy, заблокувати повторення.
3. WP перевіряє захист форми, адресу, пароль, дублікати та створює акаунт за обраним механізмом.
4. Якщо ввімкнена верифікація, система верифікації створює challenge і надсилає лист. Успішне створення акаунта не означає підтвердження адреси.
5. Показати стан «Акаунт створено, перевірте пошту». **Готового registration check-email екрана у верстці немає.** Потрібно узгодити окремий notice/екран. Не показувати `emailconfirmed.html` у цей момент.
6. Якщо створення вдалося, а лист не надіслався, не створювати другого користувача при повторі. Показати можливість повторної відправки за правилами обраної системи.
7. На серверній помилці залишити форму з повідомленням, зняти busy, не переводити до success.

`newsletter` у поточному HTML має `required: true` і блокує реєстрацію без галочки. Узгодити цю бізнес-вимогу перед інтеграцією. Галочка маркетингової підписки, згода з умовами та email verification — різні події, не один прапорець.

### 6.2. Коли відкривати emailconfirmed та emailconfirmationerror

Ці сторінки — тільки **результат** обробки verification-link.

```text
Реєстрація -> акаунт створений -> очікування листа
Лист -> сервер перевіряє challenge
  валідний + адреса підтверджена -> emailconfirmed
  прострочений/підроблений/недійсний -> emailconfirmationerror
```

Сервер/плагін перевіряє належність challenge, актуальність адреси, строк дії та дозволений повторний виклик. Лише після успішного запису verified-state показує success-шаблон. Сам факт відкриття `emailconfirmed.html` не має змінювати акаунт і не повинен використовуватися як доказ перевірки.

| Стан | Дія інтеграції |
| --- | --- |
| Перший валідний verification-link | Позначити потрібну адресу підтвердженою, показати success |
| Прострочений/зіпсований link | Error, без зміни verified-state; підтримка/повторний лист за можливостями системи |
| Повторний перехід уже використаним link | Обробити за правилами обраної системи; «already confirmed» допустимо лише після серверної перевірки |
| Підтвердження попередньої адреси після її зміни | Не підтверджувати нову адресу старим challenge |
| Відкриття success URL вручну | Не змінювати акаунт; не відкривати захищені можливості |
| Користувач уже увійшов | Узгодити текст і CTA, щоб не змушувати зайвий раз входити |

Наявний success текст пропонує **Log in**. Автоматичного входу у JS немає. Якщо система робить auto-login, змінити відповідний текст/CTA та редирект на сервері. На error є **Log in** і **Contact support**; кнопки resend verification у цьому компоненті немає.

Вибрати реальний verification-механізм встановленої версії/плагіна. Не плутати обов’язкову верифікацію перед входом із Woo-листом **Confirm email address**, який у поточній документації також використовується для прив’язування минулих guest orders. [Email settings](https://woocommerce.com/document/configuring-woocommerce-settings/emails/). Для систем із Enhanced Customer Accounts окремо перевірити налаштування блокування входу, відкладення перевірки на checkout і auto-login. [Verification settings](https://woocommerce.com/document/enhanced-customer-accounts/setting-up-email-verification/).

### 6.3. Вхід і вихід

У `loginbody.html` основний login-form має `data-login-form`, `data-ui-preview-form`, `action="#"`. `loginbody.js` не виконує реальний login. Підключити штатну авторизацію WP/Woo, її nonce, назви полів та помилки. `email/password/remember` у верстці не означає автоматичну сумісність із назвами полів штатної Woo-форми.

На валідному submit показати `--sending`; після помилки лишитися на login, очистити/захистити пароль відповідно до механізму авторизації. На успіху — серверна сесія й дозволений redirect: до запитаної захищеної сторінки, checkout або Dashboard. Не брати довільний redirect URL без перевірки; для локальних редиректів WordPress має [wp_safe_redirect](https://developer.wordpress.org/reference/functions/wp_safe_redirect/).

Перемикач `remember` стосується сесії входу. Він не дає згоди на зберігання картки, підписку чи обхід email verification.

`Log out` у `accountsidebar.html` зараз `type="button"` без дії. Замінити на штатний захищений logout URL/обробник. Після виходу оновити header, доступ до акаунта, кеш і nonce-дані; закриття вкладки або очищення localStorage не є logout.

### 6.4. Відновлення пароля

`login.html` містить ці стани, які перемикає `loginbody.js`:

| Hash | Що означає | Коли дозволено показувати |
| --- | --- | --- |
| `#login` | Вхід | Початковий стан / повернення |
| `#forgot-password` | Запит recovery-link | Користувач натиснув Forgot password |
| `#check-email` | Запит листа прийнятий | Після прийнятого сервером recovery request; текст не розкриває наявність акаунта |
| `#reset-password` | Введення нового пароля | Після серверної перевірки reset challenge; UI hash сам нічого не перевіряє |
| `#password-updated` | Пароль збережений | Лише після підтвердженої серверної зміни |
| `#reset-link-expired` | Challenge більше не дійсний | За серверною перевіркою |
| `#forgot-password-request-error` | Помилка запиту листа | Відкриває forgot view з текстом помилки |
| `#reset-password-update-error` | Помилка збереження пароля | Відкриває reset view з текстом помилки |

`#check-email` — **відновлення пароля**, не підтвердження пошти після реєстрації. `#password-updated` — не email verification success.

Поточний recovery-адаптер, якщо його зберігати:

- Для форм request/reset читає `data-login-endpoint`, надсилає POST FormData і очікує top-level `{ "success": true }` при HTTP success.
- Для reset бере `token` з query string і додає його у FormData. Це внутрішнє припущення адаптера, не формат штатного WordPress reset-link. WP challenge зазвичай потребує перевірки key та login; узгоджено адаптувати обидві сторони або повністю використати native Woo recovery.
- На HTTP `410` для reset показує `#reset-link-expired`. Якщо WP повертає інший статус/формат помилки, зробити явне відображення.
- Під час запиту ставить `--sending`, `aria-busy`, disabled submit/resend; у `finally` знімає їх.
- При перемиканні view скасовує fetch, приховує/inert робить неактивні форми, очищає паролі та їх revealed-state, переводить фокус на heading.
- Resend працює з email лише з пам’яті поточної сторінки. Після reload прямий `#check-email` не відновлює email: Resend поверне на forgot форму.
- **З наявним `data-login-demo` і без endpoint скрипт показує успіх без виконання серверної операції.**

Для WP використовувати перевірені операції над reset-link, а не зміну пароля за email із форми. [retrieve_password](https://developer.wordpress.org/reference/functions/retrieve_password/), [check_password_reset_key](https://developer.wordpress.org/reference/functions/check_password_reset_key/). Rate limit, строк дії, повторне використання challenge та інвалідація належать серверній інтеграції.

## 7. Account Settings

Джерела: `custom/asettingssection/`, `custom/accountform/`. Дві незалежні форми:

| `data-account-form` | Поля |
| --- | --- |
| `personal-information` | `first_name`, `last_name`, `email` |
| `password` | `current_password`, `new_password`, `password_confirmation` |

`accountform.js` вже перехоплює submit. Порожній `data-account-form-endpoint` показує «Changes have not been saved…», а не успіх. Якщо залишати адаптер: передати реальний URL із PHP, nonce, перевірити HTTP-відповідь і top-level `success: true`. Він сам вимикає submit, ставить `aria-busy`; spinner `--sending` тут не реалізований.

Для штатного Woo save-account механізму змінити назви/службові поля згідно з установленим шаблоном і прибрати/адаптувати FLS account AJAX, щоб не отримати два submit-обробники.

Порядок: локальна валідація -> серверна перевірка прав і даних -> збереження -> підтвердження -> notice. При password success адаптер скидає парольну форму. При personal success він залишає значення. Помилки показуються у `[data-account-form-feedback]`, `data-state="error|success"`.

Зміна account email, зміна `billing_email` та підтвердження email — окремі операції. Узгодити, чи потрібна повторна verification нової account email, не переписуючи мовчки історичні дані замовлень.

## 8. Billing Details і payment methods

### 8.1. Три незалежні сутності

1. **Billing profile** — реквізити для майбутніх замовлень.
2. **Saved payment method** — токен gateway для майбутньої оплати.
3. **Order payment** — фактична оплата конкретного замовлення.

Save billing details не додає картку. Add card не оплачує кошик. Make default не списує кошти. Success токенізації картки не є paid order.

Зміна billing profile має впливати на наступні замовлення. Уже створене замовлення містить власні реквізити; не переписувати їх автоматично при редагуванні профілю.

### 8.2. Поля та джерело значень

| Поле | Поточний preview | Відповідальність WP/Woo |
| --- | --- | --- |
| `billing_customer_type` | `individual` / `company` | Додаткове поле; збереження customer/order meta та валідація |
| `billing_company` | Required для company, disabled для individual | Умова required і спосіб очищення/збереження попередньої компанії |
| `billing_tax_id` | Optional | Додаткове поле обраного VAT/tax-плагіна, перевірка на сервері |
| `billing_first_name`, `billing_last_name` | Required, Alex/Morgan | Реальні значення клієнта |
| `billing_email` | Required, демо email | Billing-контакт; не автоматична зміна login email |
| `billing_phone` | Optional | Правила конкретного магазину/країни |
| `billing_country` | Custom select, autodetect при порожньому значенні | Дозволені країни магазину та реальне збережене значення |
| `billing_address_1` | Required | Адреса за правилами Woo для країни |
| `billing_address_2` | Optional | Друга лінія адреси |
| `billing_city` | Required | Місто |
| `billing_state` | Optional text у preview | Динамічний select/input/відсутність поля за країною; required може відрізнятися |
| `billing_postcode` | Required | Формат і required можуть відрізнятися за країною |

Не копіювати preview required-правила на всі країни. Не використовувати geo-IP як доказ податкової адреси. `countries.js` замінює список options на локальний повний список і може звертатися до `api.country.is`: на реальному billing/checkout прибрати його country-population/autodetect, якщо країни й стан визначає WooCommerce. Зберегти один select renderer на полі.

### 8.3. Individual і Company

`billingsection.js` слухає зміну `billing_customer_type`. Для Company відкриває `[data-billing-company-panel]`, знімає inert/disabled; для Individual приховує панель анімацією та вимикає fieldset. Значення у DOM не очищає. Disabled company-поля не надсилаються.

Сервер не може робити висновок «старе company/VAT треба залишити» лише через відсутність цих полів у POST. Явно обробити `individual`: чи прибирати старі company/VAT із профілю, визначити в інтеграції. При повторному завантаженні сторінки radio checked має відповідати серверним даним.

### 8.4. Save billing details

1. Відмалювати адресу поточного користувача та правила країни.
2. Замінити `action="#"`, додати потрібні службові поля/nonces реального Woo save-address workflow; прибрати `data-ui-preview-form`.
3. На submit перевірити поля. Якщо помилки — не стартувати операцію.
4. На час запиту заблокувати повторний Save й показати busy. Для native POST не залишати `--sending` до надсилання так, щоб capture-обробник сприйняв перший submit як повторний.
5. Сервер перевіряє сесію, nonce, усі поля та зберігає адресу.
6. На успіху зробити POST/Redirect/GET і відмалювати збережені значення; це також скине початковий snapshot unsaved guard.
7. На помилці зберегти введені значення й показати notices у `[data-billing-notices]` та біля полів.

Для AJAX потрібне доопрацювання керування initial snapshot: готового `markSaved()` у `billingsection.js` немає. Native submit з redirect простіший для цієї реалізації. Не вимикати guard назавжди на старті запиту: при помилці зміни все ще незбережені.

### 8.5. Leave without saving

`data-billing-unsaved-guard` порівнює `FormData` billing-форми з початковим snapshot. Подія `selectCountryInitialized` коригує лише початкове значення country. Інші редагування не повинні ставати «збереженими» через завершення autodetect.

Поточна реалізація:

- Перехоплює звичайний click на інший HTTP(S) URL при незбережених змінах.
- Не перехоплює same-document hash, download, Ctrl/Meta/Shift/Alt-click і target іншої вкладки.
- Відкриває `[data-billing-leave-dialog]`; Keep editing та Escape закривають його.
- **Не зберігає цільовий URL і не виконує Leave page.**
- Показує браузерне `beforeunload` попередження при reload/закритті вкладки зі змінами. Не гарантує custom modal для Back/Forward чи програмного redirect.
- Для дозволеного native submit у `_self` пропускає `beforeunload`; prevented preview/AJAX submit не вважає успішним переходом.

Інтеграція має запам’ятати перевірений destination, додати обробку confirm і дозволити **саме цей** вихід. Інакше після власної модалки користувач може отримати ще й browser warning. У поточному модулі внутрішні `initialSnapshot` і `shouldAllowNavigation` закриті в scope: зовнішнім присвоєнням змінити їх неможливо. Додати явний спосіб керування при WP-адаптації або замінити guard одним своїм обробником. Не навішувати другий guard поверх першого.

### 8.6. Список збережених методів

Дані `paymentState.cards` у чотирьох billing HTML — лише fixtures. У PHP список будувати для поточного customer з реально доступних payment tokens, не з `localStorage` і не за ID користувача, переданим браузером.

Показувати brand, last four, expiry, ознаку default. Не виводити повний номер, CVC або секретний provider token. API Woo дозволяє отримати токени клієнта та default; для дії з token ID окремо перевіряти його належність customer. [Payment Token API](https://developer.woocommerce.com/docs/features/payments/payment-token-api/).

UI порожнього списку — `[data-payment-empty]`; список — `[data-payment-list]`. Зміни кількості карток, default badge й кнопок підтверджувати серверними даними. Preview-картки не мають token ID: додати власний integration attribute/серверний action у PHP, позначивши його як частину нової інтеграції.

### 8.7. Додавання картки

1. Add payment method розгортає `[data-payment-panel]`, переводить фокус у перше поле/iframe. Це вже робить `paymentmethods.js`.
2. Замінити вміст `[data-payment-provider-fields]` на реальні hosted fields/elements обраного gateway. Чотири preview inputs мають порожні `name` й не призначені для відправки card data на WP.
3. Зберегти окрему payment-форму; вона не повинна бути вкладена в billing form.
4. Прибрати `data-ui-preview-form`, підключити validation/submit/nonce, які потрібні gateway. Не застосовувати generic FLS AJAX до SDK форми без адаптації.
5. Після submit показати busy лише у відповідному UI; не перекривати 3DS/redirect/hosted iframe стороннім overlay.
6. SDK/gateway виконує необхідну перевірку, сервер зберігає дозволений токен для поточного customer.
7. Тільки після підтвердження перечитати список методів і оновити UI. Для першого default використовувати результат Woo/gateway, не локальне припущення.
8. При відмові, cancel 3DS або network error не додавати картку в DOM як успішну; зняти busy, показати помилку, дозволити повторення.

Cancel/Escape згортає форму. У preview це також reset; для реального gateway очищення/скасування SDK виконує інтеграція. Згортання UI або abort браузерного fetch не гарантує скасування вже прийнятої сервером операції: перед повтором синхронізувати результат.

Inputmask у `paymentmethods.js` запускається лише для preview. Після заміни на hosted fields не маскувати їх повторно й не збирати PAN/CVC у власну `FormData`, logs чи analytics.

### 8.8. Remove та Make default

`data-payment-action="remove"` і `data-payment-action="default"` вже відкривають відповідні діалоги. **Confirm у них зараз нічого не робить.**

Порядок для обох дій:

1. Зберегти контекст конкретного токена при відкритті діалогу.
2. На Confirm заблокувати його від повторного запуску, показати busy та зробити одну авторизовану дію Woo/gateway.
3. На сервері перевірити current customer, захист дії й належність токена.
4. Для Remove виконати потрібну gateway/Woo операцію, а не лише прибрати `<li>`. Визначити підтримку видалення default та пов’язаних регулярних платежів, якщо вони будуть у магазині.
5. Для Make default змінити default у Woo. Це не вибір картки для вже відкритого checkout і не списання коштів.
6. На успіху синхронізувати список/default з сервера, закрити контролером модалку, показати результат.
7. На помилці лишити попередній список/default, показати помилку в діалозі, дозволити retry.

Після видалення останньої картки відобразити empty state. Якщо видалена картка була default — новий default брати з сервера. Якщо елемент, який відкривав модалку, видалено, самостійно поставити фокус на Add payment method або сусідню доступну дію.

## 9. Кошик, промокоди та checkout

### 9.1. Єдине джерело стану кошика

Основний cart і mini-cart повинні показувати одну Woo-сесію. У preview mini-cart має 6 позицій/$72, а основний cart — 2/$30. Це незалежні демодані, не правильне співвідношення.

На Add/Remove/coupon/checkout update сервер повертає актуальний стан: items, cart item keys, кількість, subtotal, discounts, taxes/total та доступність. Синхронізувати всі видимі представлення. Не рахувати subtotal або податок із тексту DOM.

`forms/addtocart/addtocart.js` — старий демонстраційний лічильник/анімація. Поточні товарні сторінки його не використовують; він не додає товар у Woo. Buy-посилання самі по собі не мають інтеграції product ID/variation/license.

### 9.2. Buy і додавання

Для кожного товару/collection передати справжній product ID, варіант/ліцензію та доступну кількість. Узгодити, чи Buy додає до кошика, відразу переходить до checkout, чи відкриває mini-cart.

Послідовність: click -> busy конкретної дії -> Woo перевіряє товар/варіант/ціну/можливість покупки -> додає до сесії -> UI оновлює badge, mini-cart і cart. При помилці залишити попередній стан, показати текст. Не збільшувати badge до серверного підтвердження як єдину реалізацію.

Collection може бути одним downloadable product, bundle-плагіном або власною сутністю. Спочатку визначити права покупця: покупка collection не повинна випадково видавати чи не видавати доступ до окремих mockups.

### 9.3. Видалення товару

`data-cart-remove` відкриває `#cart-remove-dialog` і підставляє назву товару. Обробник confirm не реалізований. Він має працювати за **cart item key**, не за назвою/індексом; однаковий товар із різними варіантами може мати різні позиції.

Confirm -> busy -> серверне видалення -> актуальні totals/items/mini-cart/badge -> empty state, якщо позицій немає -> закрити модалку й відновити фокус. На помилці не прибирати позицію остаточно. Кнопки Remove у mini-cart мають окрему розмітку й не підключені до `data-cart-remove` обробника: інтегрувати їх також.

### 9.4. Купон

`cartsummary.js` лише анімує панель Promo code. Форма `coupon_code` — preview; `WELCOME10`, `−$3.00`, `$27.00` — приклад, не алгоритм знижки.

Порядок Apply: локально перевірити непорожній код -> busy -> Woo перевіряє чинність, строки, товари, ліміти, користувача, сумісність купонів -> перерахунок -> applied state. На помилці залишити введення і показати пояснення. Пробіли/регістр обробляти за правилами Woo.

Remove code відкриває `#cart-promo-remove-dialog`, але confirm не видаляє купон. Після підтвердженої серверної дії оновити всі totals і повернути форму вводу, якщо купонів більше немає. Не відновлювати попередню суму вручну: від часу застосування могли змінитися ціни, tax context чи кошик.

### 9.5. Перехід до checkout

`Proceed to checkout` — зараз `type="button"` без дії. Замінити на реальне checkout-посилання Woo або явний обробник переходу. Не переходити у `billingaddcard.html`: збереження картки не є оформленням замовлення.

Перед переходом врахувати порожній кошик, недоступні товари, незавершену cart-мутацію та обрану політику guest/account/email verification. Після login/registration з checkout повернути користувача у потрібний крок зі збереженим кошиком.

У checkout використовувати billing-дані як початкові значення, але знову перевірити їх. Зміна адреси/країни може змінити податки й доступні методи; перерахунок і остаточні totals виконує Woo. Saved default — лише можливе початкове значення; користувач повинен бачити фактично обраний метод.

### 9.6. Оплата та невизначений результат

```text
Кошик -> checkout -> перевірка даних/суми на сервері -> замовлення
  -> gateway / 3DS / redirect
  -> підтвердження gateway серверу
  -> оновлений стан замовлення
  -> order received + дозволений доступ до файлів
```

Штатний gateway має бути єдиним власником платіжного запиту. Не створювати власний паралельний charge з кнопки RNDRCRAFT. Success redirect gateway не є достатнім доказом paid, а timeout не означає, що списання не відбулося.

На відмові показати помилку й дозволений retry. На 3DS cancel не створювати локальний paid-state. На lost response/затриманому webhook показати стан перевірки/очікування та перечитати існуюче замовлення; не створювати нове списання «наосліп». Ідемпотентність платежу, webhook-підпис, дедуплікацію callback та allowed payment retries забезпечує gateway/серверна інтеграція. [Payment Gateway API](https://developer.woocommerce.com/docs/features/payments/payment-gateway-api/).

Не очищати кошик просто після click: завершення/очищення кошика належить реальному checkout workflow. Не ставити Completed із JS, за query `success=1` або з відкриття thank-you URL.

## 10. Dashboard, Orders і Downloads

### 10.1. Захищені дані акаунта

Dashboard/Downloads/Orders/Settings/Billing мають перевіряти сесію на сервері. При відсутній сесії показати login із безпечним return URL. `inert`, прихована кнопка чи перевірка JS не замінюють контроль доступу.

Статистика, Alex, дати, 48 products, 12 orders, повторені RC-номери та Paid у HTML — демонстраційні. Відмалювати дані current customer. Для замовлень використовувати Woo APIs, сумісні з HPOS, не читати їх напряму з `wp_posts/wp_postmeta`. [wc_get_orders](https://developer.woocommerce.com/docs/features/orders/wc-get-orders/), [HPOS recipe book](https://developer.woocommerce.com/docs/features/orders/high-performance-order-storage/recipe-book/).

### 10.2. Orders

`ordertable.js`, `orderssection.js`, `accountpagination.js` містять стилі, а не запити. `data-account-load-more` нічого не додає. View details має вести на URL конкретного замовлення Woo, а не `order-details.html`.

| Реальний статус | Як відображати/поводитися |
| --- | --- |
| Pending payment | Очікує оплати; показати Pay лише коли Woo дозволяє оплату |
| On hold | Очікує підтвердження/обробки; не оголошувати Paid |
| Processing | Показати реальний статус; доступ до файлів залежить від налаштувань |
| Completed | Завершено; права на конкретні файли все одно перевіряються |
| Failed | Оплата неуспішна; можливість повторення визначає Woo |
| Cancelled | Скасовано; не перетворювати на успішну покупку |
| Refunded | Відобразити повернення та перевірити права на файли, включно з частковим refund |

Для View order перевірити власника, а не лише переданий order ID. Усі суми/дати/номери брати з об’єкта замовлення; форматувати через налаштування сайту. Пагінація має враховувати current customer, стабільний порядок і фактичний total.

### 10.3. Downloads

`downloadssection.js` — лише імпорт SCSS. Пошук, category filtering, empty-state і Load more потребують реалізації. `searchfield.js` тільки очищає input та повертає фокус; **не генерує input/change після очистки**, тому live filter має реагувати і на clear або адаптувати цей код.

`purchaseproduct.html` має кнопку Download з текстом «currently unavailable», без URL. Замінити її на дозволене Woo download-посилання/дію, оновити title/aria-label. Не підставляти прямий публічний шлях до платного PSD/ZIP.

У списку показувати доступні користувачу download permissions, а не всі товари зі статусом «колись був у кошику». Перевіряти строк/кількість завантажень, права на конкретний файл, актуальність дозволу та стан замовлення. Порожній список покупок і нуль результатів після фільтра — різні empty states.

Коли Woo дозволяє завантажувати, залежить від статусу та `Grant access to downloadable products after payment`. Для товарів, що одночасно Virtual і Downloadable, оплачені замовлення можуть автоматично завершуватися. Перевірити ці прапорці й політику доступу на тестових товарах; не імітувати її front-end умовою Paid. [Digital/downloadable products](https://woocommerce.com/document/digital-downloadable-product-handling/).

Фільтрація лише вже видимих шести позицій не є пошуком серед усіх 48. Або сервер фільтрує весь дозволений набір із пагінацією, або клієнт отримує весь дозволений набір. Новий filter/search скидає пагінацію; кількість показаних/загальних результатів перераховується.

Для collection окремо перевірити доступ до всіх обіцяних файлів і правила додавання файлів у майбутньому. Не припускати, що доданий пізніше downloadable file автоматично з’явиться у всіх старих замовленнях.

## 11. Каталог, пошук і сторінки товарів

### 11.1. Catalog filters та Load more

`pfilter.js` відкриває dropdown, рахує checkbox selections і змінює текст radio sort. `mobile-filter.js` відкриває mobile panel; `searchbody.js` переносить ті самі DOM-фільтри між desktop/mobile. Вони не виконують product query.

Інтеграція:

1. Замінити `form[]`, `option`, demo values й counts на реальні taxonomies/attribute/ordering значення.
2. Зберігати один канонічний стан фільтрів. Якщо desktop/mobile дублюються — синхронізувати їх; у search вже використовується перенесення тих самих controls.
3. Перетворити query у дозволений серверний пошук; не підставляти довільний SQL/мета-поле з браузера.
4. При зміні filter/sort скинути page/cursor; при Load more додати наступну порцію без дублів.
5. Увімкнути loader тільки потрібного списку; нова відповідь має замінювати стару лише якщо ще актуальна.
6. Оновити results count, selected labels, сторінку/cursor, кнопку Load more та URL/Back-навігацію відповідно до обраної реалізації.
7. При нулі результатів показати empty, при error — текст і retry, при вичерпанні сторінок прибрати/вимкнути Load more.

Наявні `href="#"` Load more — не пагінація. Натискання Reset/Clear у фільтрі має скидати і backend query, а не лише локальні checkbox.

### 11.2. Live search та search.html

Overlay відкривається через `.search-open-btn`; це вже працює. Search submit глобально зупиняє `src/js/app.js` для `.search__form`. Немає реального live query, а всі результатні картки й `+32 results` статичні.

Для пошуку додати debounce, мінімальну довжину за обраним UX, скасування/версії запитів, empty/error/loading, реальні product links і заповнений запит у повній search page. При clear зняти старий loading і прибрати неактуальні результати. Не вставляти untrusted search text/назву через unsafe HTML.

На `search.html` дві вкладки мають незалежні результати та loader. Перемикання таба саме по собі не виконує пошук. Не замінювати весь tabs root при кожній відповіді — це знищить handlers і зв’язки.

### 11.3. Product та collection

Замінити назви, ціни/sale, галереї, специфікації PSD, розміри, склад наборів, Related та Buy на реальні дані. Відрізняти зображення preview від платного downloadable file.

GLightbox обслуговує `.glightbox` усередині `[data-fls-lightbox]`; collection preview використовує Swiper і зупиняє autoplay при відкритті lightbox. Не додавати поверх них ще одну Woo gallery/lightbox на ті самі елементи.

Для product single у поточній розмітці немає `h1`; це окремий недолік, який слід виправити при інтеграції реальної назви товару. Collection title підганяється `fittext.js`, тому перевірити довгі назви після підстановки реальних даних.

## 12. Як відкривати й закривати модалки

### 12.1. Наявні confirmation dialogs

| Селектор | Що вже відкриває | Чого поки немає |
| --- | --- | --- |
| `#cart-remove-dialog` | Click `[data-cart-remove]` у головному cart | Серверного видалення item |
| `#cart-promo-remove-dialog` | `[data-cart-promo-remove]` | Видалення купона/перерахунку |
| `#payment-remove-dialog` | `[data-payment-action="remove"]` | Видалення конкретного токена |
| `#payment-default-dialog` | `[data-payment-action="default"]` | Зміни default токена |
| `[data-billing-leave-dialog]` | Guard перехоплює вихід зі зміненої billing-форми | Запам’ятованого destination і підтвердженого переходу |

Усі використовують `custom/confirmationmodal/confirmationmodal.js`, export `createConfirmationModal(dialog)`. Це ES export, **не** `window.createConfirmationModal`.

```js
import { createConfirmationModal } from '../components/custom/confirmationmodal/confirmationmodal.js';

function openPaymentRemovalDialog(triggerButton) {
  const dialog = document.querySelector('#payment-remove-dialog');

  if (!(dialog instanceof HTMLDialogElement)) {
    return false;
  }

  return createConfirmationModal(dialog).open(triggerButton);
}

function closePaymentRemovalDialog() {
  const dialog = document.querySelector('#payment-remove-dialog');

  if (dialog instanceof HTMLDialogElement) {
    createConfirmationModal(dialog).close();
  }
}
```

Функцію `openPaymentRemovalDialog(triggerButton)` можна викликати в потрібній точці власного сценарію; після підтвердженої дії — `closePaymentRemovalDialog()`. Готові кнопки з таблиці вже мають open handlers: не дублювати їх другим open handler без потреби. Для нової модалки створити справжній `<dialog>` із класом `confirmationModal`, title/description IDs, кнопкою `data-confirmation-cancel` та підключеними стилями. На своїй кнопці зареєструвати `click`, усередині викликати `confirmation.open(button)`.

Контролер повертає `{ open, close, destroy }`. Повторний виклик create для того самого DOM dialog повертає існуючий контролер через WeakMap. `open()` повертає boolean; `close()` запускає анімацію і **не повертає Promise завершення**. Якщо дія потрібна після фактичного закриття — слухати native `close` event.

Cancel і Escape закривають діалог, повертають фокус на opener, якщо він ще існує. Закриття чекає фактичної анімації, reduced motion враховано. Close-on-backdrop у контролері не реалізований. Під час незавершеної бізнес-операції інтеграція має визначити допустимість Cancel/Escape, а не припускати автоматичне скасування запиту.

### 12.2. Як підключити Confirm

На confirm-кнопці зараз немає action selector/result. Не шукати неіснуючий `data-confirmation-result` або подію `paymentMethodConfirm`. Додати власний стабільний атрибут у PHP-шаблоні, наприклад `data-wp-confirm`; це **новий атрибут інтеграції**, не наявна можливість верстки.

Зберегти контекст при відкритті: cart item key, coupon code, token ID чи destination. Після `showModal()` активним елементом стає Cancel, тому не визначати картку через `document.activeElement` уже після відкриття. Існуючий контролер не експортує openingTrigger; контекст прив’язує інтеграція.

Confirm handler: перевірити контекст -> не допустити подвійного submit -> виконати реальну дію -> синхронізувати UI -> `controller.close()`. При failure лишити модалку відкритою з помилкою та зняти busy. Якщо UI-element opener видалено, після native close призначити інший осмислений focus target.

Не додавати `open` атрибут вручну і не викликати `dialog.show()` замість `showModal()`: це інший режим поведінки. Збережений контролер відповідає за анімацію й фокус; raw `dialog.close()` їх частково обійде.

### 12.3. Search, mini-cart і mobile filters

Це інші UI-контролери, не confirmation dialogs:

- Search: штатна `.search-open-btn` відкриває overlay; `.search-close-btn` і Escape закривають. Публічного `window.openSearch()` немає. Для програмного виклику можна натиснути існуючу кнопку через її DOM `click()` або при адаптації виділити явний API. Зберігати inert/ARIA/body-lock/focus, не лише `search-open` клас.
- Mini-cart: `[data-mini-cart-toggle]`, `[data-mini-cart-close]`, outside click, Escape, вихід фокуса. Публічного `openMiniCart()` немає. Для відкриття після Add перевірити `aria-expanded` і натиснути toggle **лише якщо закритий**, інакше toggle закриє його.
- Mobile filter: `.mobile-filter__btn`, close, backdrop, Escape і swipe; публічного глобального API немає. Зберегти body lock.

### 12.4. Старий FLS Popup

`layout/popup/popup.js` — інша система. Вона ініціалізує `window.flsPopup` на load, якщо у HTML є `[data-fls-popup]`. Для неї виклик `window.flsPopup.open('popup')` шукає `[data-fls-popup="popup"]`; передавати значення атрибута, не `#popup`.

Поточні зібрані екрани не містять такого popup. У Contacts лишився `data-fls-form-popup="popup"`, але це не створює success-modal. Потрібно або реально додати/підключити FLS popup, або замінити success-поведінку на новий dialog/notice. Не намагатися керувати `<dialog class="confirmationModal">` через `flsPopup`.

## 13. Контент, контакти, підписка та спільна оболонка

Header/footer/menu повинні отримати справжні URL категорій, login/account/logout, social links і поточний cart badge. `href="#"` не є готовою дією. У картках `all_mockups.html`, `devices.html`, `search.html` є також `buyHref: "2#"` — це неіснуючий відносний маршрут, його теж замінити. Для залогіненого/гостя відмалювати відповідні CTA на сервері або синхронізувати з реальною сесією.

Contacts: `data-fls-form="ajax"`, action `php/sendmail` у source. Поточний PHP-приклад повертає `{ message }` навіть при невдалому send; generic form.js може прийняти це за успіх. Замінити на обрану WP/form-plugin обробку з однозначним результатом, серверною валідацією, видимим error/success і коректними іменами полів. Шаблонний PHPMailer не є WooCommerce email pipeline.

Поточні Contacts fields: `contact-name` -> `form[]`, `contact-email` -> `form[email]`, `contact-subject` -> `form[]`, `contact-message` -> `form[]`. Теми Select/Select 4 та числові values — наповнення макета. Зіставити їх із конкретними полями обраного обробника та реальними темами звернення; не вважати `form[]` готовим WP/form-plugin контрактом.

Subscribe: preview-форми нічого не підписують. Підключити обраний сервіс, його повторні/підтверджені підписки та помилки. Newsletter double opt-in не підтверджує customer account email і навпаки.

Юридичні вкладки використовують `data-fls-tabs-hash` і `#tab-0-0`…`#tab-0-3`; при збереженні цього шаблону не ламати індекси посилань Terms/License/Privacy. Тексти у верстці повторюються і є наповненням макета; затверджений контент надає власник. Blog cards на головній не означають, що порожні `blog.html`/`article.html` уже реалізовані.

## 14. Перевірки серверної інтеграції та експлуатації

Для кожної дії, що змінює дані: перевірити поточну сесію, належність ресурсу, право на дію, CSRF/nonce, серверну валідацію та фактичний результат. WordPress nonce не замінює авторизацію й не є гарантією одноразового платежу. [WordPress Nonces](https://developer.wordpress.org/apis/security/nonces/).

Не передавати REST consumer secret, SMTP credentials, приватний gateway key чи provider secret у JS/HTML. Не довіряти ціні, tax total, user ID, order ID і token ID тільки тому, що їх надіслав браузер. Для карток/паролів/challenges не вести client analytics/logs із їх значеннями.

Кошик, checkout, account, verification/reset results і відповіді з персональними даними не повинні потрапляти в чужий page/CDN cache. Перевірити поведінку після login/logout, із простроченим nonce, старою вкладкою й кількома одночасними запитами.

Read-only пошук можна скасовувати/ігнорувати. Для мутації кошика, збереження картки або оплати abort у браузері не доводить, що сервер нічого не зробив. Перед небезпечним повтором перечитати стан, застосувати передбачений сервером/gateway захист повторів.

AJAX-вставка нового HTML не запускає більшість компонентів повторно. Найменший ризик — залишати стабільні обгортки та їхні handlers, оновлюючи лише дані/списки. Для нових forms/selects/dialogs потрібна явна ініціалізація й cleanup; універсального `initAll(root)` зараз немає. Окремі рекомендації — в аудиті скриптів.

Перед завершенням інтеграції пройти [весь чекліст](woocommerce-acceptance-checklist.md) на staging з gateway test mode та доступом до тестової пошти. Успішний Vite build не підтверджує роботу WordPress, доставку листа, webhook чи оплату.
