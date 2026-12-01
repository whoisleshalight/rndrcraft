# Чекліст приймання інтеграції RNDRCRAFT

Виконувати на staging після підключення WordPress, WooCommerce та обраного gateway. Усі пункти нижче початково **не перевірені на WooCommerce**. Галочка означає фактично виконану перевірку, а не наявність розмітки чи запланованої задачі.

Порядок реалізації: [основний посібник](woocommerce-integration.md). Межі чинних скриптів: [аудит](woocommerce-script-audit.md).

## 1. Підготовка

- [ ] Зафіксовані версії WP, Woo, теми й gateway; визначені classic/block checkout та спосіб підключення assets.
- [ ] Узгоджені guest checkout, email verification, auto-login, правила повторної покупки, ліцензії й collection access.
- [ ] Узгоджені валюта, tax/VAT, дозволені країни, email provider і newsletter consent.
- [ ] Увімкнений gateway test mode, використовуються тестові дані provider; тестування не списує реальні кошти.
- [ ] Є два тестові customers A/B, гість, користувач без покупок і користувач із підтвердженою/непідтвердженою адресою.
- [ ] Є товари: virtual+downloadable, collection із кількома файлами, sale/free товар за наявності такого сценарію, недоступний товар.
- [ ] Є купони: чинний, прострочений, з лімітом, із product/user обмеженням; їхні правила відомі тестувальнику.
- [ ] Є тестова адреса пошти для перевірки отримання листів і доступ до журналу test gateway/webhook без card secrets.
- [ ] Визначено, які відсутні екрани беруться зі штатного Woo: checkout, order received, view order, order pay, registration check-email.

Для кожного нетривіального платежу/помилки зберігати результат перевірки: сценарій, order ID, очікуваний/фактичний статус, тестовий transaction reference та скриншот UI. Не записувати паролі, повний номер картки, CVC, reset/verification challenge або приватні ключі.

## 2. Ресурси й первинне завантаження

- [ ] `npm run build` успішний; файли передачі не змішані з іншою версією збірки.
- [ ] JS/CSS кожного PHP-шаблону зіставлені з `dist`/картою ресурсів; усі імпорти chunks доступні.
- [ ] Немає 404 для JS, CSS, fonts, icons, images і module imports; немає runtime errors у console.
- [ ] WordPress не підключає одночасно всі page entry та не дублює спільні модулі через різні URL/query.
- [ ] Module scripts зберегли `type="module"`; optimizer не відкладає critical bootstrap до взаємодії.
- [ ] Головна показує webpreloader і завершує його після load; внутрішні сторінки стають видимими через `data-fls-loaded`.
- [ ] Повільна мережа/помилка зображення не залишає сторінку в нескінченному page loading.
- [ ] Перевірений сценарій заблокованого/пошкодженого JS: fallback не залишає весь важливий вміст назавжди невидимим.
- [ ] Не активований старий FLS preloader паралельно з webpreloader.
- [ ] Немає публічних посилань на localhost, `.html` preview routes або відсутні `order-details.html`.
- [ ] `index.html` і `home.html` не стали двома canonical головними.
- [ ] 404 повертає HTTP 404; Home/All mockups працюють.
- [ ] Службові `pages2`, `_components`, Markdown/JSON docs не стали production-сторінками для відвідувачів.

## 3. Реєстрація та підтвердження адреси

