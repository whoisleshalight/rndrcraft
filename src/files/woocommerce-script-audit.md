# Аудит скриптів RNDRCRAFT для інтеграції WooCommerce

Стан вихідного проєкту на 1 грудня 2026 року. Це аудит та план адаптації, **не повідомлення про вже виконану WordPress-інтеграцію**. Бізнес-обробники не змінювалися й скрипти не видалялися в межах підготовки документації.

Основний посібник: [Інтеграція з WordPress і WooCommerce](woocommerce-integration.md). Перевірка перед передачею: [чекліст](woocommerce-acceptance-checklist.md). Підключення конкретної сторінки: [карта ресурсів](woocommerce-assets-map.json).

## 1. Висновок про зайві скрипти

WooCommerce має замінити демонстраційні дані та серверні операції, але **не замінює автоматично** анімацію панелей, custom dialogs, header/menu, UI фільтрів, галереї й оформлення лоадерів.

Найважливіша межа: один власник submit/мутації. Залишити FLS presentation UI; дані та дії підключити до Woo. Якщо потрібний UI вже повністю забезпечує обраний Woo block/plugin, прибрати відповідний дубль FLS разом із залежними атрибутами/стилями, а не запускати два контролери на одному DOM.

Не видаляти модуль тільки тому, що в ньому один `import './component.scss'`: у поточній збірці він потрібний для включення CSS. Наявність великої бібліотеки в `package.json` не означає, що вона завантажується у браузері.

## 2. Що обов’язково опрацювати перед production

Позначення: **критично** — може дати фальшивий успіх, відкрити неправильний сценарій або залишити основну покупку непрацюючою; **важливо** — конфлікт/помилка інтеграції; **покращення** — подальше обслуговування UI. Відсутня backend-дія у статичній верстці — межа передачі, не доказ помилки WooCommerce.

| Пріоритет | Місце та факт у коді | Що зробити WP-розробнику |
| --- | --- | --- |
| Критично | `loginbody.html`: `data-login-demo`; recovery JS без endpoint переводить до success-state | Прибрати demo; підключити native recovery або реальний адаптер; показувати успіх лише після сервера |
| Критично | Основний login і registration мають `data-ui-preview-form` | Підключити login/register; саме видалення атрибута без обробника не реалізує їх |
| Критично | `emailconfirmationsection.js` лише імпортує CSS | Сервер перевіряє challenge та визначає result; сторінка сама не підтверджує email |
| Критично | `confirmationmodal.html`: Confirm — звичайний `type="button"`, без action/result | Додати власні confirm handlers для item/coupon/token/default/leave; врахувати контекст та помилку |
| Критично | `cartsummary.html`: Proceed to checkout — кнопка без обробника | Справжній checkout URL/перехід і реальний checkout |
| Критично | Buy у картках/collection та download/logout — preview links/buttons | Підключити продукт/варіант, Woo download permission та logout окремо |
| Критично | Payment inputs — макет, без корисних `name` | Замінити hosted fields/SDK gateway; не надсилати номер/CVC власним AJAX |
| Важливо | `countries.js` повністю замінює options і має зовнішній geo-IP fetch | При Woo country/state прибрати population/autodetect; не перезаписувати дозволені країни магазину |
| Важливо | `form.js` приймає JSON без явного `success: false`; помилка тільки в console | Посилити контракт/видиму обробку або використати адаптер WP/form plugin |
| Важливо | `php/sendmail/index.php` при send failure повертає лише `message` | Не вважати HTTP 200 доказом доставки; замінити WP-обробкою з явним результатом |
| Важливо | `accountform.js` завжди перехоплює submit та очікує свій JSON | Обрати адаптер або native Woo handler; не залишати два submit owners |
| Важливо | `billingsection.js` не зберігає intercepted destination, не експортує `markSaved/allowNavigation` | Доопрацювати guard для AJAX/Leave або використовувати native POST з redirect |
| Важливо | `downloadssection.js`, `orderssection.js`, `accountpagination.js` — тільки SCSS | Реалізувати запити/серверний render, filters, counts, empty та Load more |
| Важливо | `src/js/app.js` блокує `.search__form` submit | Для реального пошуку замінити/адаптувати цей handler |
| Важливо | Частина модулів працює лише під час import або `window.load` | Не очікувати автоматичної ініціалізації AJAX-вставки й late-loaded modules |
| Важливо | CSS внутрішніх сторінок залежить від `data-fls-loaded` | Зберегти стартовий lifecycle або узгоджено прибрати hide-on-load; уникнути білого/невидимого екрана |
| Важливо | Старий WP scaffold підключає інші назви chunks | Підключати ресурси за поточною збіркою; `app.min.js` не універсальний entry |
| Узгодити | `newsletter` required і маркетингове `-15%` | Зафіксувати продуктову політику та реалізувати її на сервері |
| Покращення | Глобально `_form-focus` і локально `--form-focus` | Є дублювання обробки focus; при очищенні перевірити CSS-залежності обох систем |
| Покращення | `searchfield.js` чистить value без input/change event | Для live filtering передбачити очищення query/результатів за clear |
| Покращення | Не всі custom overlays мають focus trap | Перевірити Tab/Shift+Tab у Search/mobile menu/filter; `aria-modal` саме не утримує фокус |
| Покращення | `product-single` без h1; blog/article порожні; `order-details.html` відсутній | Закрити ці прогалини при інтеграції/додатковій верстці, не залишати биті CTA |

