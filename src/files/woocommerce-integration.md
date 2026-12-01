# RNDRCRAFT — інтеграція з WordPress / WooCommerce

Збірка містить HTML, CSS і JavaScript інтерфейсу. Дані у прикладах статичні. Відправлення листів, авторизація, кошик, збереження адреси, платіжні методи й замовлення потребують реальних серверних обробників.

Зміст:

1. [Підключення збірки](#1-підключення-збірки)
2. [Режими форм і відповідь сервера](#2-режими-форм-і-відповідь-сервера)
3. [Лоадери: що і куди додавати](#3-лоадери-що-і-куди-додавати)
4. [Contacts і Subscribe: успішне відправлення](#4-contacts-і-subscribe-успішне-відправлення)
5. [Власний AJAX і помилки полів](#5-власний-ajax-і-помилки-полів)
6. [Відкриття й підтвердження модалок](#6-відкриття-й-підтвердження-модалок)
7. [Billing: збереження та незбережені зміни](#7-billing-збереження-та-незбережені-зміни)
8. [Збережені платіжні методи](#8-збережені-платіжні-методи)
9. [Реєстрація, підтвердження пошти та вхід](#9-реєстрація-підтвердження-пошти-та-вхід)
10. [Відновлення пароля й Account Settings](#10-відновлення-пароля-й-account-settings)
11. [Кошик, купони та оплата](#11-кошик-купони-та-оплата)
12. [Каталог, пошук, Orders і Downloads](#12-каталог-пошук-orders-і-downloads)
13. [Оновлення HTML і маршрути](#13-оновлення-html-і-маршрути)
14. [UI preview і перевірка перед передачею](#14-ui-preview-і-перевірка-перед-передачею)

## 1. Підключення збірки

Для кожного PHP-шаблону взяти розмітку відповідного HTML і всі його `<script type="module">` та `<link rel="stylesheet">`. Точні підключення наведені у [woocommerce-assets-map.json](woocommerce-assets-map.json). Скопіювати повне дерево JS/CSS/зображень/шрифтів зі збереженням відносних шляхів між файлами.

Не підключати скрипти всіх сторінок одночасно. Одного app/main-файла недостатньо: набір ресурсів залежить від сторінки. Короткі exports мінімізованих chunks не є публічним API. Зберегти `type="module"`, порядок CSS та єдину версію всіх файлів. Не застосовувати до стартових модулів async або відкладення до першої взаємодії.

Для реєстрації module scripts у сумісній версії WordPress використати [wp_enqueue_script_module](https://developer.wordpress.org/reference/functions/wp_enqueue_script_module/). URL кожного entry має відповідати його розташуванню у темі; відносні imports усередині chunks зберегти.

Зберегти класи, вкладеність, IDs, label/ARIA-зв’язки та `data-*`, які використовуються скриптами. Дані й URL підставити через PHP. Атрибути `data-fls-*` поза Vite самостійно не завантажують JS.

Доступний API: `window.RNDRCRAFT`, версія `1.0.0`. Окремий інтеграційний файл теми ініціалізувати один раз після завантаження модулів сторінки:

```js
function initializeIntegration() {
  const ui = window.RNDRCRAFT;
  if (!ui) {
    console.error('RNDRCRAFT scripts are missing.');
    return;
  }
  // Зареєструвати тут обробники потрібних форм і підтверджень.
}

if (document.readyState === 'complete') {
  initializeIntegration();
} else {
  window.addEventListener('load', initializeIntegration, { once: true });
}
```

Подія `rndrcraft:ready` існує, але для доступу до всіх контролерів сторінки використовувати показаний порядок через load. Не запускати один адаптер і на load, і на rndrcraft:ready.

## 2. Режими форм і відповідь сервера

На кожній формі залишити один спосіб відправлення.

| Налаштування | Фактична поведінка |
| --- | --- |
| `data-ui-preview-form` | Валідація, потім блокування відправлення й повідомлення, що дані не надіслано. При реальній інтеграції прибрати |
| `data-fls-form="dev"` | Такий самий preview; успішної операції не імітує |
| `data-fls-form` без значення | Локальна валідація; далі native POST або окремий AJAX-обробник |
| `data-fls-form="ajax"` | Готовий fetch на form.action методом form.method з FormData. Для цього режиму встановити method="post" |
| `data-fls-form-keep-values` | Після успішного generic AJAX не скидати поля |

Готовий AJAX-обробник визнає успіхом **HTTP 2xx разом із JSON, у якому top-level `success` дорівнює boolean `true`**:

```json
{ "success": true }
```

Відповідь WordPress такого виду теж підходить:

```json
{ "success": true, "data": { "message": "Message sent." } }
```

У generic-режимі достатньо повернути цю відповідь: додатково передавати на frontend команду «відкрити модалку» не потрібно. Обробник сам скине форму та викличе `forms.showSuccess(form)`.

У кінці WordPress AJAX-handler після успішної операції повернути JSON через [wp_send_json_success](https://developer.wordpress.org/reference/functions/wp_send_json_success/):

```php
wp_send_json_success( null, 200 );
```

Для невдалої операції повернути [wp_send_json_error](https://developer.wordpress.org/reference/functions/wp_send_json_error/):

```php
wp_send_json_error( array( 'message' => 'Could not send the message.' ), 422 );
```

Це альтернативні завершення handler. До них виконати перевірку запиту й фактичну операцію. У відповіді не повинно бути echo/HTML/PHP warnings перед JSON.

HTML, redirect на HTML, JSON лише з message, success: false, HTTP-помилка чи некоректний JSON не є успіхом. При них значення зберігаються, показується помилка і знімається busy. Після невдалого надсилання не повертати success: true.

**Generic AJAX не читає `data.message`, помилки полів, redirect URL або HTML-фрагменти.** Він показує загальне повідомлення з `data-fls-form-error-message` / `data-fls-form-success-message`. Для серверного тексту, польових помилок або оновлення списків використовувати окремий AJAX-адаптер з розділу 5; на такій формі залишити data-fls-form без значення ajax.

На generic-успіх генерується `formSent` на document з `event.detail.form`, потім виконується reset, якщо немає keep-values, і показується результат. На generic-помилку генерується `rndrcraft:form-error` на формі. Ці події не означають оплачений order чи збережений billing.

## 3. Лоадери: що і куди додавати

Лоадер вмикається після успішної локальної валідації перед запитом. Вимикається після обробки актуальної відповіді або помилки, зазвичай у finally. Таймер не визначає успіх операції.

### Форми

```js
const ui = window.RNDRCRAFT;
ui.forms.setBusy(form, true);   // Перед запитом.
ui.forms.setBusy(form, false);  // У finally.
```

setBusy додає `--sending` саме на передану форму, встановлює aria-busy і вимикає submit-кнопки. При вимкненні відновлює їхній попередній стан. Інші поля автоматично не блокуються. FormData зібрати до ручного вимкнення полів: disabled-поля у нього не потрапляють.

У формах без `_loader-box` готовий spinner з’являється всередині submit-кнопки. Це вже працює для Account Settings, Billing, Subscribe, Add card, переходу з кошика до Stripe, повторної оплати замовлення й Resend verification. Кнопка зберігає розміри; її текст приховується візуально на час busy. Потрібні `data-fls-form`, `button[type="submit"]` і спільні ресурси поточної збірки. Додавати окрему обгортку чи spinner HTML не потрібно.

Login/recovery і Contacts зберігають наявний overlay через `_loader-box` і formloader. Одночасно spinner кнопки та overlay на цих формах не показуються. `_loader-box` не додавати до решти форм: його overflow може обрізати абсолютні повідомлення помилок полів.

Generic AJAX і вбудовані account/recovery-адаптери керують busy самостійно. Повторний зовнішній loader для того самого submit не додавати. Для переходу до hosted Stripe Checkout локальний loader показує підготовку оплати; після переходу платіжний інтерфейс контролює Stripe.

### Каталог і повні результати пошуку

```js
const root = document.querySelector('[data-list-root="catalog"]');
const list = window.RNDRCRAFT.lists.get(root);
list.setState('loading');
// Після оновлення DOM — ready, empty або end; при помилці — error.
list.setState('ready');
```

Контролер сам додає `--loading`, aria-busy та inert для вмісту списку. Зберегти `[data-list-root]`, `[data-list-content]`, `.catalog-loader__overlay` і feedback-розмітку. На search дві обгортки: вибирати root потрібної вкладки. Старий finally не повинен знімати loading нового запиту: скасовувати попередні read-only запити або перевіряти їхню версію. Повний порядок станів наведений у розділі 12.

### Mini-cart

```js
const body = document.querySelector('[data-fls-minicart] .menu-mini-cart__body');
body.classList.add('--loading');
// Оновити items, subtotal, badge та пов’язані кнопки.
body.classList.remove('--loading');
```

Клас потрібний на `.menu-mini-cart__body`, не на зовнішньому mini-cart. Наявний observer сам встановлює aria-busy, робить `.menu-mini-cart__box` inert і за потреби переводить фокус на Close. Footer знаходиться поза цією busy-областю; дії, що залежать від поточних totals, блокувати на час мутації окремо.

### Live search і модалки

| Де | Увімкнення | Вимкнення |
| --- | --- | --- |
| Search overlay | `RNDRCRAFT.lists.get(searchRoot).setState("loading")` | `setState("ready" / "empty" / "error" / "end")` |
| Confirmation dialog | `controller.setBusy(true)` | `controller.setBusy(false)` у finally |
| Повне завантаження сторінки | Автоматичний webpreloader / data-fls-loaded | Автоматично після load; не використовувати для AJAX-запитів |

Busy модалки вимикає кнопки та Escape і показує spinner у Confirm. Контролер live search керує `_search-load`, aria-busy та inert результатів; запит і вставку даних підключити окремо. Стартові модулі зберегти: внутрішні сторінки залежать від data-fls-loaded для показу body. Старий effects/preloader не вмикати паралельно з webpreloader.

Анімація логотипа прелоадера запускається класом `.load` після двох requestAnimationFrame: браузер спочатку має відмалювати початковий стан. Зберегти стартові inline-стилі з `<head>`, модуль ініціалізації, клас `load` та атрибут `data-fls-loaded` з поточної збірки. Не виставляти фінальний клас `.load` у PHP наперед і не переносити його додавання до іншого load-handler: це може прибрати анімацію при швидкому завантаженні з кешу. Для AJAX використовувати локальний busy відповідного компонента.

## 4. Contacts і Subscribe: успішне відправлення

| Форма | Налаштування | Готова модалка |
| --- | --- | --- |
| `.contacts__form` | `data-form-success-dialog="#contact-success-dialog"` | Message sent |
| `.form-subscribe` | `data-form-success-dialog="#subscribe-success-dialog"` | Thank you for subscribing! |

Для використання готового AJAX:

1. Прибрати data-ui-preview-form.
2. Встановити data-fls-form="ajax", method="post" і реальний action серверного handler.
3. Додати потрібні цьому handler action/nonce/службові поля. Узгодити name полів з його обробкою.
4. Зберегти data-form-success-dialog та відповідний dialog у HTML.
5. На фактично прийняте звернення/підписку повернути HTTP 2xx і `{ "success": true }`. На помилку повернути failure, не success.

Після успіху форма очиститься й відповідна модалка відкриється автоматично. Got it та Escape закривають її з анімацією й повертають фокус до форми. Submit у preview-режимі не відкриває success-модалку. Окрема кнопка success в ui-preview.html дозволяє переглянути її оформлення без відправлення форми.

Якщо запит виконує інший скрипт або form plugin, після підтвердженого успіху викликати:

```js
const form = document.querySelector('.contacts__form');
form.reset(); // Лише якщо після успіху поля треба очистити.
window.RNDRCRAFT.forms.showSuccess(form);
```

Для Subscribe передати `.form-subscribe`. showSuccess сам нічого не відправляє й не очищає поля. Без налаштованого dialog показує success-повідомлення у формі. У generic AJAX цей метод уже викликається — повторний виклик з formSent не потрібний.

Для native POST/redirect модалку відкривати після load за ознакою успіху, відрендереною сервером. Довільний query success=1 не підтверджує відправлення. Для newsletter double opt-in прийняття запиту листа та активна підписка — різні стани; текст результату має відповідати відповіді сервісу.

Поточні Contacts names: form[] для name/subject/message та form[email] для email. Це preview-імена, не готовий контракт конкретного form plugin. Теми Select/Select 4 та контактна адреса — демонстраційні. Шаблонний php/sendmail не використовується; підключати реальний WP handler.

## 5. Власний AJAX і помилки полів

На формі залишити data-fls-form без ajax і прибрати data-ui-preview-form. Для account/recovery також вимкнути їхній вбудований submit згідно з розділом 10. Інакше два обробники можуть відправити два запити.

Спільна валідація слухає submit у capture-фазі. Власний listener додавати у звичайній фазі та перевіряти event.defaultPrevented. Не ставити --sending до першого submit: валідатор сприйме його як вже активну операцію.

```js
function connectAjaxForm(form, applySuccess) {
  const ui = window.RNDRCRAFT;
  let isPending = false;

  form.addEventListener('submit', async (event) => {
    if (event.defaultPrevented) {
      return;
    }
    event.preventDefault();
    if (isPending) {
      return;
    }

    const payload = new FormData(form);
    let feedbackMessage = 'Could not submit the form. Please try again.';
    isPending = true;
    ui.forms.setFeedback(form);
    ui.forms.setBusy(form, true);

    try {
      const response = await fetch(form.action, {
        method: 'POST',
        body: payload,
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      });
      const result = await response.json();

      if (!response.ok || result?.success !== true) {
        const fieldErrors = result?.data?.fieldErrors;
        if (fieldErrors && typeof fieldErrors === 'object') {
          Object.entries(fieldErrors).forEach(([name, message]) => {
            const field = form.elements.namedItem(name);
            if (
              typeof message === 'string'
              && (field instanceof HTMLInputElement
                || field instanceof HTMLSelectElement
                || field instanceof HTMLTextAreaElement)
            ) {
              ui.forms.setFieldError(field, message);
            }
          });
          ui.forms.focusFirstError(form);
        }
        const message = result?.data?.message;
        if (typeof message === 'string') {
          feedbackMessage = message;
        }
        throw new Error('The server rejected the form.');
      }

      await applySuccess(result.data, form);
    } catch {
      ui.forms.setFeedback(form, feedbackMessage, 'error');
    } finally {
      ui.forms.setBusy(form, false);
      isPending = false;
    }
  });
}
```

Цей приклад викликає реальний form.action; URL і nonce мають бути відрендерені PHP. Він розбирає такий формат failure:

```json
{
  "success": false,
  "data": {
    "message": "Please check the highlighted fields.",
    "fieldErrors": { "billing_email": "Enter a valid email address." }
  }
}
```

fieldErrors — приклад формату **цього адаптера**, а не вже наявна функція generic AJAX або всіх Woo APIs. При іншому форматі змінити розбір відповіді. Ключі мають відповідати name реальних полів. Не виводити stack traces/внутрішні помилки сервера у message.

Підключення для Contacts після встановлення реального action:

```js
connectAjaxForm(document.querySelector('.contacts__form'), (_data, form) => {
  form.reset();
  window.RNDRCRAFT.forms.showSuccess(form);
});
```

Методи `forms.setFieldError(field, message)` і `forms.clearFieldError(field)` керують помилкою поля й ARIA. `forms.setFeedback(form, message, 'error' або 'success')` показує загальний текст через textContent. Для очищення повідомлення — setFeedback(form). Помилки полів абсолютні; зберегти їхню relative-обгортку та відступи. Загальне повідомлення форми може займати місце.

## 6. Відкриття й підтвердження модалок

```js
const dialog = document.querySelector('#payment-remove-dialog');
const controller = window.RNDRCRAFT.modals.get(dialog);
controller.open(document.activeElement, {
  action: 'payment-remove',
  paymentMethodId: 'ID_FROM_SERVER',
});
```

ID_FROM_SERVER у прикладі замінити реальним ідентифікатором. Готові Remove/Make default кнопки вже відкривають свої dialog — другий click-handler відкриття на них не потрібний.

| Метод | Поведінка |
| --- | --- |
| `modals.get(dialog)` | Приймає HTMLDialogElement; повертає його контролер. Для відсутнього елемента — null |
| `controller.open(trigger, context)` | showModal, збереження opener/context; true при відкритті, false якщо вже відкрито/закривається/елемент видалений |
| `controller.getContext()` | Контекст поточного відкриття; після close — null |
| `controller.setBusy(true/false)` | Spinner у Confirm, блокування кнопок і Escape; відновлення попередніх станів |
| `controller.setFeedback(message, state)` | Окреме повідомлення під описом; state: error, success або info. Без message — очищення |
| `controller.close()` | Закриття з анімацією; не повертає Promise. Для завершення слухати native close |
| `controller.destroy()` | Видалення handlers перед остаточним видаленням власного dialog |

На `[data-confirmation-confirm]` генерується bubbling, cancelable подія rndrcraft:confirm. У event.detail є dialog, trigger, context і controller. Контекст штатних відкривачів:

| Dialog / дія | context.action | Дані, які відрендерити через PHP |
| --- | --- | --- |
| #cart-remove-dialog | cart-remove | data-cart-item-key на [data-fls-cartproduct] → context.cartItemKey |
| #cart-promo-remove-dialog | coupon-remove | data-coupon-code на [data-cart-promo-remove] → context.couponCode |
| #payment-remove-dialog | payment-remove | data-payment-method-id на кнопці або картці → context.paymentMethodId |
| #payment-default-dialog | payment-default | data-payment-method-id на кнопці або картці → context.paymentMethodId |
| [data-billing-leave-dialog] | billing-leave | context.destination формується з натиснутого посилання; перехід уже реалізований |
| [data-account-logout-dialog] | account-logout | href посилання [data-account-logout] замінити на справжній захищений logout URL |

У preview ID/key/code можуть бути null. Не відправляти дію без потрібного ідентифікатора. Поточний document.activeElement після відкриття — уже елемент діалогу; для початкової кнопки використовувати detail.trigger.

Точка підключення серверної дії:

```js
document.addEventListener('rndrcraft:confirm', (event) => {
  const { context, controller } = event.detail;
  if (context?.action !== 'payment-remove') {
    return;
  }
  event.preventDefault();
  // Виконати видалення context.paymentMethodId через реальний Woo/gateway handler.
  // Перед запитом: controller.setBusy(true).
  // Успіх: оновити список з відповіді сервера, потім controller.close().
  // Помилка: залишити dialog відкритим і показати повідомлення.
  // У finally: controller.setBusy(false).
});
```

Запит не виконується самим контролером. Для cart/payment Confirm не видаляє DOM і не змінює default автоматично. Повернення success: true із сервера також не запускає дію без обробника цієї події: відповідь потрібно розібрати в інтеграційному AJAX і після успіху викликати close та синхронізувати список/totals. Для native серверної дії після Confirm допускається дозволений перехід/POST на її URL.

Failure залишає модалку відкритою. Викликати `controller.setFeedback('Could not complete this operation. Please try again.')` і зняти busy у finally. Текст потрапляє в `[data-confirmation-feedback]` через textContent з role="alert". Стандартний опис не змінюється. Перед новою спробою очистити feedback; при наступному open він очищається автоматично. Не викликати forms.setFeedback(dialog): цей метод призначений для форм.

Cancel/Escape не виконують серверної дії. Close повертає фокус на opener, якщо він ще існує. Якщо opener видалений, після native close перевести фокус на наступну доступну дію. Клік по backdrop не закриває confirmation dialog. Не додавати open вручну й не замінювати showModal на show.

Для billing-leave та account-logout штатний перехід виконується автоматично після підтвердження. Якщо його потрібно перевизначити, синхронно викликати event.preventDefault() до першого await. Другий guard не додавати. Cancel, Escape та закриття діалогу не повинні завершувати сесію або змінювати дані.

## 7. Billing: збереження та незбережені зміни

billing.html, billingcard.html, billingcards.html і billingaddcard.html — стани одного інтерфейсу, не чотири production endpoints. Billing-форма `[data-billing-form]` та `[data-payment-form]` окремі, їх не вкладати одну в іншу.

Поля: billing_customer_type, billing_company, billing_tax_id, billing_first_name, billing_last_name, billing_email, billing_phone, billing_country, billing_address_1, billing_address_2, billing_city, billing_state, billing_postcode. customer_type/tax_id — додаткові поля; їх збереження та правила визначити за встановленою конфігурацією. Зміна billing_email не змінює автоматично login email.

Company розгортає поля компанії; Individual робить fieldset disabled/inert. Значення не очищаються, але disabled-поля не надсилаються. При Individual явно визначити на сервері, чи потрібно прибрати старі company/VAT.

Дозволені країни, state/region, postcode і required брати з Woo. Countries plugin зберігає наявні непорожні options. Для серверного списку, включно з порожнім, установити data-fls-select-countries-source="server". Geo-IP вимкнений без явного data-fls-select-country-detect; для Woo billing цей opt-in не потрібний. На полі має бути один renderer: FLS або SelectWoo. Для SelectWoo прибрати data-fls-select/countries-атрибути. Вже ініціалізований FLS select після зміни options перебудовується через window.flsSelect.selectBuild(select).

Збереження: прибрати preview, передати реальний action/nonce, виконати валідацію й серверне збереження. При native POST/Redirect/GET новий HTML містить збережені значення. При власному AJAX використати адаптер розділу 5 та після підтвердженого save:

```js
function showBillingSaved(form) {
  // Викликати після застосування нормалізованих сервером значень до полів.
  window.RNDRCRAFT.billing.get(form)?.markSaved();
  window.RNDRCRAFT.forms.setFeedback(form, 'Billing details saved.', 'success');
}
```

Не скидати billing-форму: reset поверне початкові HTML-значення. data-fls-form-keep-values уже встановлений для випадку generic AJAX, але generic AJAX сам markSaved не викликає.

`RNDRCRAFT.billing.get(form)` повертає контролер, якщо є unsaved-guard і leave-dialog; методи — hasUnsavedChanges() та markSaved(). markSaved фіксує поточну FormData як baseline й нічого не зберігає на сервері. Викликати тільки після успіху. На час запиту не дозволяти нові редагування або враховувати їх окремо: не позначати ще не відправлені зміни як збережені. Якщо поля були disabled вручну, відновити їх перед markSaved.

Guard перехоплює звичайний перехід на інший HTTP(S) URL, зберігає destination й відкриває Leave without saving. Keep editing/Escape зберігають редагування; Leave page переходить на натиснутий URL без другого beforeunload-warning. Ctrl/Meta-click, download, інша вкладка та hash того самого документа не перехоплюються. Для reload/закриття вкладки використовується браузерне попередження. Custom modal для Back/Forward чи довільного програмного redirect не гарантується.

## 8. Збережені платіжні методи

Add payment method відкриває панель `[data-payment-panel]`; Cancel/Escape згортає її. Замість preview-полів усередині `[data-payment-provider-fields]` вставити hosted fields/SDK обраного gateway. Прибрати preview-атрибут і підключити submit/nonce за правилами gateway. Не використовувати generic FLS AJAX поверх платіжного SDK.

Номер картки/CVC у preview не мають name. Не додавати їх до власних POST/logs. Маски Inputmask запускаються лише в preview. SDK сам перевіряє hosted fields; сторонній overlay не повинен перекривати 3DS.

Після підтвердженої токенізації оновити `[data-payment-list]`, default badge та `[data-payment-empty]` з реального стану Woo/gateway. Для Remove/Make default використати context із розділу 6 та перевірити на сервері належність токена поточному customer. Після видалення останнього методу показати empty state. Новий default визначається сервером.

Save billing не додає картку. Add card не оплачує кошик. Make default не списує гроші й не замінює мовчки вже зроблений вибір на checkout. Cancel UI не гарантує скасування вже прийнятого gateway запиту: перед повтором перевірити результат.

## 9. Реєстрація, підтвердження пошти та вхід

registration.html і основна login-форма — preview. При реальному підключенні прибрати data-ui-preview-form, узгодити names/nonce з фактичним WP/Woo handler. Вхід і створення акаунта не реалізуються самим перемиканням UI.

Реєстрація: локальна валідація → busy → серверна перевірка → створення одного customer → запит verification-листа, якщо він потрібний → стан очікування листа. При помилці зняти busy, зберегти введення, показати field/general errors. Повтор після помилки доставки не повинен створювати другий акаунт.

**Після реєстрації не переходити одразу на emailconfirmed.html.** Відповідність екранів:

| Результат сервера | Що показувати |
| --- | --- |
| Акаунт створений, лист прийнятий до відправлення | `emailverification.html`: очікування підтвердження пошти |
| Verification-link перевірений, verified-state записаний | emailconfirmed.html |
| Недійсний/прострочений verification-link | emailconfirmationerror.html |
| Успішний login і створена сесія | Дозволений return URL, кошик перед оплатою або Dashboard |

emailconfirmed/error — тільки результат серверної перевірки challenge. Пряме відкриття success HTML нічого не підтверджує. Поточний success CTA — Log in; автоматичний login у JS відсутній. Error має Log in/Contact support; resend verification не реалізований у цьому компоненті. Recovery resend не використовувати для verification.

На `emailverification.html` підставити фактичну адресу в `[data-verification-email]`. Форма `[data-verification-resend-form]` має preview-захист; для реального resend прибрати його та підключити один обробник. Порядок: валідація/серверна ідентифікація поточного verification request → `forms.setBusy(form, true)` → запит повторного листа → `forms.setFeedback(form, 'A new verification email has been sent. Please check your inbox.', 'success')` тільки після прийнятого сервером відправлення → busy false. Залишитися на цьому екрані; resend не означає verified. На failure показати error, при rate limit відобразити серверний строк очікування й вимкнути повторне надсилання до дозволеного часу. Адреса з DOM не є доказом належності акаунта. Це окремий механізм від recovery.

Обов’язковість verification, guest checkout, auto-login та повторного листа налаштувати за обраною системою. Newsletter, згода з умовами й підтвердження account email — окремі операції. Newsletter у registration preview зараз required; це не правило, яке автоматично встановлює Woo.

Після login перед оплатою або переходом у Downloads зберегти кошик і дозволений return URL. Посилання `[data-account-logout]` відкриває підтвердження виходу; після підтвердження preview переходить на `login.html`. Підставити в `href` справжній захищений logout URL або обробити `rndrcraft:confirm` з `detail.context.action === 'account-logout'` і викликати `event.preventDefault()`, щоб виконати серверний logout замість переходу. Підключити завершення сесії та оновлення header. Очищення localStorage не є logout.

## 10. Відновлення пароля й Account Settings

### Recovery

У login.html вбудований адаптер читає data-login-endpoint на кожній `[data-login-recovery-form]`, відправляє POST FormData і вимагає HTTP success + top-level success: true. Endpoint без значення показує помилку, а не успіх.

| Стан | Коли відкривати |
| --- | --- |
| #forgot-password | Запит посилання |
| #check-email | Сервер прийняв recovery request; це не verification після реєстрації |
| #reset-password | Після серверної перевірки reset challenge |
| #password-updated | Після фактичного збереження нового пароля |
| #reset-link-expired | Сервер визнав challenge недійсним; вбудований reset-адаптер перемикається сюди на HTTP 410 |

Вбудований reset бере query token і додає його у FormData. Це формат поточного адаптера, не автоматична підтримка штатного WP reset key/login. Для native Woo recovery встановити data-login-recovery-mode="native" на кожній recovery-формі, передати справжні action/службові поля й обробити серверні стани. У native mode кнопка Resend повертає на форму запиту листа.

Вбудований AJAX сам вмикає --sending/ARIA, вимикає submit/resend і відновлює їх у finally. Request success відкриває #check-email; reset success — #password-updated. Email для resend зберігається тільки до reload. При зміні view запит скасовується, паролі очищаються, приховані views стають inert. Сервер перевіряє challenge/строк/повторне використання та rate limit; hash цих перевірок не замінює.

### Account Settings

Дві форми: personal-information та password. Вбудований accountform-адаптер читає data-account-form-endpoint, відправляє POST FormData і приймає HTTP success + success: true. Сам керує busy й feedback. Personal success залишає значення; password success очищає парольну форму. Без endpoint показується «Changes have not been saved».

Для штатного Woo save-account або власного AJAX встановити data-account-form-mode="native" на формі: вбудована AJAX-відправка не запускається, спільна валідація лишається. Передати names/nonce/action реального handler. Зміна account email і billing_email незалежні; повторну verification нової account email визначає серверний механізм.

## 11. Кошик, купони та оплата

Основний cart і mini-cart повинні відображати одну Woo-сесію. Поточні 6/$72 у mini-cart та 2/$30 у cart — різні fixtures. Ціни, subtotal, знижки й податки брати з Woo, а не рахувати з тексту DOM. forms/addtocart — старий локальний counter, у поточних основних екранах не використовується; для реального Woo cart його не підключати.

| Дія | Порядок інтеграції |
| --- | --- |
| Buy | Реальний product/variation/license ID → busy дії → Woo add-to-cart → актуальні items/totals/badge; далі погоджений checkout або mini-cart |
| Remove item | context.cartItemKey → Confirm → серверна мутація → синхронізація cart/mini-cart/totals → empty, якщо товарів немає → close |
| Apply coupon | Прибрати preview у формі coupon_code → локальна валідація → busy → реальна Woo-перевірка → applied state й актуальні totals; на failure зберегти код і показати помилку |
| Remove coupon | context.couponCode → Confirm → Woo remove/recalculate → актуальні totals та форма вводу → close |
| Proceed to checkout | Форма `[data-hosted-checkout]`: підключити серверну підготовку Woo-замовлення та перехід на Stripe Checkout. Локальної сторінки введення картки немає |

Панель Promo code вже анімується, але застосування купона не підключене. WELCOME10/−$3/$27 — приклад. Видалення у mini-cart має окрему розмітку й теж потребує реального handler. Не видаляти позицію остаточно до серверного успіху. При failure лишити попередній стан і дозволити повторення.

Повідомлення невдалої операції кошика має окреме місце `[data-cart-feedback]` у повному cart і mini-cart:

```js
const ui = window.RNDRCRAFT;
const cart = document.querySelector('[data-fls-curtsinglesection]');
const miniCart = document.querySelector('[data-fls-minicart]');
ui.cart.setFeedback(cart, 'Your cart could not be updated. Please try again.');
ui.cart.setFeedback(miniCart, 'Your cart could not be updated. Please try again.');
// Перед наступною спробою або після успіху:
ui.cart.setFeedback(cart);
ui.cart.setFeedback(miniCart);
```

API повертає false, якщо feedback-slot відсутній. На failure попередні items/totals залишаються; помилку mutation з confirmation dialog показати також через його setFeedback. Загальне повідомлення кошика не замінює польову помилку купона.

Для відкриття mini-cart після Add використати існуючий toggle тільки якщо aria-expanded="false". Власного openMiniCart API немає. Оновити список, subtotal, footer та badge; не замінювати root із його handlers.

### Оплата на Stripe Checkout

Обраний сценарій: кошик → Proceed to checkout → серверна перевірка й підготовка замовлення → платіжна сторінка Stripe → повернення на сайт. Локальні checkout-сторінки, платіжні поля й проміжні екрани 3DS видалені. На сайті залишаються кошик, Billing Details, деталі замовлення та результат оплати. Це інтеграція з hosted Stripe Checkout; сам факт встановлення звичайного Stripe gateway для WooCommerce не налаштовує цей сценарій. Опис hosted-оплати: [Stripe Checkout](https://docs.stripe.com/payments/checkout).

| Місце | Розмітка й призначення |
| --- | --- |
| Кошик, зокрема з купоном | `[data-hosted-checkout]` — POST-форма з Proceed to checkout. Підставити реальний серверний action і nonce |
| Pending/Failed у деталях замовлення | `[data-hosted-order-pay]` — перехід до оплати існуючого замовлення в Stripe. Не створювати нове Woo-замовлення |
| `order-received.html` | Спільна сторінка повернення з трьома UI-станами paid/pending/failed. Вміст та доступні дії формуються з перевіреного стану замовлення |

У preview на формах залишені action="#" і data-ui-preview-form: click показує повідомлення про непідключену форму, мережевих запитів і переходу до Stripe немає. Для production прибрати preview-захист тільки після підключення обробника. При звичайному POST сервер перевіряє дані та виконує redirect на отриманий URL Stripe. При власному AJAX отримати URL із фактичної відповіді свого обробника та перейти на нього. Шаблон не визначає endpoint або JSON-формат. Не вмикати generic FLS AJAX із повідомленням успіху замість переходу.

Перед створенням Stripe Checkout Session перевірити сесію/доступ, реальний кошик, актуальність товарів, купон і остаточну суму. Налаштування login та email verification застосовує сервер. Billing брати зі збережених даних поточного customer; якщо для обраного сценарію їх недостатньо — повернути причину й дозволений перехід у Billing Details, зберігши кошик. Дані, які збирає безпосередньо Stripe, визначаються реальною конфігурацією Session. Checkout Session пов’язати з конкретним Woo order і правильним Stripe customer; не приймати суму або власника замовлення з тексту DOM.

Початкове оформлення повинно бути захищене від повторного створення замовлення/Session при double click і повторі запиту. Для повторної оплати перевірити актуальний order, його власника та можливість оплати; перевірити попередню Session/платіж перед відновленням або створенням нової спроби. data-order-number у preview — лише демонстраційний номер; у production передати справжній серверно перевірений контекст order через action/службові поля й nonce.

Під час запиту підготовки оплати використовувати `RNDRCRAFT.forms.setBusy(form, true)`: кнопка блокується, всередині з’являється spinner. При відомій помилці викликати `forms.setFeedback(form, message, 'error')` та `forms.setBusy(form, false)`; кошик і значення не скидати. Після отримання дозволеного URL виконати перехід. Якщо результат запиту невідомий, спочатку перевірити створене замовлення/Session на сервері, щоб наступний click не запускав дубль. UI-стан кнопки сам не забезпечує ідемпотентність.

Номер картки, CVC, спосіб оплати й 3DS надає Stripe Checkout. Форма Add payment method і збережені картки в кабінеті залишилися окремим інтерфейсом; їх інтеграція має працювати з тим самим Stripe customer та підтримуваними способами збереження картки. Не вважати будь-який існуючий Woo payment token автоматично готовим до використання hosted Checkout. Account Settings email і billing_email залишаються різними даними.

### Повернення після оплати

Результат визначає сервер за пов’язаним замовленням і даними Stripe. URL повернення, Session ID або сам факт завантаження сторінки не є підтвердженням paid. Обробити webhook і повторні доставки подій без повторної видачі доступу; для методів із відкладеним підтвердженням врахувати остаточний результат. Надійне підтвердження та видачу товару описано в [Stripe: fulfill orders](https://docs.stripe.com/checkout/fulfillment).

| Стан | Відображення й дозволені дії |
| --- | --- |
| `paid` | Оплату підтверджено. Показати підсумок і Go to downloads; самі файли доступні лише за актуальними Woo permissions |
| `pending` | Оплата ще перевіряється або результат невідомий. Показати View order status, без повторного списання та Download |
| `failed` | Є підтверджена невдала спроба. Показати Try payment again лише якщо існуючий order допускає нову оплату |

Cancel/back зі Stripe не означає автоматичний Failed або Cancelled у Woo. Повернути на кошик чи деталі дозволеного замовлення та відрендерити фактичний стан. Кошик не очищати за click або простим відкриттям return URL. Точку очищення визначає підтверджений серверний сценарій завершення замовлення.

Після серверної перевірки стан готового UI можна перемкнути так:

```js
const root = document.querySelector('[data-order-result-state]');
window.RNDRCRAFT.orderResults.setState(root, 'pending');
```

Доступні paid/pending/failed. Метод лише показує відповідний блок. Номер, товари, суми, дозволені посилання та контекст повторної оплати рендерити для фактичного order; fixtures RC-10242/RC-10239/RC-10238 не використовувати як серверні ідентифікатори.

## 12. Каталог, пошук, Orders і Downloads

Фільтри зараз керують dropdown, sort-label та кількістю вибраних checkbox; запитів не виконують. Замінити preview values на реальні taxonomies/attributes/ordering. Після зміни filter/search скинути pagination; на Load more додати наступну порцію без дублів, оновити count та доступність кнопки. У search дві вкладки з окремими результатами й loader.

Live search: input → debounce → актуальний read-only запит → _search-load → результати/empty/error → прибрати loading. Попередній запит скасувати або ігнорувати за версією. При clear скасувати старий запит і прибрати неактуальні результати. Clear уже генерує input/change. `.search__form` має звичайний GET action search.html з name=s; у PHP підставити справжній search URL і потрібні параметри товарного пошуку.

Orders/Dashboard/Downloads відрендерити тільки для поточного customer після серверної перевірки сесії. Ім’я Alex, номери, дати й counters — fixtures. Load more сам запитів не робить. Статус, View/Pay order та доступні дії брати з реального Woo order.

### Стани списків

Каталоги та вкладки повного пошуку мають root `[data-list-root="catalog"]`; live search — `[data-list-root="live-search"]`; account-списки — `[data-list-root="downloads"]` і `[data-list-root="orders"]`.

```js
const root = document.querySelector('[data-list-root="downloads"]');
const list = window.RNDRCRAFT.lists.get(root);
list.setState('loading');
// Після фактичної відповіді та вставки даних вибрати один кінцевий стан:
list.setState('empty', { title: 'No matching downloads', message: 'Try another name or category.' });
// Або при невдалому запиті:
list.setState('error', { message: 'Your downloads could not be loaded. Please try again.' });
```

| Стан | Поведінка |
| --- | --- |
| ready | Видимі результати й Load more; feedback прихований |
| loading | Spinner, aria-busy=true, content inert, Load more недоступний. При фокусі всередині заблокованого content фокус переходить на root |
| empty | Content, summary і pagination приховані; показані заголовок і пояснення порожнього результату |
| error | Alert і Try again; попередній content залишається видимим. При помилці першого запиту список має бути фактично порожнім, без demo-карток |
| end | Content видимий, Load more прихований, унизу повідомлення про завершення списку. Текст можна передати як options.endMessage |

При нульовій загальній кількості використовувати empty, після останньої непорожньої порції — end. При зміні фільтра починати новий запит і замінювати результати; при пагінації додавати лише нові записи. Лічильники й summary оновити з актуальної відповіді до кінцевого setState. Для наступного стану кастомний title/message передавати знову: попередні options не зберігаються.

Try again генерує `rndrcraft:retry` на root, подія спливає; detail містить root і state. Контролер не виконує запит і не імітує успіх. Підключити повтор останнього запиту з тими самими filter/search/page, виставити loading, потім результат. Обробник підключити один раз до потрібного root. `lists.get(root)` повторно повертає той самий контролер; getState() повертає стан; destroy() знімає внутрішній retry-handler перед видаленням root. Новий root ініціалізувати через lists.get(newRoot).

Розмітка `[data-list-content]`, `[data-list-feedback]`, `[data-list-title]`, `[data-list-message]`, `[data-list-retry]`, `[data-list-end]`, `[data-list-more]`, `[data-list-summary]` і `[data-list-pagination]` потрібна для відповідних станів. Зберігати root/feedback, замінювати внутрішні items/rows. Для першого серверного рендера допустимий `data-list-state="empty"` або "end"; видимість блоків одразу відрендерити відповідно, до запуску JS.

### Статуси замовлень і Download

Для кожного статусу є окремий статичний приклад деталей. View details у orders.html уже ведуть на відповідні приклади; у всіх активний розділ Orders у меню акаунта.

| Приклад | Статус і дії |
| --- | --- |
| `order-details.html` | Completed: Paid, підтвердження готовності файлів, Go to downloads |
| `order-details-processing.html` | Processing: Paid, очікування підготовки; у цьому прикладі permissions ще немає, тому Download прихований |
| `order-details-pending.html` | Pending payment: Unpaid, Pay for order → серверна підготовка оплати існуючого замовлення у Stripe |
| `order-details-on-hold.html` | On hold: очікування підтвердження bank transfer; без повторної оплати й Download |
| `order-details-failed.html` | Failed: Not paid, повідомлення помилки, Try payment again → серверна підготовка повторної оплати у Stripe |
| `order-details-refunded.html` | Refunded: сума повернення й Net paid; у прикладі permissions відкликані, оплата й Download приховані |
| `order-details-cancelled.html` | Cancelled: Not paid, пояснення скасування, Explore mockups; без повторної оплати |

Це варіанти одного view-order шаблону. Не створювати окремі production endpoints для кожного статусу. Відрендерити фактичні дані, повідомлення та доступні дії для поточного замовлення. Наявність Download визначають серверні permissions окремо від order status: processing може мати дозволений доступ, а completed — вичерпаний ліміт. Часткове повернення не прирівнювати до повного: показати фактичні refunded/net paid й актуальні permissions.

Форми `[data-hosted-order-pay]` у Pending/Failed зберігають контекст відповідного прикладу замовлення. Локальних сторінок повторного введення платіжних даних немає: сервер перевіряє order і готує перехід у Stripe. Параметри з довільного preview URL або data-order-number не є підтвердженням права на оплату.

На `.orderTable__statusLabel` атрибут data-order-status визначає колір: paid/completed — зелений, processing — синій, pending-payment/on-hold — охра, failed — червоний, cancelled/refunded — сірий. Текст статусу також виводити явно. Значення — UI-токени: статуси Woo pending/on-hold/completed тощо адаптувати до цього набору; сам колір не відкриває оплату чи файли.

На downloads.html є десять карток із різними станами Download; вони показані одночасно як статичні приклади. На dashboard лишився приклад unavailable. Після серверної перевірки permissions підключити справжню дозволену дію й встановити ready. API призначений для кнопки `.purchaseProduct__download`:

```js
const button = document.querySelector('[data-download-state]');
const ui = window.RNDRCRAFT;
ui.downloads.setState(button, 'loading');
ui.downloads.setState(button, 'error', 'We could not prepare your file. Please try again.');
// Або для недоступного файла:
ui.downloads.setState(button, 'unavailable', 'Your download limit has been reached. Please contact support.');
// Лише коли є дозволена дія завантаження:
ui.downloads.setState(button, 'ready');
```

| State для downloads.setState | Кнопка та повідомлення |
| --- | --- |
| ready | Download, доступна дія; пояснення приховане |
| loading | Preparing зі spinner, disabled; пояснення підготовки файла |
| error | Try again, доступна повторна спроба; повідомлення role=alert |
| unavailable | Unavailable, disabled; тимчасова недоступність файла |
| expired | Access expired, disabled; строк доступу завершено |
| limit-reached | Limit reached, disabled; ліміт завантажень вичерпано |
| pending-payment | Payment pending, disabled; для доступу потрібна оплата |
| processing | Processing, disabled; оплачений order ще готується, permissions у цьому прикладі немає |
| refunded | Refunded, disabled; доступ у прикладі відкликано після повернення |
| cancelled | Cancelled, disabled; order скасовано, доступу немає |

Кожен стан має готові label і пояснення. Третім аргументом можна передати актуальне серверне повідомлення замість стандартного. ready завжди очищає пояснення; error показує alert, інші пояснення мають role=status. При переході між станами кнопка й повідомлення оновлюються разом. API не отримує файл, не створює посилання й не виконує retry: обробник Download/Try again підключити до реальної дозволеної дії, захистити від повторного запиту й перемикати loading → ready або error після відповіді. У статичних прикладах кнопки файл не завантажують.

Зберегти `[data-download-label]` і `[data-download-feedback]` усередині purchaseProduct. Початкові data-download-state, data-download-reason, disabled, aria-busy, label і видимість повідомлення відрендерити узгоджено до запуску JS. Статус замовлення не є єдиною перевіркою доступу: стан вибирати за фактичними permissions, строком, лімітом і готовністю файла. Не виводити прямі публічні шляхи до платних архівів. Врахувати доступ до всіх файлів collection. Пошук/категорія мають працювати по всьому дозволеному набору, а не лише по завантаженій порції.

## 13. Оновлення HTML і маршрути

Під час перенесення останніх UI-правок зберегти:

- `.listState__symbol` з вкладеним SVG-зображенням `.listState__icon`: стрілка вирівняна по центру, а у loading її замінює CSS-spinner. Не підставляти замість зображення текстовий символ ↗. Нижче 768 px іконка, заголовок і текст розміщені вертикально по центру, Retry займає всю ширину.
- `accountButton` та його модифікатори на Resend email / Back to login. Кнопки дій у картці деталей замовлення займають усю ширину картки; для pending і failed PHP має вивести готовий текст Pay for order / Try payment again. Шаблонні вирази `[[...]]` не повинні потрапляти в готовий HTML.
- Однакові проміжки між полями Personal information / Password та спільний верхній відступ account-сторінок. Не додавати окремий збільшений відступ для Orders.
- Загальне повідомлення Subscribe під полем: білий текст, 14 px, по центру, відступ зверху 8 px. Це `.form__status`, а не абсолютна помилка конкретного поля `[data-fls-form-error]`.
- Повну розмітку 404, включно з маскою нуля, рамкою виділення, курсором і стікером. Послідовністю керує GSAP у pnfsection: виділення відкриває контур нуля, потім з’являються SELECTED: NOTHING і PAGE NOT FOUND. Зберегти reduced-motion поведінку та ресурси компонента.

Зберігати корені mini-cart, billing/payment, dialog, toggle та panel nodes. Оновлювати внутрішні серверні дані/списки. Для нових generic-форм є `RNDRCRAFT.forms.init(root)`; повторний виклик не дублює handlers. Для нового dialog є modals.get(dialog). Універсального initAll для решти компонентів немає; повторний import того самого ESM не виконає його заново.

Cart-remove, coupon-remove й payment actions делеговані у стабільних roots. Повна заміна цих roots або billing-section від’єднає старі handlers. Для таких сторінок використовувати стабільні обгортки чи повне завантаження документа. Lightbox/Swiper не дублювати другим gallery-plugin на тих самих елементах.

| Preview | Production-призначення |
| --- | --- |
| index/home | Одна головна |
| all_mockups/devices/collections/search | Каталог, категорії, collections, результати |
| product-single/collections-single | Реальні product/collection URLs |
| login/registration | Авторизація/створення акаунта |
| emailverification | Очікування verification-листа та resend |
| emailconfirmed/emailconfirmationerror | Серверний verification result |
| Підготовка Stripe Checkout | Серверна дія з кошика; локальної checkout-сторінки у збірці немає |
| order-received | Фактичний результат order: paid/pending/failed |
| order-details | Деталі доступного поточній сесії order та дія повторної оплати у Stripe |
| dashboard/downloads/orders/asettings | Захищені account views |
| billing/billingcard/billingcards/billingaddcard | Один billing із різними даними/станом |
| cartsingle/cartsinglepromo/cartsinglenodata | Один cart: звичайний/із купоном/порожній |
| 404 | Сторінка зі справжнім HTTP 404 |

Cart URL отримати через wc_get_cart_url(), account endpoints — wc_get_account_endpoint_url(). View order URLs брати з дозволеного поточному customer об’єкта order. Action підготовки hosted Checkout, return/cancel URL і повторну оплату підключити до реальної Woo/Stripe-інтеграції. Не використовувати .html preview URL як production routes. У картках є помилкові 2# та #; product/action URLs підставити з реальних даних.

blog.html/article.html залишаються порожніми. ui-preview.html — локальний перегляд станів із перемикачами та iframe; pages2.html — покажчик збірки. Службові сторінки не додавати до публічної навігації магазину. Preview-кнопки не виконують backend-операцій; production-адаптери не підключати всередині preview.

Поля, action URLs, nonces, token/order/item IDs перевіряти на сервері. На операціях перевіряти сесію й належність даних; nonce не замінює авторизацію. Персональні account/cart/checkout/reset/verification відповіді не віддавати іншій сесії через page/CDN cache. У клієнтські файли не додавати приватні ключі, SMTP credentials, PAN/CVC чи паролі.

## 14. UI preview і перевірка перед передачею

Відкрити [ui-preview.html](../ui-preview.html) через dev-сервер або сервер production-збірки. Перемикачі керують справжніми компонентами всередині iframe через RNDRCRAFT API; окремих копій їхньої розмітки немає.

| Група | Що перевірити |
| --- | --- |
| Personal information, Password, Login, Registration, Recovery, Reset, Billing, Add card | ready, loading, validation, error |
| Contacts, Subscribe | Ті самі стани та success-модалка |
| Catalog, Devices, Collections, Search results/popup, Downloads, Orders | ready, loading, empty, error, end; Retry повертає preview у ready |
| Remove cart item/coupon/payment method, Make default, Leave billing, Log out | ready, loading, error; кнопки підтвердження, Cancel, Escape та повернення фокуса |
| Verification email | ready, loading, error, resent; однакова типографіка й ширина кнопок |
| Cart operation, Download button, Order result, Stripe actions | Повідомлення, busy, доступність дій і збереження контексту замовлення |
| Order details: all statuses | Сім готових сторінок: completed, processing, pending, on-hold, failed, refunded, cancelled |
| 404 animation | Повна послідовність; «Перезавантажити приклад» запускає її знову |

Ширини iframe: доступна desktop-ширина, 320, 375 та 768 px. Вони задають реальну ширину viewport без transform/scale. Кнопка перезавантаження зберігає вибраний компонент і стан. Під час переходу до іншої сторінки перемикачі станів тимчасово заблоковані.

validation використовує наявний валідатор. Якщо всі поточні значення коректні, preview показує зразок помилки першого поля без очищення введених даних. success / resent лише показують UI; вони не підтверджують реальне відправлення листа. Order status перемикає статичні HTML-приклади, а не змінює замовлення.

У iframe preview є додаткове блокування submit і `rndrcraft:confirm`: підтвердження показує інформаційний текст без видалення даних чи виходу. Це блокування існує лише на службовій preview-сторінці. Реальні серверні адаптери перевіряти на відповідних сторінках інтегрованої теми, поза iframe.

Перед передачею:

1. `npm run dev` — перевірити компоненти в dev-режимі.
2. `npm run build` — отримати актуальний dist і автоматично оновлений woocommerce-assets-map.json. Не змішувати файли різних збірок.
3. `npm run preview -- --host 127.0.0.1 --port 4173` — відкрити production-версію й повторити перевірку. Для автоматизованої перевірки запущеного сервера виконати `npm run test:integration`; потрібен локальний Chrome/Chromium, за потреби шлях задається CHROME_PATH. Інший URL сервера задається TEST_BASE_URL.
4. Перевірити Home за посиланням у preview: перший вхід, звичайне перезавантаження з кешем, повторне перезавантаження. Логотип має анімуватися, а прелоадер завершуватися. Перевірити 404 після reload і з prefers-reduced-motion.
5. На 320/375/768 px перевірити списки в empty/error/loading, центр іконки й тексту, ширину Retry, verification та order action кнопок. Помилки полів не повинні зміщувати сусідні поля; загальні повідомлення мають залишатися читабельними.
6. Перевірити Log out на desktop і в розкритому mobile-меню: Cancel / Escape залишають на сторінці, повертають фокус; підтвердження в інтегрованій темі виконує реальний logout. Перевірити сім статусів замовлення та доступність оплати/завантаження за серверними правами.

На Windows PowerShell за обмеженої execution policy використовувати `npm.cmd` замість `npm`. Фінальний пакет для WP-розробника — весь dist разом із files/woocommerce-integration.md та files/woocommerce-assets-map.json із тієї самої збірки.