- [ ] Неповні поля, неправильний email, короткий пароль дають локальні помилки без запиту й лоадера.
- [ ] Сервер відхиляє невалідні дані також при обході JS.
- [ ] Валідна реєстрація створює одного customer; подвійний click/Enter не створює дубль.
- [ ] Дублікат email/інша помилка відображаються в UI, а не лише в console.
- [ ] При request failure busy знімається, форма не повідомляє про створення акаунта.
- [ ] `data-ui-preview-form` прибраний саме там, де вже працює реальна обробка.
- [ ] Newsletter checkbox поводиться відповідно до погодженої вимоги, а не випадкової preview `required: true`.
- [ ] Якщо ввімкнена verification, після реєстрації показано очікування листа, а не Your email is confirmed.
- [ ] Verification email фактично надходить і містить робочий production/staging URL відповідного середовища.
- [ ] Після створення акаунта й помилки доставки повторний запит не створює другого customer.
- [ ] Валідний verification-link змінює verified-state на сервері й показує success.
- [ ] Підроблений, неповний і прострочений link показують error і не змінюють акаунт.
- [ ] Повторне відкриття використаного link обробляється осмислено за правилами verification system.
- [ ] Старий link не підтверджує нову адресу після її зміни.
- [ ] Пряме відкриття success URL без challenge нічого не підтверджує й не відкриває захищені сторінки.
- [ ] Вхід/checkout непідтвердженого customer дозволений або заблокований згідно з погодженою політикою.
- [ ] Success CTA відповідає фактичній сесії: Log in, якщо потрібно увійти; інша дія, якщо auto-login вже відбувся.
- [ ] Error CTA веде у login/support; якщо потрібен resend verification, він реалізований окремо, має rate limit і не використовує password-reset resend.

## 4. Login, logout і recovery

- [ ] Основний login перевіряє справжні WP credentials, а не лише локально валідний email/password.
- [ ] Помилковий пароль показує коректне повідомлення; busy/disabled знімаються.
- [ ] Remember впливає на сесію входу; не підписує на newsletter і не зберігає картку.
- [ ] Після входу з checkout/Downloads користувач повертається до дозволеної потрібної сторінки, кошик зберігається.
- [ ] Зовнішній/підроблений return URL не призводить до небезпечного redirect.
- [ ] Log out завершує серверну сесію, оновлює header та припиняє доступ до приватних даних.
- [ ] Back/reload після logout не показує чужі кешовані account дані.
- [ ] У production немає `data-login-demo`.
- [ ] Forgot password відкриває правильний view; `#check-email` стосується recovery, не account verification.
- [ ] Request recovery надсилає реальний лист; повідомлення не розкриває сторонньому, чи існує email.
- [ ] Resend працює, не запускає паралельні requests і обмежений сервером.
- [ ] Прямий `#check-email` після reload не створює ілюзію збереженого email; дія Resend поводиться зрозуміло.
- [ ] Reset challenge перевіряється сервером; одного hash `#reset-password` недостатньо.
- [ ] Перевірені valid/expired/malformed/used reset links та узгоджено їх HTTP/error-to-view mapping.
- [ ] Неправильне password confirmation дає помилку поля.
- [ ] Password updated показується тільки після реального збереження; вхід із новим паролем працює.
- [ ] Старий пароль і повторне застосування використаного challenge не дають повторного дозволеного reset.
- [ ] Перемикання views очищає паролі й revealed-state, не застосовує застарілу відповідь до нової картки.

## 5. Account Settings

- [ ] Дані personal information належать поточному користувачу; немає Alex/Morgan/example email у production.
- [ ] Обрано один save workflow: account AJAX adapter або native Woo, без подвійних submit requests.
- [ ] Порожній/неправильний endpoint не створює фальшиве «збережено».
- [ ] Save personal info справді змінює дані; після reload вони зберігаються.
- [ ] Помилка/duplicate email зберігає введення й показує текст.
- [ ] Зміна account email та потреба повторної verification узгоджені; це не зміна всіх історичних billing emails.
- [ ] Зміна пароля перевіряє current password на сервері та збіг нового/confirmation.
- [ ] Після password success поля очищені; UI й сесія відповідають політиці WP.
- [ ] Немає відправки паролів у logs/analytics чи залишених password values у HTML.

## 6. Billing address та незбережені зміни