Перевірка внутрішніх посилань production HTML також знайшла `2#` у `all_mockups.html`, `devices.html`, `search.html` і відсутній `order-details.html` у Dashboard/Orders. Це не WordPress endpoints: замінити на реальні product/purchase/order URL. Окремо опрацювати численні `href="#"`, які не потрапляють до перевірки на відсутній файл, але лишаються placeholders.

## 3. Підключення і межі повторної ініціалізації

У `template_modules/scripts.js` build-плагін сканує HTML на `data-fls-{module}` і додає module scripts. Регулярні вирази можуть збігатися з префіксними атрибутами: наприклад, `countries-locale` достатньо для підключення countries plugin, хоча його runtime працює тільки з `data-fls-select-countries-auto`.

Тому не робити висновок про працюючу бізнес-функцію лише з атрибута чи присутнього chunk. Перевіряти runtime коду та фактичні DOM targets. Реальні dependency imports також важливі: `confirmationmodal` викликається іншими модулями без власного `data-fls-confirmationmodal`.

Більшість модулів прив’язана до наявного DOM:

- `querySelectorAll(...).forEach(...)` на рівні модуля — знаходить тільки поточні елементи.
- `window.addEventListener('load', ...)` — не спрацює, якщо модуль уперше завантажили після load без readyState fallback.
- ESM import того самого URL вдруге **не виконає модуль повторно**. Додавання випадкового query до URL заради reinit створює ризик подвійних handlers.
- `import.meta.hot.dispose` — cleanup у Vite dev, не система lifecycle для Woo AJAX fragments.

Для звичайної повної PHP-навігації компоненти ініціалізуються в новому документі. Для AJAX-оновлень зберігати wrapper/control nodes або при адаптації надати явні idempotent `init(root)`/`destroy()` там, де справді потрібна заміна компонента. Не викликати всі ініціалізатори глобально після кожної cart fragment update.

## 4. Runtime модулі, які залишити або адаптувати

Шляхи нижче відносно `src/components/`, якщо не вказано інше.

### 4.1. Акаунт, форми та billing

| Модуль | Що робить зараз | Рішення для Woo |
| --- | --- | --- |
| `forms/_functions.js` | `formValidate`: getErrors/addError/removeError/focusFirstError/formClean, match паролів, mask completeness | Можна залишити як presentation validation; сервер перевіряє повторно |
| `forms/form/form.js` | Capture validation, preview/native/ajax/dev режими, `formSent`, reset, selectCallback | Залишити потрібну валідацію; submit-частину підпорядкувати одному адаптеру |
| `custom/accountfield/accountfield.js` | Show/hide password, aria-pressed/label, приховування після reset | Залишити; не додавати другий password toggle від плагіна на ті самі поля |
| `custom/accountform/accountform.js` | AJAX save account/password через dataset endpoint, top-level success, feedback, busy | Адаптувати або прибрати при native Woo save; без URL він явно показує, що не зберіг |
| `custom/loginbody/loginbody.js` | Hash views, recovery/resend/reset adapter, abort при view change, очищення паролів/фокус | Залишити presentation logic; прибрати demo й адаптувати challenge/response до WP |
| `custom/accountsidebar/accountsidebar.js` | Mobile account nav, aria/inert, resize/Escape/focus | Залишити; logout цей модуль не виконує |
| `custom/billingsection/billingsection.js` | Company panel, disabled fields, unsaved guard, beforeunload | Залишити UI; адаптувати guard destination/saved-state і реальний submit |
| `custom/paymentmethods/paymentmethods.js` | Open/collapse Add form, Cancel/Escape, preview masks, відкриття Remove/Default dialogs | Залишити оболонку; hosted fields і business actions gateway окремо |
| `forms/select/select.js` | Custom select, search, hidden native select, `window.flsSelect`, `selectBuilt`, `selectCallback` | Один renderer: FLS або Woo SelectWoo/інший plugin. Не обидва |
| `forms/select/plugins/countries.js` | Local list options, geo-IP fetch для порожнього auto-select, `selectCountryInitialized` | Замінити для Woo billing/checkout, щоб Woo керував країнами/state |
| `forms/select/helpers/country-accessibility.js` | Keyboard/combobox/listbox поведінка для FLS country select | Потрібний, якщо лишається відповідний FLS countries UI; не керує SelectWoo |

