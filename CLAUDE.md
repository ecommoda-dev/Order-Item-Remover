# حذف منتج من الأوردر (`Order-Item-Remover`)

> 🗑️ **18-11-2026 — الواجهة المستقلة (`index.html`) اتحذفت بقرار أحمد.** الريبو بقى **Worker فقط**، والواجهة الوحيدة `Order-Item-Remover.html` في `Warehouse-Operations-Center`. رابط GitHub Pages القديم بيدّي `404` **بلا إعادة توجيه**، ومفيش نقطة رجوع مستقلة. ⚠️ أي ذكر تحت لـ«الواجهة المستقلة» / `index.html` / «نقطة رجوع» / «مجمّدة» بيوصف الوضع **قبل الحذف** (تاريخي) — وأي تعديل واجهة بيتعمل في الهب بس.

![version](https://img.shields.io/badge/version-v1.8.0-blue)

**بتعمل إيه:** حذف منتج واحد لسه Unfulfilled بالكامل من أوردر COD غير مسدد، بدل إلغاء الأوردر كله.
**مين بيستخدمها:** خدمة العملاء / إدارة الأوردرات
**الإصدار:** Worker `v1.10.0` · الواجهة (الهب) `v1.84.0` · `MIN_WORKER_VERSION = 1.7.0` (في الهب: `remover.min`)

## الروابط

```
الواجهة    : https://ecommoda-dev.github.io/Order-Item-Remover/
الـ Worker : https://order-item-remover-worker.ecommoda-dev.workers.dev
اسم الـ Worker في الداشبورد: order-item-remover-worker     ← لازم يطابق name في wrangler.toml
```

## الـ Endpoints

| `?action=` | بيعمل إيه |
|---|---|
| `lookup_order` | البحث عن أوردر + جلب منتجاته Unfulfilled — بـ `?order=` (الاسم) أو `?id=` (باركود فاتورة شوبيفاي = Order ID رقمي) أو `?tracking=` (تراكينج بوسطة). **باراميتر واحد بس** (أكتر = `400`) — v1.7.0 |
| `remove_item` | حذف بند من الأوردر (Order Editing API — quantity → 0، بدون استرجاع مخزون أبدًا) + تحديث `custom.manual_status` (لو الانتقال مسموح) و`custom.cancel_manual_reason`. **من v1.4.0** بيعدّي على حارس §PREFLIGHT الأول — قيمة مرفوضة = `409` و**صفر كتابة** |
| `check_employee` / `register_pin` / `verify_employee` / `log_logout` / `get_employees` | Universal D1 Auth |
| `get_logs` / `get_logs_count` / `get_logs_export` | سجل العمليات — فلترة server-side بقوايم (`employees` · `types` · **`results`** CSV) + `search` + **`sku`** + `dateFrom`/`dateTo` + **`sortBy`/`sortDir`** (من v1.5.0 · `LOG_SORT_COLUMNS` بقايمة بيضا — من v1.10.0 بـ `hasOwnProperty` وكاسر تعادل `id`؛ الافتراضي `timestamp DESC, id DESC`). `limit` 1..100 · `offset` ≥ 0 (قيمة مش رقم = الافتراضي — v1.10.0). التصدير بيرجّع `cap`/`total`/`truncated` |
| `diag` | فحص ذاتي: OAuth · صلاحيات write_order_edits/read_order_edits · D1 · Origin — من v1.10.0 كمان (بنفس شكل الكائن) `shopifyApp` (تطبيق شوبيفاي — Custom App) · `shopifyApiVersion` (المطلوب · الفعلي) · `throttleStatus` · `queryCost` |
| `get_config` | نسخة الـ Worker (لمقارنتها بنسخة الواجهة) |

## D1

```
tool  : order_item_remover
type  : remove_item · remove_failed · login · logout
```

> مسجَّلة في `ecommoda-constants` §7 (v1.3.0) — قبل أول `writeLog`.

> ℹ️ كل `remove_item` ناجح بيكتب سطر تاني تحت `tool = 'metafields_change'` ·
> `type = 'update'` (لو تحديث `custom.manual_status` اتنفذ فعليًا) — القيمتين
> دول مسجَّلين بالفعل في `ecommoda-constants` §7 تحت "Metafields Change Log"،
> مش خاصّين بالأداة دي.

> ✅ **شكل `extra` في صف `metafields_change` (من v1.8.0 — 14-12-2026):** `{ sourceTool: 'order_item_remover', metafieldKey: 'manual_status',
> newValue: 'Pending Edit', workerTimestamp, field: 'custom.manual_status', previousValue }` — نفس شكل `order_status`/`order_cancel`.
> قبل v1.8.0 كان فيه `sourceTool` و`newValue` بس، من غير `metafieldKey` (المفتاح في `field = 'custom.manual_status'`)، فشرط الدمج (ب) في Rule 9
> (`ecommoda-order-lifecycle` v1.18.0) ماكانش بيربط الصف بتوأم Flow (ديسمبر: 33 صف، 33 ليهم توأم). الصفوف القديمة اتصحّحت بـ `fix-item-remover-mfshape.sql`
> بعد النشر وبعد Time Travel bookmark.

> 🟢 **v1.5.1:** `search` و`sku` في `get_logs*` بيقبلوا **قيم متعددة بفاصلة = OR** (توكنز فلتر النص في الواجهة). قيمة واحدة بلا فاصلة = السلوك القديم.

> 🟢 **v1.5.0 (18-11-2026) — تاب السجل في الهب على المعيار الأحدث:** فلاتر `results` (`success|warning` من `extra.result` على `remove_item` · `error` = `remove_failed`) و`sku` والترتيب server-side. و`lookup_order` بيرجّع `productId`/`variantId` (`variant { id title product { id } }`) و`remove_item` بيكتبهم في `extra` صف السجل — الواجهة بتبني منهم لينك الـ variant من الـ SKU. الصفوف القديمة بلا المعرّفين = SKU نص عادي. `MIN_WORKER_VERSION` ما اترفعش (تدهور آمن). ⚠️ `product { id }` بيحتاج `read_products` على الـ Custom App المشترك (موجودة أصلاً لباقي الأدوات).

> 🟢 **من v1.4.1: حارس الطبقة ٥ جوّه `writeLog`** (`ecommoda-worker-builder`
> Step 7-ج). أي `(tool, type)` مش في `LOG_REGISTRY` بتتكتب عادي +
> `extra._unregistered = true` + UPSERT صامت في `log_value_alerts` المشترك
> (`ecommoda-constants` §2). **مفيش رفض كتابة أبدًا.** المصدر: `log-values.json`
> جنب `index.js` — `node check-log-values.mjs` لازم يعدّي `exit 0` قبل أي تسليم.

## 🟢 البحث بـ Order ID وتراكينج بوسطة (v1.7.0 · أحمد 30-11-2026)

مربع الإدخال الموحّد في الواجهة (نفس مربع «قسم التغليف») بيعرّف النوع بالطول، و`lookup_order` بقى بيقبله:

| الباراميتر | الطول (الواجهة) | بيحصل إيه |
|---|---|---|
| `order` | ١–٧ أرقام | `findOrderByName` — زي ما كان |
| `id` | ١٣–١٥ رقم | `getOrderById('gid://shopify/Order/<id>')` — أرقام بس (٦–٢٠) |
| `tracking` | ٩–١٠ أرقام | `GET app.bosta.co/api/v2/deliveries/business/{tn}` ← `businessReference` ← `findOrderByName` |

- 🔴 **قراءة بحتة — صفر كتابة** في المسارين الجداد. تراكينج من غير `BOSTA_API_KEY` = `500` برسالة صريحة (مش «مش موجود»)؛ تراكينج مجهول أو شحنة بلا `businessReference` = `404` بسبب مكتوب.
- ⚠️ **الرد ممكن يبقى `{data:{…}}` أو الكائن نفسه** — بنقرا الاتنين. ⚠️ **ما اتجرّبش على بوسطة حقيقية** (اتقاس على fetch مزيّف: ١٠ حالات) — أول تراكينج حقيقي بعد النشر هو الاختبار.
- ⚠️ شحنة الاسترجاع/الاستبدال بتشيل نفس `businessReference` (`#12345`) فهتفتح نفس الأوردر — الحذف نفسه لسه محكوم بـ S1 وحارس الأهلية.
- 🔴 **`MIN_WORKER_VERSION` → `1.7.0`**: Worker أقدم بيرد `400 «اكتب رقم الأوردر»` على `id`/`tracking`.

## 🔴 أوردر مرفوع على بوسطة (S1) — إلغاء الشحنة ومسح العلامات (v1.6.0 · أحمد 30-11-2026)

لو الأوردر عليه تاج `Bosta_Uploaded_S1` **أو** رقم تتبع في `custom.bosta_tracking_number_s1` (نفس حارس الرفع المكرر في `Bosta-Orders-Upload`)، `remove_item` بيعمل بالترتيب ده:

```
① §PREFLIGHT (تعريفات الميتافيلد) — زي ما هو
② إلغاء شحنة بوسطة  DELETE app.bosta.co/api/v2/deliveries/business/{tracking}/terminate
   (404 + errorCode 1066 = اتلغت خلاص = نجاح)        ← فشله = 409 وصفر لمسة
③ حذف البند (orderEditCommit — مالوش رجعة)
④ مسح التاج Bosta_Uploaded_S1 + مسح custom.bosta_tracking_number_s1  (mutation منفصلة لكل واحد)
⑤ الحالة/السبب (Pending Edit + المنتج غير متوفر) — زي ما هو
```

- 🔴 **الإلغاء قبل الحذف** — الإلغاء بيتكرر بأمان (`alreadyGone`) والحذف مالوش رجعة. لو الحذف وقع بعد الإلغاء، الرسالة بتقول إن الشحنة اتلغت وإعادة المحاولة آمنة.
- 🔴 **`409` بصفر كتابة** (stage `preflight`، والتمييز في `extra.bostaStage`): `terminate_failed` (بوسطة رفضت — مفروض مستحيلة لأن الأوردر Unfulfilled) · `no_tracking` (تاج من غير رقم تتبع صالح — مش هنعرف نلغي) · `no_api_key`.
- فشل مسح التاج/الرقم بعد الحذف = `warning` (الحذف اتنفّذ) — والرسالة بتقول إيه اللي لسه ممسوح.
- ✅ `lookup_order` بيرجّع `order.bostaUpload { uploaded, tracking, hasTag, cannotCancel }` والواجهة بتعرض تحذير في نافذة التأكيد.
- 📊 التسجيل: حقول `extra.bosta` (`tracking` · `cancelled` · `alreadyGone` · `tagCleared` · `mfCleared`) على صف `remove_item`/`remove_failed` — **مفيش `type` جديد** ومفيش صف تحت `bosta_orders_upload` (قرار أحمد).
- 🔑 **Secret جديد: `BOSTA_API_KEY`** (نفس قيمة `bosta-orders-upload-worker`). Authorization خام بلا `Bearer`. `?action=diag` بيفحصه (`bostaApiKey`).
- ⛔ **الكود منسوخ** من `Bosta-Orders-Upload/index.js` (`terminateDelivery` · اسم التاج · مفتاح الميتافيلد) — أي تغيير هناك يتعمل هنا.
- ⛔ **الميتافيلد القديم `custom.bosta_tracking_number` متجاهَل بقرار** (أحمد هيمسحه من المتجر).
- ⚠️ **ما اتجرّبش على بوسطة/شوبيفاي حقيقيين** — اتقاس على fetch مزيّف (٦ حالات: بلا رفع · مرفوع · ملغية خلاص · فشل الإلغاء · تاج بلا رقم · مفتاح ناقص). أول أوردر حقيقي بعد النشر هو الاختبار.

## المضبوط فعليًا في الداشبورد

> اللي **متظبط بالفعل** — مش اللي المفروض يكون. يتحدّث بعد الربط والتحقق (§11).

```
Bindings : DB → ecommoda-dev-logs                     ← لسه محتاج تحقق بعد الربط
Secrets  : WORKER_SECRET · CLIENT_ID · CLIENT_SECRET · BOSTA_API_KEY ← WORKER_SECRET = قيمة مجموعة warehouse_ops (اتوحّدت واتجرّبت 05-09-2026)
Vars     : SHOP_DOMAIN                                 ← من [vars] في wrangler.toml — بيتطبّق مع Workers Builds
Build watch paths : index.js + wrangler.toml فقط (chips منفصلة) ← قرار أحمد 10-12-2026: مظبوطة كده على **كل** الـ Workers
compatibility_date: 2026-09-03                         ← اتحرّك 03-09-2026 بعد فحص الأعلام (R12)
```
> 🔗 **`WORKER_SECRET` مشترك — مجموعة `warehouse_ops`.** القيمة **واحدة**
> في `order-printer-worker` و`orders-packing-checker-worker` و
> `order-item-remover-worker` (`ecommoda-constants` §6 · مجموعات السر).
> **متغيّرهاش في أداة واحدة** — التغيير بيكسر الباقي. التدوير بيمسّ التلاتة
> مع بعض + Promote للتلاتة + حقل السر في الهب.
> `employees-admin-panel-worker` **مستثنى صراحةً** — أداة إدارية وسرها فريد للأبد.
> البصمة القصيرة في `?action=diag` بتثبت إن التلاتة على نفس القيمة (الطول لوحده مابيثبتش).


## `compatibility_date` — اتحرّكت 03-09-2026 (R12)

```
2025-01-01  →  2026-09-03
```

**التاريخ ده بيعمل إيه:** بيقول لكلاودفلير «الكود ده اتكتب على السلوك اللي كان
موجود في اليوم ده». أي إصلاح **بيغيّر سلوك** ونزل بعد التاريخ ده مابيوصلش
للأداة إلا لما التاريخ يتحرّك بإيدك — عشان إصلاح في الـ runtime ما يكسرش أداة
شغّالة من غير ما حد يعمل deploy.

⚠️ **مش نسخة الـ runtime.** الـ Worker شغّال على أحدث runtime دايمًا مهما كان
التاريخ، وباتشات الأمان بتوصل عادي. المتجمّد هو **السلوك** بس.

**الفحص اللي اتعمل قبل التحريك** — كل سلوك اتغيّر افتراضيًا في الفترة دي
اتقارن بالكود الفعلي للأداة دي، مش بالتخمين ومش نقلًا عن أداة تانية:

| العَلَم | من | الأثر المحتمل | على الأداة دي |
|---|---|---|---|
| `fetch_iterable_type_support` | 2026-02-19 | **كاسر** — `Array` كـ body مابقاش يتحوّل لنص | ✅ آمن — كل `body:` في الملف `JSON.stringify(...)` (نص) |
| `strip_authorization_on_cross_origin_redirect` | 2025-09-01 | ترويسة `Authorization` بتتشال عند redirect لأصل تاني | ✅ آمن — مفيش `Authorization` في أي نداء **صادر**؛ شوبيفاي بتاخد `X-Shopify-Access-Token`. الترويسة دي بتتقرا من الطلب **الوارد** بس |
| `enable_nodejs_global_timers` | 2026-02-10 | `setTimeout` بترجّع `Timeout` مش رقم | ✅ آمن — كل النداءات جوّه `new Promise(r => setTimeout(r, …))` ومفيش استخدام لقيمة الإرجاع |
| `nodejs_compat` + `_v2` | 2026-08-04 | بيتفعّلوا افتراضيًا ويضيفوا globals (`process` · `Buffer`…) | ✅ آمن — صفر تعارض أسماء في الملف |
| `urlpattern_standard` · `strip_bom_in_read_all_text` · `text_decoder_replace_surrogates` · `require_returns_default_export` · `rpc_params_dup_stubs` | 2025-05 → 2026-02 | — | ✅ غير منطبقة — `URLPattern` · `readAllText` · `TextDecoder` · `require()` · RPC كلها **صفر استخدام** |
| باقي أعلام `node:*` | 2025-09 → 2026-03 | وحدات Node إضافية | ✅ غير منطبقة — الأداة مش بتستخدم Node |

**مفيش `compatibility_flags`** — الافتراضي مظبوط، ومفيش داعي لأي استثناء.

⚠️ **لو ظهر أي سلوك غريب بعد النشر**، الرجوع خطوة واحدة: رجّع التاريخ لـ
`2025-01-01` وانشر. الأعلام كلها ليها نسخة `disable_*` كمان لو الحاجة لواحد بعينه.


## CORS

`ALLOWED_ORIGINS` صارمة (بدون wildcard) — لأن الأداة **كتابة/هدّامة** (بتحذف بند من أوردر حي).

## قيود جوهرية — قرار متعمَّد

- تشتغل بس على أوردرات `displayFinancialStatus = PENDING` (COD غير متسدد). الأوردرات المتسددة أونلاين ممنوع الحذف منها من هنا — قرار أحمد 26-08-2026، لا استرجاع تلقائي مطبَّق.
- بس البنود اللي كميتها كلها Unfulfilled (مفيش أي جزء اتشحن) قابلة للحذف الكامل.
- الحذف عبر `orderEditSetQuantity(quantity: 0)` — مفيش mutation مباشرة لحذف بند في Shopify (مؤكَّد ضد سكيما 2026-01 الحية، واتفحص تاني على 2026-10 يوم 27-12-2026).
- محتاج صلاحية `write_order_edits` + `read_order_edits` — **مختلفة عن** `write_orders` العادية. استخدم `?action=diag` للتأكد.
- الحذف مش بيرجع تلقائيًا — لو غلط، المنتج يتضاف يدويًا من شوبيفاي.
- **استرجاع المخزون معطّل دائمًا وغير قابل للتعديل** — قرار أحمد 28-08-2026: المخزن بيستخدم الأداة دي بس لما المنتج يكون فعليًا غير متوفر بالمخزن. `restock: false` مفروضة من الواجهة (شيك بوكس مقفول) **و**من الـ Worker (دفاع مزدوج — أي قيمة من العميل بتتجاهل).
- **كل حذف بيحدّث** `custom.manual_status → Pending Edit` (بس لو الحالة الحالية `Confirmed` أو `Confirmed + Edit` أو `Ready` — `Confirmed + Edit` اتضافت في v1.7.1 بقرار أحمد 10-12-2026 (توسعة عن `ecommoda-order-lifecycle` §1.4 · بلاغ #69709)، وإلا يتخطاها مع warning) **و**`custom.cancel_manual_reason → المنتج غير متوفر` (دايمًا). نوع الميتافيلد **وقايمة `choices` بتاعته** بيتقروا ديناميكيًا من التعريف الحي في شوبيفاي — ومن v1.4.0 الفحص بيحصل **قبل** أي كتابة (تحت).
- نافذة التأكيد بتتطلب تأكيدين إلزاميين (مراجعة المخزون + قطع الفاتورة) قبل تفعيل زرار الحذف.
- بعد أي حذف ناجح (نجاح أو تحذير)، الواجهة ترجع تلقائيًا لوضعها الافتراضي (مربع البحث فاضي) — مفيش عرض دائم لتفاصيل العملية في الشاشة، التفاصيل الكاملة في تاب "سجل العمليات".

## 🔴 حارس §PREFLIGHT — قيمة مرفوضة = صفر حذف (v1.4.0 · قرار أحمد 07-09-2026)

**البلاغ:** الأوردر `#53737` — الموظف حذف بند، والتوست طلع أصفر:

```
تم حذف "Shoe Washing Bag …" من الأوردر #53737 — ⚠️ تعذّر تحديث الحالة/السبب:
metafieldsSet: Value does not exist in provided choices: ["لا يرد نهائي على المندوب", …]
```

**السبب:** `CANCEL_MANUAL_REASON_VALUE` كانت `'عطلان'`، والقيمة دي **مش موجودة
أصلاً** في `choices` بتاعة تعريف `custom.cancel_manual_reason` على شوبيفاي.
يعني الفشل ده **مش حالة نادرة** — كان بيحصل في **كل** حذف من أول يوم، والحالة
والسبب ما اتكتبوش ولا مرة. القيمة المعتمدة بقت **`'المنتج غير متوفر'`** — اتأكّد
وجودها في القايمة الحيّة (07-09-2026).

**الأخطر من القيمة الغلط: الترتيب.** الكود كان:

```
① احذف البند (orderEditCommit — مالوش رجعة)
② اكتب الميتافيلدات
③ لو ② فشلت → رجّع 'warning'
```

يعني أي خطأ في ② بيسيب **بند متحذف من أوردر حي** وحالة/سبب **مش متكتبين**،
والموظف بيشوف توست بيختفي لوحده بعد ٦ ثواني.

### اللي اتعمل

| # | التغيير | فين |
|---|---|---|
| ① | `CANCEL_MANUAL_REASON_VALUE = 'المنتج غير متوفر'` | `index.js` §CONSTANTS |
| ② | `getMetafieldDefinitions` بترجّع `{ type, choices }` — كانت بترجّع الـ `type` بس | `index.js` §SHOPIFY |
| ③ | `checkStatusMetafieldValues` + استدعاؤها **قبل** `removeLineItem` — قيمة مرفوضة = `409` و**صفر كتابة** | `index.js` §PREFLIGHT |
| ④ | بند `metafieldValues` في `diag` — نفس الفحص كبند أحمر في 🩺 فحص النظام | `index.js` §HANDLER |
| ⑤ | نافذة نتيجة بدل التوست في التحذير/الفشل | `index.html` §OUTCOME-MODAL |

> 🔴 **الترتيب هو الحارس.** تحريك كتلة §PREFLIGHT تحت `removeLineItem` بيرجّع
> الباج بالحرف. الكتلة موجودة **بعد** فحوص الأهلية و**قبل** أول كتابة، وده
> مكانها الوحيد الصح.

> 🔴 **التعريفات بتتجاب مرة واحدة وبتتمرّر.** `updateOrderStatusMetafields` بقت
> بتاخد `defs` كـ parameter بدل ما تجيبها تاني. نداء تاني معناه إن اللي اتفحص
> مش بالضرورة اللي هيتكتب — نفس الفجوة اللي الحارس اتكتب عشانها.

> ⚠️ **`choices` بترجع نص JSON مش مصفوفة**، والتعريف اللي مالوش قيود مافيهوش
> الحقل أصلاً. `choices = null` معناها **«أي قيمة مقبولة»** مش «مفيش قيمة
> مقبولة» — عكسها بيقفل الأداة على كل ميتافيلد حر.

> ⚠️ **`manual_status` بيتفحص بس لو الانتقال مسموح** — لو مش مسموح فالقيمة مش
> هتتكتب أصلاً، فقيدها مش مهم. اللي بيتفحص هو اللي بيتكتب بالظبط.

> ⚠️ **الرفض بيتسجّل في D1 تحت `remove_failed`** — **مفيش `type` جديد**، فعقد
> `ecommoda-constants` §7 ما اتغيّرش. التمييز من `extra.blocked = true` و
> `extra.stage = 'preflight'`.

### نافذة النتيجة — بدل التوست

التوست بيختفي لوحده بعد ثوانٍ. التلات حالات دي محتاجة **علم** الموظف على الأقل،
واتنين منهم محتاجين **فعل**:

| الحالة | معناها | النافذة بتقول |
|---|---|---|
| `blocked` | اتلغت قبل التنفيذ · الأوردر ما اتلمسش | القيمة المرفوضة + **قايمة الخيارات المسموحة** + المطلوب |
| `warning` | البند **اتحذف** والحالة/السبب لأ | «الحذف مالوش رجعة» + خطوات الإصلاح اليدوي |
| `error`   | فشل أثناء التنفيذ | «افحص حالة الأوردر على شوبيفاي قبل أي محاولة تانية» |

- **النجاح الكامل بيفضل توست** — مالوش أي فعل مطلوب، والقاعدة القديمة (الرجوع
  لوضع افتراضي بلا عرض دائم) لسه سارية عليه.
- ⚠️ **مفيش `onclick` على الـ overlay** — الضغط بره النافذة **مايقفلهاش**. ده
  الفرق الوحيد بينها وبين نافذة التأكيد، وسببه إن الموظف بيدوس على الشاشة كتير.
- ⚠️ **الكود مكرّر حرفيًا في `Warehouse-Operations-Center/remove.html`** — أي
  تعديل لازم يحصل في الاتنين في نفس التمريرة (درس R1). الفرق الوحيد المقصود:
  الهب بيستخدم `esc` من `shared/shell.js`، والأداة المستقلة عندها `ocEsc` محلية.

## خط الأساس بعد النقل

> أداة جديدة من الصفر — مفيش خط أساس سابق تتقارن بيه (§0-ب في `ecommoda-tool-migration-playbook`).

## فخاخ الأداة دي

- **`ALLOWED_ORIGINS` كاملة — الـ TODO اتشال في v1.2.0** (R14). الرابط الفعلي
  (`https://ecommoda-dev.github.io`) موجود، والـ Origin بيتبعت **domain-level**
  (بدون مسار)، فمفيش تعديل مطلوب إلا لو الواجهة نُشرت على دومين مختلف تمامًا.
  التعليق القديم كان بيوحي بالعكس.
- **`SHOP_DOMAIN_FALLBACK` اتشال في v1.2.0** — كان ثابت **ميّت** (صفر استخدام)،
  وهو بقايا من نمط الـ fallback الصامت اللي التلات أدوات التانية مافيهاش منه
  ولا واحد. سيبه كان بيدي فخ جاهز لأي حد يوصّله بعدين: `SHOP_DOMAIN` ناقص
  بيبقى نداء على دومين مزروع بدل خطأ صريح.
- 🐛 **حارس النسخة كان مكسور لحد v1.2.0** — الفحص كان `workerVersion !==
  TOOL_VERSION`، تطابق **حرفي** بين `'1.1.0'` (اللي `get_config` بيرجّعه) و
  `'v1.1.0'` (بادئة الواجهة). المقارنة دي **بتفشل دايمًا**، يعني زرار «⚠️ نسخة
  الـ Worker مختلفة» كان ظاهر على طول حتى والنسختين متطابقتين — **حارس بيصرخ
  دايمًا = حارس مطفي**. بقى `MIN_WORKER_VERSION` + `cmpVersion()` (حد أدنى
  رقمي بيشيل بادئة الـ v) زي باقي الأدوات.
- **`assertEnv` بيتنادى قبل أي نداء شوبيفاي** (من v1.2.0) في `lookup_order`
  و`remove_item`. و`?action=diag` **بيبلّغ نتيجته كنص مابيرميش** — الغرض منه
  إنه يشتغل بالظبط لما حاجة ناقصة.
- 🔗 **`WORKER_SECRET` مشترك مع `order-printer-worker` و`orders-packing-checker-worker`**
  (مجموعة `warehouse_ops` — `ecommoda-constants` §6). **متغيّرهوش هنا لوحده** —
  التغيير بيكسر الأداتين التانيين والهب. و`?action=diag` بيعرض **بصمة** السر
  (٨ خانات hex من SHA-256) — لازم تطابق البصمة في الأداتين التانيين. الطول
  لوحده مابيثبتش حاجة: سرّين مختلفين بنفس الطول شكلهم واحد.
- **`getAccessToken` متكاش من v1.3.0** — و`invalidateAccessToken()` بتتنادى من
  `shopifyGQL` على **401**. متلغيش الكاش عشان «الأداة بتتصرّف غريب» — الفرع
  الصح هو الـ 401 وهو موجود. والكاش في ذاكرة الـ isolate بس، مش KV ومش Cache API.
- **`token` في `shopifyGQL` بارامتر بيتعاد إسناده جوّه فرع الـ 401** — متخليهوش
  `const`، الفرع بيقع بصمت في وضع non-strict أو بيرمي في strict.
- **`LS_SECRET` هو المفتاح الوحيد في `localStorage` من v1.3.0** — `LS_URL`
  و`LS_ADMIN_URL` اتشالوا (Standards #28 · §5b). `WORKER_URL` ثابت في `§CONFIG`،
  وفيه بلوك `cleanupLegacyConfig()` بيمسح المفتاحين القدام من متصفحات كانت
  شغّالة على النسخة القديمة. **⚠️ `LS_SECRET` مش في قايمة المسح** — لو اتحط
  فيها، كل موظف هيترمي على شاشة الإعدادات بعد أول تحديث.
- **تصدير السجل بيبلّغ عن الاقتطاع** — الرد فيه `cap`/`total`/`truncated`
  والواجهة بتعرض توست. **ممنوع** ترجّع للقص الصامت. ونوع التوست `'warning'`
  مش `'warn'` — الأداة معرّفة `.toast-warning` بس، وأي اسم تاني بيدي توست
  **بلا خلفية** (بيبان أبيض على أبيض).
- 🔴 **`CANCEL_MANUAL_REASON_VALUE` لازم تكون ضمن `choices` بتاعة التعريف الحي.**
  متغيّرهاش من غير ما تتأكد من القايمة على شوبيفاي — والحارس (§PREFLIGHT فوق)
  بيمنع الحذف بالكامل لو اتغيّرت لقيمة مش موجودة، فالفشل بقى **معلن ومجاني**
  بدل بند متحذف بلا سبب مكتوب.
- **`MIN_WORKER_VERSION` بقى `1.4.0`** — الواجهة بقت بتعتمد على حارس §PREFLIGHT
  فعلاً (الوعد اللي بتقوله للموظف: «العملية بتتلغي بالكامل»). Worker أقدم بيحذف
  الأول ويفشل بعدين — **مش** حالة شفافة، فالترفيع مستوفي Standards #29.
  وقبله في v1.3.0 اترفع لـ `1.3.0` لأن الواجهة بقت بتقرا `cap`/`total`/`truncated`
  في `get_logs_export`، وWorker أقدم بيرجّع رد ناقص **من غير خطأ** فالقصّ يرجع صامت.

## استرجاع النسخ القديمة

> غير منطبق — أداة جديدة، مفيش نسخ قديمة.

## بصمة المهارات

| المهارة | الإصدار وقت آخر تعديل |
|---|---|
| ecommoda-worker-builder | v4.6.1 |
| ecommoda-html-builder | **v10.7.0** (الواجهة في الهب — `Order-Item-Remover.html` · هب v1.119.0 · 28-12-2026) |
| shopify-graphql-helper | v3.4.0 (§1B ترقية 2026-10 فقط — باقي البنود ماتراجعتش) |
| ecommoda-order-lifecycle | v1.18.0 (Rule 9 — شكل صف `metafields_change`) |
| ecommoda-constants | v6.5.0 (§1 API Version فقط — باقي البنود ماتراجعتش) |

آخر تحديث: 28-12-2026 (v1.10.0 — مطابقة `ecommoda-worker-builder` v4.6.1: حراسة صفحات السجل وترتيبه + حارس `WORKER_SECRET` بـ `trim` + retry لـ OAuth مع الكاش + تكلفة الاستعلام وسطري التطبيق والإصدار في `diag` — منطق الحذف ما اتلمسش)

آخر تحديث قبله: 27-12-2026 (v1.9.0 — Shopify Admin API `2026-01` → `2026-10`)

آخر مطابقة: 28-12-2026 · `index.js` v1.10.0 · الواجهة في الهب (الريبو Worker فقط)
(`worker-builder` v4.5.0 → v4.6.1: البند الوحيد في النطاق v4.6.0 🟡 — سطري التطبيق والإصدار في `diag`؛ ومعاه
بنود 🟡 قديمة كانت ناقصة: OAuth retry · `extensions.cost` · حراسة `parseInt` · `check-log-values.mjs` v3.2.)
🔴 معلّقة: — لا شيء

## مسائل مفتوحة

### ✅ اتقفلت في v1.4.1 (الطبقة ٥ — الحارس الديناميكي لقيم اللوج · 24-09-2026)

- ~~`check-log-values.mjs` كان بيدوّر على `type:` بنقطتين بس، فـobject
  shorthand (`{ tool, type }`) كان بيعدّي في صمت~~ — اتستبدل بالنسخة
  المصلَّحة. شغّلت بعد الاستبدال ورجعت `exit 0` من غير أي قيمة ناقصة — كل
  نداءات `writeLog` في `index.js` مكتوبة `type:` صريح أصلاً، مفيش shorthand.
- ~~مفيش حارس وقت التشغيل يمسك قيمة `(tool, type)` ديناميكية مش شايفها
  التحقق الساكن~~ — `§LOG-REG` جوّه `writeLog` (v1.4.1): قيمة غير مسجّلة في
  `LOG_REGISTRY` بتتكتب عادي (مفيش رفض كتابة أبدًا) + `extra._unregistered`
  + UPSERT صامت في `log_value_alerts` **بعد** الكتابة. `LOG_REGISTRY` مبني
  من `log-values.json` بعد ما `"update"` اتحط ليها `"tool": "metafields_change"`
  صراحةً — كانت بتتكتب تحت السجل المشترك من غير ما الملف الجديد يقوله.
- ~~بصمة المهارات في هيدر `index.js` كانت متأخرة عن الجدول هنا~~ —
  `ecommoda-worker-builder v1.0.0`/`ecommoda-constants v1.2.0` في الهيدر
  مقابل `v2.0.0`/`v1.6.0` هنا. اتصلّحت المصدرين معًا لأحدث نسخة (Rule 8).

### ✅ اتقفلت في v1.4.0 (بلاغ `#53737` · 07-09-2026)

- ~~`custom.cancel_manual_reason` بيتكتب `'عطلان'` — قيمة **مش موجودة** في
  `choices`، فكل حذف من أول يوم كان بيشيل البند ويفشل في كتابة الحالة/السبب~~ —
  بقت `'المنتج غير متوفر'` (القسم فوق).
- ~~الحذف بيتنفّذ **قبل** التحقق من قيم الميتافيلد، والحذف مالوش رجعة~~ — حارس
  §PREFLIGHT بيرفض قبل أي كتابة.
- ~~التحذير بيتعرض كتوست بيختفي لوحده~~ — بقى نافذة بتفاصيل كاملة.
- 🔴 **مطلوب Promote للـ Worker v1.4.0** — من غيره الحارس مش موجود، والهب
  (`remover.min = 1.4.0`) هيقول «Worker حذف منتج نسخة قديمة».

### ✅ اتقفلت في v1.3.0 (المرحلة ٠ + ٠ب — تحضير Warehouse Operations Center)

- ~~`getAccessToken` من غير كاش~~ — كاش الـ isolate من `Order-Printer` v2.2.0 + فرع 401.
- ~~`§SHARED` متأخرة (مفيش `buildLogFilterSQL` ولا `logParamsFrom` ولا فلتر تاريخ)~~ — اتوحّدت.
- ~~`getLogsExport` بتقص في السكوت~~ — بترجّع `cap`/`total`/`truncated` + تحذير في الواجهة.
- ~~`WORKER_URL` في `localStorage` + حقل إعدادات~~ — ثابت في `§CONFIG`.
- ~~`ADMIN_WORKER_URL` إعداد ميّت~~ — اتشال بالكامل (كان بيتخزّن وبيتعرض وما بيتقريش ولا مرة).
- ~~سر فردي بيخلّي الهب محتاج حقل لكل Worker~~ — انضمّت لمجموعة `warehouse_ops`.
- ~~الـ Changelog في الواجهة: بادج «آخر نسخة» ديناميكي فوق محتوى 28-08، ومفيش
  إدخال لـ `v1.2.0` خالص~~ — الإدخالات اتضافت والبلوك القديم اتسمّى `v1.1.0`.

### ✅ اتقفلت في v1.2.0 (مراجعة الكود 03-09-2026)

- ~~**R14** — الأداة خارج معيار v2.0.0~~ — `assertEnv` اتضاف · الـ `TODO`
  المضلّل اتشال · `SHOP_DOMAIN_FALLBACK` الميّت اتشال · حارس النسخة المكسور
  اتصلّح (بند اتكشف أثناء التنفيذ، مش في المراجعة).
- ~~**R6** — مفيش حارس لـ `WORKER_SECRET` الغايب~~ — اتضاف.
- ~~**R12** — `compatibility_date` غير موحّد~~ — اتحرّك لـ 2026-09-03 بعد فحص
  الأعلام على الكود الفعلي (القسم فوق).

### لسه مفتوحة

- 🔴 **S2 (استرجاع/استبدال) موقوف** (قرار أحمد 30-11-2026): حذف منتج من أوردر عليه شحنة `Bosta_Uploaded_S2` / `custom.bosta_tracking_number_s2` **مابيلغيش الشحنة ومابيمسحش التاج ولا الرقم**، و`status_2_r_e` (مثلاً `In-Return`) بيفضل زي ما هو. لو اتقرر يتفعّل: إلغاء شحنة الدورة + مسح `_s2`/التاج + قرار في حالة `status_2_r_e`.
- 🟡 **`Authorization` في `remove_item` على أوردر مرفوع** معتمد على `BOSTA_API_KEY` — لازم Promote بعد إضافته.

- ✅ 28-12-2026 (هب v1.119.0): الواجهة على `ecommoda-html-builder` v10.7.0 — تاب السجل على `EcoTable` (`mode:'server'`) بنفس باراميترات `logParamsFrom` ومفاتيح `LOG_SORT_COLUMNS`. صفر تعديل Worker ولا `min`، ومسار الحذف ما اتلمسش.
- ✅ `Build watch paths` مضبوطة على `index.js` + `wrangler.toml` فقط (قرار أحمد 10-12-2026 — **كل** الـ Workers بنفس الضبط). ⚠️ ملاحظة 10-12-2026: بناء فرع غير الإنتاج (Preview) لـ`warehouse-operations-center-worker` اشتغل وفشل على commits HTML بس، بينما `main` ما بنتش — يعني الـ paths على الأرجح مابتطبّقش على بناءات الفروع غير الإنتاج. ✅ اتأكّد 10-12-2026: السبب تاب **Previews Base** (`*` + `wrangler preview` بدون `previews` block للـ D1) — راجع `Warehouse-Operations-Center/CLAUDE.md` ملاحظة 10-12-2026؛ الحل من الداشبورد (تعطيل Preview builds أو ضبط paths).
- الأداة اتبنيت مباشرة من الصفر (§9 في `ecommoda-tool-migration-playbook`) — مفيش سحب من Cloudflare، الكود مصدره `ecommoda-worker-builder`/`ecommoda-html-builder` مباشرة.