- [ ] Billing page доступна лише дозволеному customer і відображає його реальні дані.
- [ ] Немає вкладених forms: billing save і add payment method незалежні.
- [ ] Individual/Company checked відповідає збереженому значенню після reload.
- [ ] Company panel розгортається/згортається, keyboard focus не залишається всередині inert-панелі.
- [ ] Company name обов’язкове тільки за потрібної умови; VAT правила відповідають встановленому tax plugin.
- [ ] Після переходу Company -> Individual сервер осмислено обробляє попередні company/VAT дані.
- [ ] Country options відповідають дозволеним країнам Woo; локальний countries.js їх не перезаписує.
- [ ] Збережена країна не замінюється geo-IP відповіддю.
- [ ] Зміна країни правильно перебудовує state/region, postcode та required-поля.
- [ ] Country/state custom select ініціалізований рівно одним renderer, не FLS + SelectWoo одночасно.
- [ ] Країна/штат/індекс перевіряються сервером, навіть якщо JS вимкнений.
- [ ] Save billing має nonce/службові поля реального Woo workflow і захист повторного submit.
- [ ] Успішний Save -> reload показує збережену адресу; guard більше не попереджає про щойно збережені значення.
- [ ] Невдалий Save лишає дані, знімає busy і не скидає unsaved-state.
- [ ] Редагування профілю не переписує реквізити вже створених orders без окремої свідомої дії.
- [ ] Незмінена форма не показує Leave modal при навігації.
- [ ] Змінена форма показує Leave without saving; Keep editing/Escape повертають до введення.
- [ ] Leave page переходить саме на натиснутий URL, а не на випадковий попередній target.
- [ ] Підтверджений Leave не породжує ще одне зайве browser warning від того самого guard.
- [ ] Reload/закриття вкладки зі змінами перевірені; native accepted submit не блокується помилково.
- [ ] При AJAX save початковий snapshot оновлюється лише після серверного успіху.
- [ ] Відсутність company fields у FormData через disabled не призводить до неочікуваного збереження старих реквізитів.

## 7. Збережені payment methods

- [ ] Empty / одна Default / кілька карток / розгорнута add-form рендеряться з одних серверних даних.
- [ ] У UI тільки дозволені метадані: brand, last4, expiry, default; немає PAN/CVC/provider secret.
- [ ] Preview payment inputs замінені на справжній gateway UI; Inputmask не втручається в hosted fields.
- [ ] Add payment method не списує суму кошика й не створює paid order.
- [ ] Add submit використовує один gateway workflow; FLS generic AJAX не надсилає другий запит.
- [ ] Успішне додавання з’являється після серверного підтвердження та зберігається після reload.
- [ ] Test decline, SDK error, 3DS required, cancel 3DS і network failure не створюють фальшиву картку.
- [ ] Overlay не закриває 3DS challenge; Cancel/Escape не залишає завислі iframe/обробники.
- [ ] Після невизначеного результату Add виконується синхронізація перед повтором, а не безумовне дублювання.
- [ ] Remove dialog запам’ятовує правильний token ID; підтвердження виконує реальну дію.
- [ ] Customer A не може видалити або зробити default token customer B, навіть підмінивши ID у запиті.
- [ ] При Remove error картка лишається, помилка видима, retry доступний.
- [ ] Видалення останнього методу показує empty state.
- [ ] Видалення default узгоджено з gateway; нова default-позначка відповідає серверу.
- [ ] Make default змінює рівно потрібний метод, зберігається після reload і не списує кошти.
- [ ] Default не перезаписує мовчки вибір користувача у вже відкритому checkout.
- [ ] Подвійний Confirm не створює дві операції; focus після видалення повертається на наявну осмислену кнопку.

## 8. Кошик і купони

- [ ] Buy на кожному типі product/collection пов’язаний із реальним ID/variant/license, а не `#`.
- [ ] Ціна й можливість покупки перевіряються Woo; підміна ціни у браузері ігнорується.
- [ ] Add to cart працює для гостя й customer відповідно до політики магазину.
- [ ] Mini-cart badge/items/subtotal і головний cart узгоджені; демо 6/$72 та 2/$30 прибрані.
- [ ] Закритий mini-cart недоступний для Tab; toggle/Escape/outside click/focusout працюють.
- [ ] `--loading` на mini-cart body вмикається й вимикається; новий fragment не втрачає handlers.
- [ ] Add/Remove error знімає busy, не залишає хибного badge й зберігає зрозумілий попередній стан.
- [ ] Remove основного cart і Remove mini-cart обидва інтегровані.
- [ ] Видалення використовує cart item key; однакові товари з різною ліцензією/варіантом не плутаються.
- [ ] Cancel у Remove dialog нічого не видаляє; Confirm видаляє тільки обрану позицію.
- [ ] Видалення останнього товару показує empty cart і коректний mini-cart state.
- [ ] Coupon Apply справді перевіряє Woo coupon; WELCOME10 не hardcoded алгоритм.
- [ ] Invalid/expired/restricted/usage-limit coupon показує помилку без фальшивої знижки.
- [ ] Повторне Apply/видалення товару перераховують сумісність купона та totals.
- [ ] Remove code через Confirm реально скасовує потрібний coupon і перераховує суми.
- [ ] Вартість, валюта, податки та rounding беруться з Woo, а не рахуються з тексту `$...`.
- [ ] Після reload, зміни сесії й у кількох вкладках відновлюється актуальний cart state.