`data-fls-form` перевіряє всі придатні input/textarea/select, а не лише `required`. Не ставити його автоматично на весь native checkout із gateway controls. Поля hosted iframe недоступні такому валідатору; їх перевіряє SDK.

### 4.2. Кошик та модальні підтвердження

| Модуль | Що робить зараз | Рішення |
| --- | --- | --- |
| `custom/confirmationmodal/confirmationmodal.js` | Export `createConfirmationModal`; WeakMap controllers; open/close/destroy, Escape/Cancel, animation/focus | Залишити як є для UI; бізнес-дію додати окремо |
| `custom/cartremoveconfirmation/cartremoveconfirmation.js` | Delegated click у наявному cart root, назва в modal description | Залишити при стабільному root; додати item key і confirm action |
| `custom/cartpromoremoveconfirmation/cartpromoremoveconfirmation.js` | Click конкретної знайденої Remove code кнопки, відкриття діалогу | Після заміни trigger потрібний rebind або делегування при адаптації |
| `custom/cartsummary/cartsummary.js` | GSAP open/close details Promo code, reduced motion, inert/focus | Залишити для панелі; не рахує знижку і не обробляє submit |
| `custom/minicart/minicart.js` | Toggle/outside/Escape/focusout; MutationObserver loading class -> aria-busy/inert | Залишити wrapper/body/box; дані та totals синхронізує Woo |

`createConfirmationModal` можна отримати повторно для наявного DOM dialog: це не створює ще один контролер. Але business Confirm handler можна випадково підписати двічі — idempotency інтеграції все одно потрібна.

Після заміни всього mini-cart fragment старий listener/observer лишиться на старих елементах, а новий UI автоматично не запуститься. Або оновлювати `.menu-mini-cart__box` і footer/badge у стабільній оболонці, або зробити явний component lifecycle.

### 4.3. Пошук і фільтри

| Модуль | Фактична поведінка | Чого немає |
| --- | --- | --- |
| `custom/search/search.js` | Open/close Search overlay, Escape, body lock, inert/ARIA, return focus | Search requests, debounce, results, public exported API, focus trap |
| `custom/searchfield/searchfield.js` | Clear value та focus input | Події input/change після очистки, запиту/filtering |
| `custom/searchbody/searchbody.js` | Переносить однакові `.pfilter` DOM nodes між desktop/mobile | Запитів за query і tabs |
| `custom/pfilter/pfilter.js` | Dropdown, labels sort, selected checkbox count, outside close | Backend filters, results counts, pagination; Escape handling тут не реалізоване |
| `custom/mobile-filter/mobile-filter.js` | Open/close panel, body lock, Escape/backdrop, swipe, close на desktop breakpoint | Виконання/синхронізації product queries; окремого focus trap |
| `layout/tabs/tabs.js` | Вкладки, hidden state, hash init, optional slide, legal header text | Автоматичного запиту результатів; універсального reinit lifecycle |

Для filters читати реальні значення controls; UI-лічильник «3 selected» не є кількістю знайдених товарів. У Search і mobile filter є глобальні querySelector припущення про один компонент; кілька незалежних overlays потребують адаптації.

### 4.4. Оболонка та медіа

