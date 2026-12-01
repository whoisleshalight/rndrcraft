# Форми проєкту

Спільні компоненти полів, локальна валідація та UI-стани. Налаштування серверної інтеграції й публічний API описані в [інструкції інтеграції](../../files/woocommerce-integration.md).

## Спільні компоненти

- `custom/accountfield/accountfield.html` — підпис, input, textarea або select, обгортка для помилки, підказка та перемикач пароля.
- `forms/checkbox/checkbox.html` — checkbox для фільтрів; `variant: "plain"` для звичайної галочки у формі.
- `forms/radio/radio.html` — один radio для фільтрів сортування.
- `custom/searchfield/searchfield.html` — пошукове поле зі скиданням введення.
- `forms/select/select.js` — спільний custom select, включно з пошуком країн.
- `forms/_functions.js` — єдині правила перевірки та керування помилками.
- `forms/form/form.js` — події форм, перевірка, фокус першої помилки, reset та наявна AJAX-відправка.
- `forms/form/form.scss` — єдине оформлення повідомлень валідації.

Компоненти секцій відповідають за розташування, фон, кнопки та специфічні взаємодії. Вони не дублюють розмітку полів і правила валідації. Desktop-фільтри каталогу, devices та search використовують `custom/pagefilter/pagefilter.html`; мобільні елементи також використовують спільні checkbox і radio.

## Використання поля

```html
<include src="@components/custom/accountfield/accountfield.html"
    locals='{
        "field": {
            "id": "example-email",
            "name": "email",
            "label": "Email address",
            "type": "email",
            "autocomplete": "email",
            "placeholder": "you@example.com"
        }
    }'>
</include>
```

Обов’язкові параметри — `id` і `label`. Для відправки значення також задається `name`. Решта параметрів мають стандартні значення у самому шаблоні.

| Параметр | Призначення |
| --- | --- |
| `type` | `text`, `email`, `password`, `textarea` або `select` |
| `optional: true` | Необов’язкове поле; за замовчуванням поле обов’язкове |
| `variant: "auth"` | Підписи login і реєстрації |
| `minLength`, `maxLength`, `pattern` | Обмеження введення |
| `match` | `name` іншого поля для підтвердження пароля |
| `hint`, `errorText` | Підказка та власний текст помилки |
| `className`, `controlClass`, `inputClass` | Класи для композиції та оформлення секції |
| `options` | Для select: масив `{ value, label, selected }` |
| `searchable`, `countries`, `selectVariant` | Налаштування наявного custom select |
| `mask`, `inputMode`, `hideToggle` | Маски платіжного preview та відображення CVC |
| `action` | Кнопка відправки всередині обгортки, як у підписці: `{ label, className }` |
| `separate: true` | Додатковий відступ для окремої групи полів; не використовувати для звичайного наступного email або confirm password |

Не дублюйте стандартні порожні параметри в нових викликах компонента. У JSON всередині одинарних HTML-лапок апострофи потрібно записувати як `&#39;`.

## Валідація та оформлення

Додайте `data-fls-form` на форму. Перевірка однакова на всіх сторінках: при фокусі, введенні, зміні, втраті фокусу та відправці. Перевіряються обов’язковість, email, довжина, pattern, повнота встановленої маски й збіг паролів. Порожні необов’язкові, disabled та приховані поля не блокують відправку.

Для обов’язкової галочки передайте `checkbox.required: true`; власне повідомлення задається через `checkbox.errorText`. У фільтрах галочки залишаються необов’язковими.

Повідомлення `.form__error[data-fls-form-error]` має абсолютне позиціонування всередині обгортки поля. Його поява не змінює висоту форми. Для нового розташування використовуйте CSS-змінні, зберігаючи місце для повідомлення між полями:

- `--form-field-gap`, `--form-label-size` — підпис і відстань до поля.
- `--form-input-height`, `--form-input-padding`, `--form-textarea-height` — розміри полів.
- `--form-error-left`, `--form-error-max-width`, `--form-error-color` — повідомлення.
- `--checkbox-size`, `--checkbox-gap`, `--checkbox-text-size` — звичайна галочка.

Загальна серверна помилка `.form__status` оформлюється окремо від помилки поля й може займати місце у формі. Для Subscribe вона біла, по центру, з відступом 8 px. Не переносити це оформлення на абсолютні `[data-fls-form-error]` і не створювати друге повідомлення паралельно з `forms.setFeedback()`.

У `ui-preview.html` є окремі приклади обох форм Account Settings, Login, Registration, Recovery, Reset, Contacts, Subscribe, Billing та Add card. Стан validation показує помилки без очищення значень, а success у Contacts/Subscribe відкриває готову модалку без запиту.

## Поведінка форм

| Форми | Специфічна поведінка |
| --- | --- |
| Login, recovery, reset | Перемикання кроків і наявна логіка відновлення у `loginbody.js` |
| Registration | Композиція спільних полів і обов’язкової галочки |
| Account settings | Повідомлення про результат збереження у `accountform.js` |
| Billing | Поля компанії та підтвердження виходу з незбереженими змінами |
| Payment methods | Preview-маски, розкриття форми, діалоги карток |
| Contacts | Preview із валідацією; готова success-модалка. Реальний handler ще не підключений |
| Subscribe, promo | Валідація та preview; для Subscribe уже є success-модалка |
| Search, downloads, catalog filters | UI полів і фільтрів без обов’язкових полів; реальні запити, фільтрацію даних і пагінацію підключаються з боку WordPress. `downloadssection.js` містить лише імпорт стилів |

`data-ui-preview-form` перевіряє поля та запобігає відправці статичного макета. При підключенні реального handler цей атрибут потрібно прибрати. Нові API або backend-контракти цими компонентами не додаються.

Повні сценарії, лоадери, модалки, формати відповідей і API: [інструкція інтеграції](../../files/woocommerce-integration.md).