## 9. Checkout, оплата та замовлення

- [ ] Proceed to checkout веде на реальний checkout; це не billing/add-card екран.
- [ ] Для порожнього/невалідного кошика перехід обробляється коректно.
- [ ] Guest/account/verification вимоги виконуються без втрати кошика та return URL.
- [ ] Billing profile заповнює checkout початковими значеннями, але поля повторно перевіряються.
- [ ] Зміна country/state/адреси оновлює taxes та доступні методи.
- [ ] Остаточні totals видимі до підтвердження оплати й відповідають створеному order.
- [ ] Saved method/default підтримуються реальним gateway; можна обрати інший дозволений метод.
- [ ] Стандартна оплата створює один потрібний order і один платіж.
- [ ] Подвійний click, Enter, повтор після timeout не створюють подвійного списання.
- [ ] Test decline не показує Paid/Completed; дозволений retry працює.
- [ ] 3DS success/cancel/failure ведуть у правильні стани.
- [ ] Повернення від gateway до webhook не видає передчасного доступу до файлів.
- [ ] Lost response після фактичного платежу дозволяє визначити стан наявного order, а не змушує платити вдруге.
- [ ] Затриманий, повторений, неправильний та неавторизований webhook обробляються gateway правильно.
- [ ] Пряме відкриття thank-you URL або `success=1` не ставить order у Paid/Completed.
- [ ] Native checkout і FLS не виконують паралельних submit/charge workflows.
- [ ] Кошик очищається в правильній точці Woo workflow, не просто при click Pay.
- [ ] Листи про реальне замовлення надходять за налаштованими статусами, без дублювання листів від кастомного handler.
- [ ] Order received, View order і Pay order працюють та перевіряють доступ до конкретного замовлення.
- [ ] Orders показує реальні Pending/On hold/Processing/Completed/Failed/Cancelled/Refunded, а не всі як Paid.
- [ ] Customer A не бачить order details customer B після підміни URL/ID.

## 10. Завантаження і collection access

- [ ] Download кнопки отримали реальні дозволені links; прибрані «currently unavailable» preview labels там, де доступ є.
- [ ] Customer без покупки не одержує платний файл через підміну ID/прямий URL.
- [ ] Статуси й налаштування downloadable permissions відповідають погодженій політиці: до оплати доступ не з’являється.
- [ ] Перевірені Processing та Completed і прапорець Grant access after payment.
- [ ] Перевірені Virtual/Downloadable flags реальних товарів.
- [ ] Строк і кількість завантажень справді обмежують доступ; expired/exhausted UI має зрозумілу причину.
- [ ] Customer A не отримує download customer B; guest download відповідає обраній guest policy.
- [ ] Платні архіви не лежать як беззахисні публічні preview assets.
- [ ] Collection дає всі обіцяні файли й лише їх; правило доступу після оновлення collection зафіксоване.
- [ ] Full/partial refund та cancel перевірені разом із реальними download permissions.
- [ ] Dashboard Purchased products і Downloads не рахують неоплачені кошики як покупки.
- [ ] Downloads search/category працює по всьому дозволеному набору, а не лише по першій видимій порції.
- [ ] Clear search очищає запит і результат; no purchases та no filter results відрізняються.
- [ ] Load more не додає дублікати, оновлює count і зникає/вимикається після останньої сторінки.
- [ ] Новий filter/search скидає pagination й не приймає запізнілу відповідь попереднього query.

## 11. Каталог, пошук і контент