| Модуль | Для чого залишити | Зауваження |
| --- | --- | --- |
| `src/js/app.js` | `addLoadedAttr/addTouchAttr`, `--vh`, `_typed`, focus states | Переробити загальне search submit interception, якщо підключається реальний search |
| `src/js/common/functions.js` | Body lock, slide helpers, loaded/hash functions | Це залежність багатьох модулів; не прибирати цілком через неактивні helpers |
| `layout/header/header.js` | Menu ARIA observer, Escape, close на breakpoint | Не працює як авторизація/динамічний cart count |
| `layout/header/plugins/scroll/scroll.js` | Header background/show state, scroll/pageshow sync | Залишити для fixed header |
| `layout/menu/menu.js` | Mobile menu toggle і body lock | Перевірити Tab-поведінку; не заміна account auth |
| `layout/dynamic/dynamic.js` | Responsive переміщення елементів за data attributes | Зберегти targets/classes; не замінювати під час роботи їх DOM навмання |
| `effects/scrollto/scrollto.js` | Legal navigation/anchor scrolling | Не використовувати hash для перевірки токена/оплати |
| `effects/marquee/marquee.js` | Лента зображень collection, CSS animation, ResizeObserver/clones | Стосується presentation; при видаленні marquee root потрібен cleanup у новому lifecycle |
| `custom/fittext/fittext.js` | Підгонка collection title через DOM measurement/observers/fonts | Працює і з оновленням тексту в тому самому node; немає публічного destroy, перевірити довгі назви |
| `custom/lightbox/lightbox.js` | Один export `lightbox` GLightbox для `.glightbox` | Не накладати паралельно Woo/lightGallery/Fancybox на ті самі links |
| `custom/collection-preview/collection-preview.js` | Swiper navigation/pagination/autoplay, stop/resume на lightbox open/close | Після повної заміни slider потрібна init/destroy адаптація |
| `custom/webpreloader/webpreloader.js` | Прогрес eager images/fonts/load до `data-fls-loaded` | Залишити лише для наявного page preload сценарію; не застосовувати до AJAX оплати |

У collection preview використовується GSAP? Ні: цей модуль використовує **Swiper**. GSAP у поточному бізнес-UI безпосередньо використаний у `cartsummary.js` для анімації панелі. Видалення `effects/gsap/gsap.js` не видалить цей import і не замінить потребу зібрати GSAP-залежність.

## 5. Модулі, які лише підключають стилі

Ці файли не реалізують Woo actions. Вони не «зайві» для поточного механізму CSS-збірки.

### Custom components

- Account/layout primitives: `accountbutton`, `accountheading`, `accountlayout`, `accountlistheading`, `accountpagination`, `asettingssection`, `dashboardsection`, `downloadssection`, `orderssection`, `ordertable`, `purchaseproduct`.
- Cart primitives/sections: `cartempty`, `cartlayout`, `cartproduct`, `curtsinglesection`, `curtsinglenodatasection`.
- Catalog/cards: `catalog`, `catalogitems`, `catalogloader`, `collection-card`, `collection-info`, `collection-main`, `collectionitems`, `pagefilter`, `product-card`, `product-details`, `product-single-collection-info`, `featured-collections`, `more-products`.
- Content and shared appearance: `background`, `banner`, `blog`, `breadcrumb`, `buttons`, `categories`, `documentbody`, `emailconfirmationsection`, `formloader`, `home-hero`, `pnfsection`, `registrationsection`, `section-actions`, `section-heading`, `sectioncontacts`, `social`, `social-links`, `subscribe`, `topsection`, `trending`, `typography`.

`product-single-collection-info.js` додатково імпортує стилеві модулі collection-info/product-details. `registrationsection.js` імпортує login SCSS, а не recovery JS. Наявність login-стилів на реєстрації не означає, що там працює `loginbody.js`.

У `catalogitems`, `collectionitems`, `documentbody`, `pagefilter`, `sectioncontacts`, `topsection` є невикористані імпорти `addTouchAttr/addLoadedAttr/isMobile/FLS`; їх можна прибрати у майбутньому локальному cleanup. Не видаляти потрібний SCSS import. Аналогічний scaffold є у неактивному `pmultifilter`.

### Forms, layout та page wrappers

`forms/checkbox`, `forms/radio`, `forms/input` і `layout/footer` у поточних JS не реалізують business interactions. Checkbox/radio взаємодіють нативно, решту роботи виконують валідатор/фільтри.

`components/pages/{404,asettings,billing,cartsingle,cartsinglenodata,dashboard,downloads,home,login,orders,registration}/*.js` — коментарі/порожні wrappers, без окремої бізнес-логіки. `templates/main/main.js` і `templates/inner/inner.js` також не є повним application bootstrap для WordPress. Не шукати у них приховану оплату або реєстрацію.

`custom/more-collections/more-collections.js` імпортує стилевий featured-collections та свій SCSS; у поточних основних екранах окремий more-collections module не потрібний. `custom/pmultifilter/` — резервний стилевий scaffold, не серверна багатокритеріальна фільтрація.

## 6. Шаблонні модулі, які зараз не потрібні магазину

Наведене нижче присутнє у вихідному FLS-шаблоні, але не має активного використання у поточних зібраних основних екранах. **Не підключати «все з папки» у WordPress.** Видаляти з репозиторію необов’язково; для production достатньо не включати в entry. Якщо додається нова сторінка, перевірити залежності ще раз.

| Файли/група | Призначення шаблону | Рішення |
| --- | --- | --- |
| `forms/addtocart/` | Локальний лічильник і fly-image, без Woo | Не використовувати для справжнього cart; замінити Woo cart action |
| `forms/quantity/` | Локальний +/- quantity | Лише якщо буде потрібна кількість; вона все одно потребує Woo update |
| `forms/button/` | Заготовка іншого button component | Поточні кнопки оформлені custom/buttons і accountbutton |
| `forms/datepicker/`, `forms/range/`, `forms/rating/` | Календар, slider, rating | Не включати без конкретного UI/use case |
| `forms/novaposhta/` | Шаблонна інтеграція доставки | Для поточного цифрового магазину не потрібна; не є Woo shipping integration |
| `forms/input/plugins/autoheight.js`, `mask.js`, `vewpass.js` | Опційні FLS input plugins | Не включати без атрибутів використання; account password toggle та payment masks уже мають інші owners |
| `effects/preloader/` | Старий FLS page preloader/localStorage | Вимкнений; не запускати паралельно з custom/webpreloader |
| `effects/darklite/` | Theme selection/localStorage | Немає активного перемикача теми; не плутати із сесією користувача |
| `effects/cursor/`, `mouse/`, `parallax/`, `ripple/`, `zoom/` | Опційні візуальні ефекти | Не включати без потреби |
| `effects/gsap/`, `splittype/`, `tippy/`, `watcher/`, `screenshot/` | Опційні animation/tooltip/observer/screenshot modules | Не потрібні автоматично тільки через встановлені залежності |
| `layout/beforeafter/`, `chart/`, `digcounter/`, `fullpage/` | Шаблонні visual widgets | Не включати у поточні екрани |
| `layout/gallery/gallery.js` | Інша gallery integration | Поточні product previews використовують custom/lightbox GLightbox |
| `layout/grid/`, `masonry/`, `showmore/`, `slider/`, `spollers/` | Додаткові layout/UI компоненти | Не замінюють server pagination; collection preview має свій Swiper |
| `layout/map/map.js`, `_settings.js` | Google Maps template | Немає активної карти; не публікувати випадкові ключі з шаблонів |
| `layout/popup/` | Стара FLS popup system | Не потрібна для нових confirmation dialogs; для Contacts success або додати її повністю, або прибрати старий атрибут і обрати notice/dialog |

Не переносити на production шаблонні `src/php/sendmail`, `src/php/telegram`, vendor PHPMailer, Pug/React/Vue examples і Docker/FLS WP dev-tools як частину фронтенд-магазину, якщо обробку забезпечує WordPress. Спершу перевірити серверну схему розгортання; це не вказівка видалити їх зі спільного репозиторію.

## 7. Запити, сховища, події та публічний API

### 7.1. Мережеві запити

| Джерело | Що може відправляти зараз | Статус |
| --- | --- | --- |
| `forms/form/form.js` | POST/FormData за action лише в `ajax` режимі | Активний у Contacts; потребує WP-адаптації |
| `custom/accountform/accountform.js` | POST на dataset endpoint | Endpoint порожній, тому реального save зараз немає |
| `custom/loginbody/loginbody.js` | Recovery POST на dataset endpoint | URL не задані; demo імітує прийнятий request/reset |
| `forms/select/plugins/countries.js` | GET `https://api.country.is/` для порожнього auto-country | Активна можливість на billing; таймаут 8 секунд; замінити Woo country workflow |
| `forms/novaposhta/` | Запити шаблонного shipping module | Не підключений у поточних основних екранах |