- [ ] Catalog/Devices/Collections використовують реальні queries, allowed taxonomies та product links.
- [ ] Desktop/mobile filters зберігають один стан при зміні ширини.
- [ ] Checkbox count не видається за results count; sort дійсно змінює backend ordering.
- [ ] Reset filters скидає backend query/page, а не тільки галочки.
- [ ] Catalog loader показується лише на потрібному списку; error зберігає старий результат і дає retry.
- [ ] Швидка зміна фільтрів не вставляє старі дані й не знімає новий loader старим finally.
- [ ] Live search має loading/empty/error/clear, потрібний debounce й версії запитів.
- [ ] Search Enter/all results передає реальний query на повну search page.
- [ ] Дві вкладки search мають правильні окремі дані, count і loader.
- [ ] Load more у catalog/search не є `href="#"` без дії.
- [ ] Product single має справжній h1 і актуальні specs/ціни; довга collection назва не ламає fittext.
- [ ] Lightbox відкривається один раз; Swiper navigation/autoplay не конфліктує з Woo gallery/plugin.
- [ ] Contacts надсилає реальне звернення, failure видимий; не показує success через сам HTTP 200.
- [ ] Success Contacts має реальний notice/dialog; старий `data-fls-form-popup="popup"` без markup не вважається реалізацією.
- [ ] Newsletter підписує через обраний сервіс і не підтверджує акаунт замість email verification.
- [ ] Terms/License/Privacy/Refund тексти й посилання затверджені; demo-повтори прибрані.
- [ ] Header/footer/social/account links ведуть у правильні місця; немає помилкових `#` замість дії.
- [ ] Порожні blog/article не опубліковані як готові сторінки; cards ведуть на реальні записи або погоджений екран.

## 12. Модалки, клавіатура й адаптивність

- [ ] Усі Confirm дії мають правильний контекст; A -> Cancel -> B -> Confirm не виконує дію для A.
- [ ] Cancel і Escape не виконують бізнес-дію; backdrop поводиться відповідно до явно реалізованого UX.
- [ ] На час pending-запиту повторний Confirm заблокований, error залишається видимим у відкритій модалці.
- [ ] Після close focus повертається на opener або осмислену заміну, якщо opener видалено.
- [ ] Dialog close анімується; інтеграція не припускає Promise від `controller.close()`.
- [ ] Search, mobile menu, mobile filters перевірені з Tab/Shift+Tab/Escape; фокус не потрапляє у недоступний фон.
- [ ] Після закриття overlays немає залишеного scroll lock/inert/aria-hidden на активній сторінці.
- [ ] Видимі серверні помилки мають відповідні ARIA-зв’язки; відсутнє стрибання висоти полів.
- [ ] Responsive перевірено хоча б на 320, 375, 768, 1024, 1440, 1920 px, з довгими реальними назвами й повідомленнями.
- [ ] Reduced motion перевірено для dialogs, panels, sliders/loaders; essential content не лишається прихованим.
- [ ] AJAX-оновлення кошика/списків не від’єднує select, modal, toggle або observer від актуального DOM.

## 13. Авторизація, кеш і завершення

- [ ] Зміна password, billing, token, coupon/cart mutation перевіряє захист дії та належність даних на сервері.
- [ ] Nonce не використовується замість ownership/authorization або payment idempotency.
- [ ] Прострочена сесія/nonce у старій вкладці дає зрозумілу помилку/повторний login, без фальшивого success.
- [ ] Account/cart/checkout/verification/reset персональні відповіді не кешуються й не віддаються іншому customer.
- [ ] Немає private keys, PAN/CVC, passwords або challenges у HTML, JS bundles, logs, analytics.
- [ ] Staging/live credentials, webhook URLs та email URLs не переплутані.
- [ ] Після деплою очищені відповідні caches, без руйнування активних сесій/кошиків.
- [ ] Пройдений повний шлях: реєстрація -> лист -> verification -> login -> cart -> coupon -> checkout -> оплата -> лист замовлення -> Downloads -> logout -> повторний login.
- [ ] Пройдений окремий шлях повторного customer: saved billing -> saved method -> checkout -> успішна покупка.
- [ ] Залишені невиконані пункти явно описані з відповідальним і причиною; «у верстці є кнопка» не позначено як готова інтеграція.