У поточному бізнес-UI немає fetch для product query, add-to-cart, coupon, payment methods, checkout, orders або download permissions. Не вигадувати існування `/api/cart`, `/api/billing`, `/api/payments` тощо. URLs і авторизацію інтеграції формує WP-розробник з обраного механізму.

### 7.2. Browser storage

Активний account/cart/billing UI не зберігає користувача, картки, купони чи покупки в localStorage/sessionStorage. Demo fixtures приходять із HTML locals. Recovery email живе лише у змінній до reload.

localStorage є у неактивних `effects/preloader` та `effects/darklite` для їх власних налаштувань. Це не механізм авторизації й не доказ збереження даних.

### 7.3. Події, на які справді можна спиратися

| Подія/API | Де та що означає |
| --- | --- |
| `formSent`, `event.detail.form` | Generic form handler прийняв результат і викликає clean; сам по собі не доказ paid/save |
| `selectCallback`, `event.detail.select` | Document custom select callback після вибору; не заміна всіх Woo country events |
| `selectBuilt` | Bubbling event на original select після перебудови FLS UI |
| `selectCountryInitialized` | Bubbling event на country select після auto-default; billing guard коригує snapshot |
| `slideUpDone`, `slideDownDone`, `event.detail.target` | Завершення FLS slide animation |
| Native dialog `cancel` / `close` | Escape/cancel lifecycle та фактичне закриття `<dialog>` |
| `createConfirmationModal(dialog)` | ES export -> `{ open, close, destroy }` |
| `window.flsSelect` | Instance FLS select після load, зокрема `selectBuild(originalSelect)` для вже ініціалізованого поля |
| `lightbox` | ES export із `custom/lightbox/lightbox.js`; його API належить GLightbox |
| `window.flsPopup` | Лише якщо підключена стара popup system і є її markup |

Не існує готових `window.openConfirmationModal`, `window.openMiniCart`, `window.saveBilling`, `paymentMethodConfirm`, `cartUpdated`, `billingSaved` чи універсального `initAll`. Якщо WP-адаптер додасть їх, це новий API, який треба описати й підтримувати окремо.

## 8. Що адаптувати у самих скриптах, а що залишити серверу

| Потреба | UI адаптація | Серверна частина |
| --- | --- | --- |
| Зберегти billing через AJAX | Додати явний saved snapshot API та notices/busy | Перевірити й зберегти адресу |
| Leave page | Запам’ятати URL, confirm, одноразово дозволити navigation | Дозволений redirect, якщо його визначає сервер |
| Remove/default card | Контекст токена, busy/error, refresh list | Owner/nonce/gateway operation/token persistence |
| Remove item/coupon | Контекст item key/code, dialog, результати | Мутація Woo-сесії й totals |
| Product search/filter | Debounce/версії/cancel, loader, rendering | Product query, allowed filters, pagination |
| Login/register/reset | Показ server errors і дозволений view/redirect | Сесія, акаунт, challenge, rate limit і листи |
| Downloads | Реальний link/disabled reason, category/search/counts | Permissions, строки/ліміти, безпечна видача файла |
| Оплата | Підключення gateway UI/checkout state | Платіж, webhook, order status, idempotency |

## 9. Межі перевірки

Проаналізовані вхідні HTML, секції, форми, модалки, активні UI-модулі, шаблонні runtime modules, збірка та WP scaffold. Інвентаризація охопила 28 вхідних сторінок і 136 component JS-файлів поза WordPress scaffold; два загальні JS дають 138 файлів для синтаксичної перевірки.

`node --check` цих 138 JS перевіряє синтаксис, а не роботу у браузері. Production build перевіряє складання, а не оплату/листи/авторизацію. У репозиторії немає підключеного WooCommerce магазину та встановленого gateway, тому інтеграційні сценарії потрібно виконати за чеклістом на staging.

У `package.json` немає окремих lint/test scripts. Не вважати відсутність таких перевірок доказом відсутності runtime конфліктів. Поточні встановлені версії для передачі: Vite 7.3.1, GSAP 3.14.2, Swiper 12.1.2, Inputmask 5.0.9, GLightbox 3.3.1; при встановленні триматися lock-файла.
