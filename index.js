// ══════════════════════════════════════════════════════════════════
// §HEADER
// EcomModa — Order Item Remover Worker
// Version: 1.10.0
//   v1.10.0 (28-12-2026) — مطابقة `ecommoda-worker-builder` v4.6.1. ⚠️ منطق lookup_order/remove_item/§PREFLIGHT ما اتلمسش.
//   🔴 get_logs: حراسة limit/offset (Number.isFinite + clamp — كان `limit=abc` بيوصل D1 كـ NaN) · logOrderBy بـ
//   hasOwnProperty (`sortBy=constructor` كان بيلزق دالة في الـ SQL → 500) + كاسر تعادل `id` (الافتراضي = timestamp DESC, id DESC).
//   🟡 حارس WORKER_SECRET بقى `typeof … !== 'string' || !trim()` (سر كله مسافات كان بيعدّي) · fetchAccessToken بـ
//   retry/backoff (OAUTH_MAX_ATTEMPTS = 3) والكاش زي ما هو · shopifyGQL بتلتقط extensions.cost (⑮) · diag (شكل الكائن
//   زي ما هو) زاد `shopifyApp` و`shopifyApiVersion` (diagShopifyApp بنفس API_VERSION) و`throttleStatus`/`queryCost`.
//   v1.9.0 (27-12-2026) — ترقية Shopify Admin API من 2026-01 لـ 2026-10 (`ecommoda-constants` §1 ·
//   `shopify-graphql-helper` v3.4.0 §1B). API_VERSION بس — 11 مستند GraphQL اتفحصوا على سكيما 2026-10 وكلهم
//   سليمين. مفيش gate على `displayFulfillmentStatus` (الأهلية = cancelledAt/closed/financial + `unfulfilledQuantity`
//   لكل بند) — فأوردر اتشالت كل بنوده وبقى FULFILLMENT_NOT_REQUIRED مش بيكسر حاجة هنا.
//   v1.8.0 (14-12-2026) — شكل صف `metafields_change` موحَّد (بلاغ ORDER-PRINTER-ZONE-REASSIGN-SOURCETOOL-ISSUE §7):
//   `extra.metafieldKey = 'manual_status'` (بدون `custom.`) + `workerTimestamp` اتضافوا جنب `sourceTool`/`newValue` اللي كانوا موجودين،
//   فشرط الدمج (ب) في Rule 9 بقى يربط الصف بتوأم Flow (ديسمبر: 33 صف، 33 ليهم توأم). `field` فاضل. القديم: `fix-item-remover-mfshape.sql`.
// Tier: 1 — Shopify order editing (removes an unfulfilled line item; irreversible
//           in the sense that Shopify keeps no "undo" — the item can only be
//           re-added manually afterward). Never restocks — mandatory S1/reason
//           metafield side effect on every removal (28-08-2026).
// Cloudflare Worker ES Module
// skills: ecommoda-worker-builder v4.6.1 · shopify-graphql-helper v3.4.0 ·
//         ecommoda-order-lifecycle v1.18.0 · ecommoda-constants v6.5.0 (28-12-2026)
//
// CHANGELOG v1.7.1 (10-12-2026 · طلب أحمد — بلاغ #69709):
//   - 🟢 `Confirmed + Edit` بقت مصدر مسموح لانتقال `Pending Edit` (S1_VALID_SOURCES_FOR_PENDING_EDIT).
//     قبل كده حذف منتج من أوردر حالته `Confirmed + Edit` كان بيحذف البند ويكتب سبب الإلغاء بس
//     ويرجّع `warning` («الانتقال غير مسموح»). ⚠️ ده توسعة عن جدول state-machines.md §1.4
//     (اللي بيسمح بـ Confirmed/Ready بس) — قرار أحمد، والمهارة بتتحدّث في جلسة منفصلة.
//   - ⚠️ صفر ترفيع لـ `MIN_WORKER_VERSION`: Worker أقدم بيفضل بالسلوك القديم (تحذير معلن، مش فشل صامت).
//
// CHANGELOG v1.7.0 (30-11-2026 · طلب أحمد):
//   - 🟢 `lookup_order` بقى بيقبل التلات أنواع اللي مربع الإدخال الموحّد في الواجهة بيعرّفها
//     بالطول: `?order=` (رقم الأوردر — زي ما كان) · `?id=` (باركود فاتورة شوبيفاي = Order ID رقمي
//     ← `getOrderById`) · `?tracking=` (تراكينج بوسطة ← `GET /deliveries/business/{tn}` ←
//     `businessReference` ← `findOrderByName`). باراميتر واحد بس في الطلب (أكتر = 400).
//   - 🔴 تراكينج من غير `BOSTA_API_KEY` = 500 برسالة صريحة (مش «مش موجود»). تراكينج بوسطة ما
//     عرفتوش أو شحنة من غير `businessReference` = 404 بسبب مكتوب. **القراءة بس** — صفر كتابة.
//   - ⚠️ `MIN_WORKER_VERSION` في الهب → `1.7.0`: Worker أقدم بيرد 400 «اكتب رقم الأوردر» على `id`/`tracking`.
//
// CHANGELOG v1.6.0 (30-11-2026 · طلب أحمد):
//   - 🔴 حذف منتج من أوردر **مرفوع على بوسطة (S1)** بقى بيلغي الشحنة ويمسح علاماتها:
//     ① إلغاء الشحنة عند بوسطة (`terminateDelivery` — نفس منطق Bosta-Orders-Upload)
//     ② حذف البند ③ مسح التاج `Bosta_Uploaded_S1` ④ مسح `custom.bosta_tracking_number_s1`.
//     الإلغاء **قبل** الحذف (الإلغاء بيتكرر بأمان، والحذف مالوش رجعة) — فشله = `409` وصفر لمسة.
//   - تاج من غير رقم تتبع = `409` (مش هنعرف نلغي). `BOSTA_API_KEY` ناقص + الأوردر مرفوع = `409`.
//   - ⛔ S1 بس. S2 (استرجاع/استبدال) موقوف بقرار أحمد — راجع «مسائل مفتوحة» في CLAUDE.md.
//   - ⛔ الميتافيلد القديم `custom.bosta_tracking_number` متجاهَل بقرار (أحمد هيمسحه من المتجر).
//   - `lookup_order` بيرجّع `bostaUpload` عشان الواجهة تحذّر قبل التأكيد.
//   - Secret جديد: `BOSTA_API_KEY` (نفس قيمة bosta-orders-upload-worker). `diag` بيفحصه.
//
// CHANGELOG v1.5.1:
//   - 🟢 `search` و`sku` في get_logs* بقوا بيقبلوا **قيم متعددة بفاصلة (OR)** — توكنز فلتر النص
//     في الواجهة (فلتر رأس العمود v8.6.0). قيمة واحدة بلا فاصلة = السلوك القديم بالحرف.
//
// CHANGELOG v1.5.0:
//   - 🟢 تاب «سجل العمليات» على معيار html-builder الأحدث (فلاتر رأس العمود
//     server-side): `get_logs`/`get_logs_count`/`get_logs_export` بقوا بيقبلوا
//     `results` (success|warning|error) و`sku` (بحث نصي) و`sortBy`/`sortDir`
//     (قايمة بيضا — LOG_SORT_COLUMNS) جنب `employees`/`types`/`search`/`dateFrom`/`dateTo`.
//   - 🟢 `lookup_order` بيرجّع `productId` و`variantId` (أرقام) لكل بند،
//     و`remove_item` بيكتبهم في `extra` صف السجل — الواجهة بتبني منهم لينك
//     صفحة الـ variant على شوبيفاي من SKU الجدول. الصفوف القديمة من غيرهم
//     بتتعرض SKU نص عادي (تدهور آمن — فمفيش ترفيع MIN_WORKER_VERSION).
//
// CHANGELOG v1.4.1:
//   - 🟢 الطبقة ٥ — الحارس الديناميكي لقيم اللوج (ecommoda-worker-builder
//     Step 7-ج). §LOG-REG جوّه writeLog: قيمة (tool, type) مش مسجّلة في
//     LOG_REGISTRY بتتكتب عادي (مفيش رفض كتابة أبدًا) + extra._unregistered
//     + UPSERT صامت في log_value_alerts بعد الكتابة. LOG_REGISTRY مبني من
//     log-values.json بعد ما "update" اتحط ليها "tool": "metafields_change"
//     صراحةً (كانت بتتكتب تحت السجل المشترك من غير ما الملف يقوله).
//   - `check-log-values.mjs` اتستبدل بالنسخة المصلَّحة (بتمسك object
//     shorthand `{ tool, type }` — الملف القديم كان بيدّي exit 0 وهو شايف
//     جزء بس من الأشكال). شغّلت هنا بعد الاستبدال ورجعت exit 0 من غير أي
//     قيمة ناقصة — كل نداءات writeLog في الملف مكتوبة `type:` صريح أصلاً.
//   - بصمة المهارات في الهيدر كانت متأخرة عن `CLAUDE.md` (ecommoda-worker-builder
//     v1.0.0 هنا مقابل v2.0.0 هناك) — اتصلّحت المصدرين معًا (Rule 8).
//
// CHANGELOG v1.2.0:
//   - 🟡 R14 — `assertEnv` اتضاف (الأداة كانت الوحيدة من الأربعة من غيره)
//     وبيتنادى قبل أي نداء شوبيفاي في `lookup_order` و`remove_item`.
//     و`?action=diag` بيبلّغ نتيجته كنص بدل ما يرمي.
//   - 🟡 R14 — الـ `TODO` المضلّل في `ALLOWED_ORIGINS` اتشال: الرابط الفعلي
//     موجود بالفعل والـ Origin بيتبعت domain-level، فمفيش تعديل مطلوب.
//   - 🟡 R14 — `SHOP_DOMAIN_FALLBACK` اتشال — ثابت **ميّت** (صفر استخدام)،
//     وهو بقايا من نمط الـ fallback الصامت اللي التلات أدوات التانية
//     مافيهاش منه ولا واحد. سيبه كان بيدي فخ لأي حد يوصّله بعدين.
//     (مراجعة 03-09-2026 · R14)
//   - 🟠 R6 — حارس `WORKER_SECRET` الغايب قبل فحص المصادقة. من غيره
//     `Bearer ${env.WORKER_SECRET}` بيتقيّم للنص الحرفي "Bearer undefined"
//     لو السيكرت اتنسي أو النسخة اتنشرت بدون Promote — فأي طلب بالرأس ده
//     كان بيعدّي المصادقة. الرد بقى 500 برسالة صريحة + step:'env'.
//     (مراجعة 03-09-2026 · R6)
// ══════════════════════════════════════════════════════════════════


// ══════════════════════════════════════════════════════════════════
// §CONSTANTS
// ══════════════════════════════════════════════════════════════════
const WORKER_VERSION = '1.10.0';
const TOOL_NAME       = 'order_item_remover'; // ⚠️ REGISTER in ecommoda-constants §7
                                                //    BEFORE first deploy — see README/handoff notes.
const API_VERSION     = '2026-10';   // ← مصدر واحد: shopifyGQL و diagShopifyApp (Step 5A ⑨)

// Only orders that are still fully unpaid (COD not yet captured) may have an
// item removed by this tool — Ahmed's explicit decision (26-08-2026): online
// pre-paid orders are blocked entirely, no auto-refund path is implemented.
const ALLOWED_FINANCIAL_STATUS = new Set(['PENDING']);

// This tool ONLY ever removes stock, never restocks it (Ahmed, 28-08-2026):
// the warehouse uses it exclusively when the item is physically unavailable.
// Enforced server-side in handleRemoveItem — any client-sent value is ignored.

// S1 side effect on every removal — verbatim strings from ecommoda-order-lifecycle
// state-machines.md §1. 'Pending Edit' is the exact state meaning "an item was
// found unavailable during picking/packing" — matches this tool's purpose.
const S1_PENDING_EDIT = 'Pending Edit';
// Allowed SOURCE states for the Pending Edit transition (state-machines.md §1.4,
// directly-confirmed rows — not the "inferred, ask Ahmed" ones) + 'Confirmed + Edit'
// (Ahmed, 10-12-2026 — extension beyond §1.4; skill update pending). Re-writing the
// same value (already Pending Edit) is treated as a no-op, not a transition.
const S1_VALID_SOURCES_FOR_PENDING_EDIT = new Set(['Confirmed', 'Confirmed + Edit', 'Ready', S1_PENDING_EDIT]);
// 🔴 القيمة دي **لازم** تكون واحدة من `choices` بتاعة تعريف
// `custom.cancel_manual_reason` الحيّ على شوبيفاي — مش أي نص.
// v1.4.0: كانت `'عطلان'` وهي **مش موجودة في القايمة أصلاً**، فكل حذف كان
// بيمشي على الأوردر ويفشل في كتابة الميتافيلد بـ
// `Value does not exist in provided choices` — البند بيتحذف والسبب/الحالة
// مابيتكتبوش. القيمة المعتمدة (أحمد 07-09-2026): `'المنتج غير متوفر'`
// وهي موجودة فعلاً في القايمة.
// ⛔ متغيّرش القيمة دي من غير ما تتأكد إنها في `choices` — والحارس تحت
// (§PREFLIGHT) بيمنع الحذف بالكامل لو اتغيّرت لقيمة مش موجودة.
const CANCEL_MANUAL_REASON_VALUE = 'المنتج غير متوفر';

// ── §BOSTA-UPLOADED (v1.6.0) — علامات «الأوردر مرفوع على بوسطة» (S1 بس) ──
// مصدرها `Bosta-Orders-Upload/index.js` (UPLOAD_TAG_BY_JOB · MF_TRACKING_S1) —
// أي تغيير هناك لازم يتعمل هنا. ⛔ S2 (`Bosta_Uploaded_S2` / `_s2`) موقوف بقرار.
// ⛔ الميتافيلد القديم `custom.bosta_tracking_number` متجاهَل عمدًا.
const BOSTA_BASE        = 'https://app.bosta.co/api/v2';
const BOSTA_TAG_S1      = 'Bosta_Uploaded_S1';
const BOSTA_TRACKING_KEY = 'bosta_tracking_number_s1';

// ══════════════════════════════════════════════════════════════════
// §LOG-REG — الحارس الديناميكي لقيم اللوج (الطبقة ٥ · ecommoda-worker-builder
// Step 7-ج). قطعة الأداة دي بس من log-values.json اللي جنبها — بتتحدّث معاه
// في نفس الـ commit. مفتاحه الزوج (tool, type) — الأداة دي بتكتب تحت اسمين:
// اسمها هي (login/logout/remove_failed/remove_item) والسجل المشترك
// metafields_change (update).
// ══════════════════════════════════════════════════════════════════
const LOG_REGISTRY = {
  order_item_remover: new Set(['login', 'logout', 'remove_failed', 'remove_item']),
  metafields_change:  new Set(['update']),
};

const isRegisteredLogValue = (tool, type) => !!LOG_REGISTRY[tool]?.has(type);

// UPSERT على (source_tool, tool, type) — صف واحد لكل قيمة، hits بيعدّ.
// الحدث الكامل مش بيضيع: الصف الأصلي موجود في logs وعليه _unregistered،
// والجدول ده فهرس مش سجل تاني — عشان كده dedupe مش صف لكل حدث.
const LOG_ALERT_SQL = `
  INSERT INTO log_value_alerts
    (source_tool, tool, type, first_seen, last_seen, hits,
     worker_version, sample_order_name, sample_employee, sample_notes)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(source_tool, tool, type) DO UPDATE SET
    last_seen         = excluded.last_seen,
    hits              = log_value_alerts.hits + excluded.hits,
    worker_version    = excluded.worker_version,
    sample_order_name = excluded.sample_order_name,
    sample_employee   = excluded.sample_employee,
    sample_notes      = excluded.sample_notes,
    status            = CASE WHEN log_value_alerts.status = 'ignored'
                             THEN 'ignored' ELSE 'open' END
`;

// فشل التنبيه ممنوع يأثر على أي حاجة — try/catch صامت. بتجمّع التكرار
// جوّه نفس الدفعة في صف واحد (hits) قبل ما تكتب.
async function noteUnregisteredLogValues(db, entries) {
  const byPair = new Map();
  for (const e of entries) {
    const key = `${e.tool}\u0000${e.type}`;
    const acc = byPair.get(key);
    if (acc) { acc.hits++; continue; }
    byPair.set(key, { entry: e, hits: 1 });
  }
  const now = new Date().toISOString();
  for (const { entry, hits } of byPair.values()) {
    try {
      await db.prepare(LOG_ALERT_SQL).bind(
        TOOL_NAME, entry.tool ?? '(بدون tool)', entry.type ?? '(بدون type)',
        now, now, hits, WORKER_VERSION ?? null,
        entry.orderName ?? null, entry.employee ?? null,
        entry.notes ? String(entry.notes).slice(0, 200) : null,
      ).run();
    } catch (e) { /* متعمّد: التنبيه فهرس، وفشله أهون من تعطيل الأداة */ }
  }
}

// ══════════════════════════════════════════════════════════════════
// §CORS — Option B (write / destructive tool)
// ══════════════════════════════════════════════════════════════════
// الواجهة منشورة على https://ecommoda-dev.github.io/Order-Item-Remover/ والـ
// Origin بيتبعت **domain-level** (بدون مسار)، فالقيمة دي كاملة. أي دومين
// جديد يتضاف هنا صراحةً — مفيش wildcard في أداة كتابة/هدّامة.
const ALLOWED_ORIGINS = [
  'https://ecommoda-dev.github.io',
];

function getCORS(request) {
  const origin = request.headers.get('Origin') || '';
  const allowed = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin':  allowed,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Vary': 'Origin',
  };
}

// ══════════════════════════════════════════════════════════════════
// §HELPERS
// ══════════════════════════════════════════════════════════════════

// ─── §HELPERS::assertEnv ───
// R14 (v1.2.0) — الأداة كانت الوحيدة من الأربعة من غير `assertEnv`.
// متغيّر ناقص لازم يوقف العملية **برسالة باسمه**: `SHOP_DOMAIN` الناقص
// بيخلّي النداء يروح على `https://undefined/...` ويرجّع رسالة fetch مبهمة
// مالهاش أي علاقة بالسبب.
const ENV_REQUIRED = {
  shopify: ['SHOP_DOMAIN', 'CLIENT_ID', 'CLIENT_SECRET'],
  bosta:   ['BOSTA_API_KEY'],
};

function assertEnv(env, ...groups) {
  const missing = [];
  for (const g of groups) {
    for (const key of (ENV_REQUIRED[g] || [])) {
      if (env[key] === undefined || env[key] === null || String(env[key]).trim() === '') missing.push(key);
    }
  }
  if (!env.DB) missing.push('DB (D1 binding)');
  if (missing.length) {
    throw new Error(
      `متغيرات ناقصة في الـ Worker: ${missing.join('، ')} — ضِفها من ` +
      `Dashboard → Settings → Variables ثم Promote النسخة. (شغّل ?action=diag)`
    );
  }
}

// ─── §HELPERS::secretFingerprint — بصمة قصيرة للسر ───
// الغرض: التأكد إن كل أعضاء مجموعة `warehouse_ops` شايلين **نفس** القيمة.
// الطول لوحده مش كافي — سرّين مختلفين بنفس الطول شكلهم واحد في diag.
// ⚠️ ٨ خانات hex من SHA-256 لسر عشوائي ٣٢ بايت مش قابلة لاسترجاع القيمة.
//    وبتكشف بالظبط الحالتين اللي بتوقّعوا الناس:
//    ① عضو لسه على السر القديم   ② السر اتغيّر والـ Promote ما اتعملش
async function secretFingerprint(secret) {
  if (!secret) return null;
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  return [...new Uint8Array(buf)].slice(0, 4)
    .map(b => b.toString(16).padStart(2, '0')).join('');
}

function json(body, status = 200, request = null) {
  const cors = request ? getCORS(request) : { 'Access-Control-Allow-Origin': ALLOWED_ORIGINS[0] };
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' },
  });
}
function badRequest(message, request) { return json({ ok: false, error: message }, 400, request); }

function normalizeOrderName(input) {
  const raw = String(input || '').trim();
  if (!raw) return '';
  const cleaned = raw.replace(/\s+/g, '');
  return cleaned.startsWith('#') ? cleaned : `#${cleaned}`;
}
function numericIdFromGid(gid) { return String(gid || '').split('/').pop() || null; }
function moneyText(set) {
  const amount = set?.shopMoney?.amount;
  const currency = set?.shopMoney?.currencyCode;
  if (amount == null || !currency) return '';
  return `${Number(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
}

// ══════════════════════════════════════════════════════════════════
// §SHARED — copy verbatim — never modify (ecommoda-worker-builder references/shared-functions.md)
// ══════════════════════════════════════════════════════════════════
async function verifyEmployee(db, username, pin) {
  const row = await db.prepare(
    'SELECT display_name, is_active FROM employees WHERE username = ? AND pin = ?'
  ).bind(username, pin).first();
  if (!row) return null;
  if (!row.is_active) throw new Error('الحساب موقوف — تواصل مع المسؤول');
  db.prepare('UPDATE employees SET last_login = ? WHERE username = ?')
    .bind(new Date().toISOString(), username).run().catch(() => {});
  return row.display_name;
}

async function checkEmployee(db, username) {
  const row = await db.prepare(
    'SELECT is_active, pin FROM employees WHERE username = ?'
  ).bind(username).first();
  if (!row) return { exists: false, hasPin: false, isActive: false };
  return { exists: true, hasPin: !!row.pin, isActive: !!row.is_active };
}

async function registerPin(db, username, pin) {
  const row = await db.prepare(
    'SELECT pin, is_active FROM employees WHERE username = ?'
  ).bind(username).first();
  if (!row) throw new Error('اسم المستخدم غير موجود');
  if (!row.is_active) throw new Error('الحساب موقوف — تواصل مع المسؤول');
  if (row.pin) throw new Error('هذا المستخدم مسجّل بالفعل — تواصل مع المسؤول لإعادة الضبط');
  await db.prepare('UPDATE employees SET pin = ? WHERE username = ?').bind(pin, username).run();
  return true;
}

async function writeLog(db, entry) {
  // §LOG-REG — الحارس الديناميكي (الطبقة ٥). مفيش رفض كتابة أبدًا: قيمة
  // (tool, type) غير مسجّلة بتتكتب عادي + extra._unregistered = true +
  // تنبيه في log_value_alerts **بعد** الكتابة.
  const unregistered = !isRegisteredLogValue(entry.tool, entry.type);
  const extra = unregistered
    ? { ...(entry.extra || {}), _unregistered: true }
    : entry.extra;

  await db.prepare(`
    INSERT INTO logs
      (timestamp, tool, type, employee, order_id, order_name,
       sku, product_title, delta, value_before, value_after, notes, extra)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    entry.timestamp ?? new Date().toISOString(),
    entry.tool, entry.type,
    entry.employee ?? null,
    entry.orderId ?? null,
    entry.orderName ?? null,
    entry.sku ?? null,
    entry.productTitle ?? null,
    entry.delta ?? null,
    entry.valueBefore ?? null,
    entry.valueAfter ?? null,
    entry.notes ?? null,
    extra ? JSON.stringify(extra) : null
  ).run();

  if (unregistered) await noteUnregisteredLogValues(db, [entry]);
}

const LOG_EXPORT_MAX = 2000;   // سقف التصدير — بيرجع للواجهة كـ `cap`

/**
 * بنّاء شرط الفلترة الموحّد للسجل — التلات دوال تحته بتستخدمه، فمفيش SQL
 * مكرر يتعتّق في واحدة منهم ويسيب التانية.
 *
 * ⚠️ dateFrom/dateTo بيتقارنوا بـ substr(timestamp,1,10) — يعني **UTC**،
 * والعرض بتوقيت القاهرة (UTC+3). فرق التلات ساعات ممكن يحط عملية بعد ٩ مساءً
 * بتوقيت القاهرة في يوم UTC اللي بعده. مقبول لفلتر بالأيام — **بس مكتوب**.
 * login/logout مستثنيين في SQL دايمًا — مش client-side.
 */
function buildLogFilterSQL(select, {
  tool      = null,
  employee  = null, employees = null,
  type      = null, types     = null,
  search    = null,
  dateFrom  = null, dateTo    = null,
  results   = null, sku       = null,
} = {}) {
  let sql = `${select} FROM logs WHERE type NOT IN ('login','logout')`;
  const b = [];

  const emps = Array.isArray(employees) && employees.length ? employees : (employee ? [employee] : []);
  const typs = Array.isArray(types)     && types.length     ? types     : (type     ? [type]     : []);

  if (tool) { sql += ' AND tool = ?'; b.push(tool); }
  if (emps.length) {
    sql += ` AND employee IN (${emps.map(() => '?').join(',')})`; b.push(...emps);
  }
  if (typs.length) {
    sql += ` AND type IN (${typs.map(() => '?').join(',')})`; b.push(...typs);
  }
  // search: قيمة أو أكتر بفاصلة = OR (كل توكن على رقم الأوردر أو الملاحظة)
  const terms = String(search || '').split(',').map(s => s.trim()).filter(Boolean);
  if (terms.length) {
    sql += ` AND (${terms.map(() => '(order_name LIKE ? OR notes LIKE ?)').join(' OR ')})`;
    terms.forEach(x => b.push(`%${x}%`, `%${x}%`));
  }
  // sku: قيمة أو أكتر بفاصلة = OR
  const skus = String(sku || '').split(',').map(s => s.trim()).filter(Boolean);
  if (skus.length) { sql += ` AND (${skus.map(() => 'sku LIKE ?').join(' OR ')})`; b.push(...skus.map(s => `%${s}%`)); }
  // النتيجة: success/warning بيتقروا من extra.result على صف remove_item، و error = remove_failed
  // (الحالتين مسجّلتين في log-values.json — صفر type جديد).
  if (Array.isArray(results) && results.length) {
    const parts = [];
    for (const r of results) {
      if (r === 'error')   parts.push(`type = 'remove_failed'`);
      if (r === 'success') parts.push(`(type = 'remove_item' AND COALESCE(json_extract(extra, '$.result'), 'success') = 'success')`);
      if (r === 'warning') parts.push(`(type = 'remove_item' AND json_extract(extra, '$.result') = 'warning')`);
    }
    if (parts.length) sql += ` AND (${parts.join(' OR ')})`;
  }
  if (dateFrom) { sql += ' AND substr(timestamp, 1, 10) >= ?'; b.push(dateFrom); }
  if (dateTo)   { sql += ' AND substr(timestamp, 1, 10) <= ?'; b.push(dateTo); }

  return { sql, b };
}

/**
 * Fetch logs from D1 with server-side filtering + pagination.
 * Max limit per page: 100 (enforced server-side).
 * ⚠️ Do NOT use this for XLSX export — use getLogsExport() instead.
 */
// ⚠️ الترتيب server-side (قايمة بيضا — مفتاح غريب بيتجاهل ويرجع للافتراضي).
//    مفاتيح الواجهة لازم تطابق دي حرفيًا. `time` و`date` الاتنين من timestamp.
const LOG_SORT_COLUMNS = {
  date: 'timestamp', time: 'timestamp', employee: 'employee', orderName: 'order_name',
  sku: 'sku', result: "CASE WHEN type = 'remove_failed' THEN 'error' ELSE COALESCE(json_extract(extra, '$.result'), 'success') END",
};
// 🔴 v1.10.0: hasOwnProperty (مش الفهرسة المباشرة — `sortBy=constructor` كان بيرجّع دالة من الـ prototype)
//    + كاسر تعادل `id`: الافتراضي `timestamp DESC, id DESC` (نفس ترتيب ما قبلها، بس محدّد بين الصفحات).
function logOrderBy(sortBy, sortDir) {
  const key = String(sortBy || '');
  if (!Object.prototype.hasOwnProperty.call(LOG_SORT_COLUMNS, key)) return 'timestamp DESC, id DESC';
  const col = LOG_SORT_COLUMNS[key];
  const dir = sortDir === 'asc' ? 'ASC' : 'DESC';
  return col === 'timestamp' ? `timestamp ${dir}, id ${dir}` : `${col} ${dir}, timestamp DESC, id DESC`;
}

async function getLogs(db, { limit = 100, offset = 0, sortBy = null, sortDir = null, ...filters } = {}) {
  const { sql, b } = buildLogFilterSQL('SELECT *', filters);
  const q = sql + ` ORDER BY ${logOrderBy(sortBy, sortDir)} LIMIT ? OFFSET ?`;
  return (await db.prepare(q)
    .bind(...b, Math.min(limit, 100), Math.max(offset, 0)).all()).results;
}

/**
 * Count total matching log rows.
 * Call in parallel with getLogs() (pagination UI) — and with getLogsExport().
 */
async function getLogsCount(db, filters = {}) {
  const { sql, b } = buildLogFilterSQL('SELECT COUNT(*) as total', filters);
  const row = await db.prepare(sql).bind(...b).first();
  return row?.total ?? 0;
}

/**
 * Fetch all matching logs for XLSX export — up to LOG_EXPORT_MAX rows.
 * ⚠️ الدالة دي **بتقص في السكوت** بطبيعتها — الـ endpoint لازم يرجّع
 * `cap` و`total` و`truncated` كمان.
 */
async function getLogsExport(db, { sortBy = null, sortDir = null, ...filters } = {}) {
  const { sql, b } = buildLogFilterSQL('SELECT *', filters);
  const q = sql + ` ORDER BY ${logOrderBy(sortBy, sortDir)} LIMIT ?`;
  return (await db.prepare(q).bind(...b, LOG_EXPORT_MAX).all()).results;
}

/**
 * بيقرا فلاتر السجل من الـ query string — CSV للقوايم
 * (employees=ahmed,sara · types=remove_item,remove_failed).
 * الاسم المفرد لسه مقبول للتوافق الرجعي.
 */
function logParamsFrom(url, tool) {
  const csv = (k) => (url.searchParams.get(k) || '')
    .split(',').map(s => s.trim()).filter(Boolean);
  const employees = csv('employees'), types = csv('types'), results = csv('results');
  return {
    tool,
    employees: employees.length ? employees : null,
    employee:  url.searchParams.get('employee') || null,
    types:     types.length ? types : null,
    type:      url.searchParams.get('type')     || null,
    search:    url.searchParams.get('search')   || null,
    dateFrom:  url.searchParams.get('dateFrom') || null,
    dateTo:    url.searchParams.get('dateTo')   || null,
    results:   results.length ? results : null,
    sku:       url.searchParams.get('sku')      || null,
    sortBy:    url.searchParams.get('sortBy')   || null,
    sortDir:   url.searchParams.get('sortDir')  || null,
  };
}

// ══════════════════════════════════════════════════════════════════
// END §SHARED
// ══════════════════════════════════════════════════════════════════

// ══════════════════════════════════════════════════════════════════
// §SHOPIFY
// ══════════════════════════════════════════════════════════════════
// ─── §SHOPIFY::getAccessToken — كاش في ذاكرة الـ isolate (v1.3.0 · منقولة من Order-Printer v2.2.0 · R15) ───
// قبل كده كل نداء على الأداة كان بياخد توكن جديد من شوبيفاي. الأثر النهارده
// محدود (الأداة قليلة الاستخدام)، **بس الهب بيغيّر الحساب**: «عطلان» هيبقى بضغطة
// من جدول التغليف، وكل الـ Workers بتتشارك bucket واحد للـ rate limit عند شوبيفاي.
//
// الكاش هنا **في ذاكرة الـ isolate بس** — مش KV ومش Cache API:
//   - مفيش binding جديد ومفيش تغيير في wrangler.toml
//   - التوكن عمره ما بيتكتب على أي تخزين دائم ولا بيخرج بره الـ isolate
//   - كلاودفلير ممكن تشغّل أكتر من isolate تحت الحمل، فالنتيجة «نداء أو تلاتة»
//     بدل واحد لكل طلب — مش نداء واحد مضمون رياضيًا، وده كافي تمامًا للغرض
//
// ⚠️ `_tokenInFlight` مش زيادة: من غيرها النداءات اللي بيوصلوا **مع بعض** لنفس
// الـ isolate هيلاقوا الكاش فاضي كلهم في نفس اللحظة ويطلبوا توكن كل واحد لوحده —
// يعني نفس المشكلة جوّه isolate واحد. الوعد المشترك بيخلّيهم يستنّوا أول نداء
// بدل ما يكرّروه.
let _tokenCache    = null;   // { token, expiresAt }
let _tokenInFlight = null;   // Promise<string> — نداء شغّال دلوقتي

const TOKEN_SAFETY_MS       = 5 * 60 * 1000;    // بنسيب هامش قبل الانتهاء الحقيقي
const TOKEN_FALLBACK_TTL_MS = 60 * 60 * 1000;   // لو شوبيفاي ما بعتتش expires_in

// بيتنادى من shopifyGQL على 401 — توكن ملغي مايفضلش في الكاش لحد ما TTL يخلص
function invalidateAccessToken() {
  _tokenCache    = null;
  _tokenInFlight = null;
}

// v1.10.0 — retry/backoff (worker-builder ⑯ ②): التوكن مشترك بين الـ Workers، فالفشل العابر
// (429/5xx/شبكة) بيتعاد بدل ما يبقى فشل كامل. جوّه fetchAccessToken بس — الكاش و_tokenInFlight
// في getAccessToken زي ما هم (النداءات المتزامنة لسه بتستنى نفس المحاولة).
const OAUTH_MAX_ATTEMPTS = 3;

async function fetchAccessToken(env) {
  let lastErr = null;
  for (let attempt = 1; attempt <= OAUTH_MAX_ATTEMPTS; attempt++) {
    try {
      return await fetchAccessTokenOnce(env);
    } catch (e) {
      lastErr = e;
      const retriable = e.oauthStatus === undefined || e.oauthStatus === 429 || e.oauthStatus >= 500;
      if (retriable && attempt < OAUTH_MAX_ATTEMPTS) { await new Promise(r => setTimeout(r, (e.oauthStatus ? 700 : 400) * attempt)); continue; }
      throw lastErr;
    }
  }
  throw lastErr || new Error('OAuth: unknown failure');
}

async function fetchAccessTokenOnce(env) {
  const resp = await fetch(`https://${env.SHOP_DOMAIN}/admin/oauth/access_token`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({
      client_id:     env.CLIENT_ID,
      client_secret: env.CLIENT_SECRET,
      grant_type:    'client_credentials',
    }),
  });
  if (!resp.ok) { const err = new Error(`OAuth failed: ${resp.status}`); err.oauthStatus = resp.status; throw err; }
  const data = await resp.json();
  if (!data.access_token) throw new Error('No access_token in OAuth response');

  const ttlMs = Number.isFinite(data.expires_in) && data.expires_in > 0
    ? data.expires_in * 1000
    : TOKEN_FALLBACK_TTL_MS;

  return {
    token:     data.access_token,
    // Math.max عشان توكن قصير العمر (أقل من الهامش) مايبقاش منتهي وهو لسه جديد
    expiresAt: Date.now() + Math.max(ttlMs - TOKEN_SAFETY_MS, 30 * 1000),
  };
}

async function getAccessToken(env) {
  if (_tokenCache && _tokenCache.expiresAt > Date.now()) return _tokenCache.token;
  if (_tokenInFlight) return _tokenInFlight;

  _tokenInFlight = (async () => {
    const fresh = await fetchAccessToken(env);
    _tokenCache = fresh;
    return fresh.token;
  })();

  try {
    return await _tokenInFlight;
  } finally {
    // بيتصفّر في الحالتين — نجح (الكاش اتملى) أو فشل (المحاولة الجاية تعيد)
    _tokenInFlight = null;
  }
}

// ⚠️ الإصدار الكامل من shopify-graphql-helper Step 1 — بترمي على HTTP status
// و data.errors و data الفاضية + إعادة محاولة على THROTTLED. أي "return resp.json()"
// المباشرة عطل، مش اختصار — راجع Step 5A① في ecommoda-worker-builder.
// ⚠️ تكلفة الاستعلام (worker-builder ⑮) — للقياس بس، بتظهر في `diag`.
let _lastThrottle = null, _lastQueryCost = null;

async function shopifyGQL(env, token, query, variables = {}, opName = 'shopify', costLog = null) {
  const MAX_ATTEMPTS = 3;
  let lastErr = null;
  let tokenRefreshed = false;   // v1.3.0 — مرة واحدة بس، مش لوب

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let resp, text;
    try {
      resp = await fetch(`https://${env.SHOP_DOMAIN}/admin/api/${API_VERSION}/graphql.json`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': token },
        body: JSON.stringify({ query, variables }),
      });
      text = await resp.text();
    } catch (e) {
      lastErr = new Error(`${opName}: network failure — ${e.message}`);
      if (attempt < MAX_ATTEMPTS) { await new Promise(r => setTimeout(r, 400 * attempt)); continue; }
      throw lastErr;
    }
    // ⚠️ 401 ليه فرع خاص من v1.3.0 لأن التوكن بقى متكاش — من غير ده توكن ملغي
    // بيفضل في الكاش لحد ما الـ TTL يخلص، وكل نداء في الفترة دي بيفشل والأداة
    // تبان واقعة. بنلغي الكاش، نجيب توكن جديد، ونعيد **مرة واحدة** — لو رد 401
    // تاني يبقى المشكلة في CLIENT_ID/CLIENT_SECRET أو الصلاحيات، مش في توكن بايت.
    if (resp.status === 401 && !tokenRefreshed && attempt < MAX_ATTEMPTS) {
      tokenRefreshed = true;
      invalidateAccessToken();
      lastErr = new Error(`${opName}: Shopify HTTP 401 — ${text.slice(0, 180)}`);
      try {
        token = await getAccessToken(env);
        continue;
      } catch (e) {
        throw new Error(`${opName}: Shopify 401 وتجديد التوكن فشل — ${e.message}`);
      }
    }

    if (!resp.ok) {
      const retriable = resp.status === 429 || resp.status >= 500;
      lastErr = new Error(`${opName}: Shopify HTTP ${resp.status} — ${text.slice(0, 180)}`);
      if (retriable && attempt < MAX_ATTEMPTS) { await new Promise(r => setTimeout(r, 700 * attempt)); continue; }
      throw lastErr;
    }
    let data;
    try { data = JSON.parse(text); }
    catch { throw new Error(`${opName}: non-JSON response — ${text.slice(0, 180)}`); }
    if (Array.isArray(data.errors) && data.errors.length) {
      const codes = data.errors.map(e => e?.extensions?.code).filter(Boolean);
      lastErr = new Error(`${opName}: ${data.errors.map(e => e.message).join(' | ')}` + (codes.length ? ` [${codes.join(',')}]` : ''));
      if (codes.includes('THROTTLED') && attempt < MAX_ATTEMPTS) { await new Promise(r => setTimeout(r, 1200 * attempt)); continue; }
      throw lastErr;
    }
    if (!data.data) throw new Error(`${opName}: response has no data — ${text.slice(0, 180)}`);
    if (data.extensions?.cost) {
      const c = data.extensions.cost;
      if (c.throttleStatus) _lastThrottle = c.throttleStatus;
      _lastQueryCost = { op: opName, requested: c.requestedQueryCost ?? null, actual: c.actualQueryCost ?? null };
      if (costLog) costLog.push({ op: opName, requested: c.requestedQueryCost ?? null, actual: c.actualQueryCost ?? null });
    }
    return data;
  }
  throw lastErr || new Error(`${opName}: unknown failure`);
}

// ─── §DIAG::shopifyApp — سطرين إلزاميين في `?action=diag` (worker-builder Step 5A ⑨) ───
// ① أنهي Custom App الـ Worker واخد منه صلاحياته ② الإصدار المطلوب ↔ اللي شوبيفاي نفّذت بيه فعلًا.
// منسوخة من templates/worker-skeleton.js كما هي. مستقلة بنداءها، ومابترميش — الفشل سطر أحمر لوحده.
async function diagShopifyApp(env, token, apiVersion) {
  const A = 'تطبيق شوبيفاي (Custom App)', V = 'شوبيفاي API version';
  try {
    const resp = await fetch(`https://${env.SHOP_DOMAIN}/admin/api/${apiVersion}/graphql.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': token },
      body: JSON.stringify({ query: '{ currentAppInstallation { app { title apiKey } } }' }),
    });
    const served = resp.headers.get('X-Shopify-API-Version');
    const version = {
      ok: served === apiVersion, label: V,
      detail: served
        ? `المطلوب ${apiVersion} · الفعلي ${served}` + (served === apiVersion ? '' : ' — الأداة شغّالة على إصدار غير المكتوب في الكود')
        : `المطلوب ${apiVersion} · شوبيفاي ما رجّعتش الهيدر X-Shopify-API-Version`,
    };
    const data = await resp.json().catch(() => null);
    const app = data?.data?.currentAppInstallation?.app;
    const why = data?.errors?.map?.(e => e.message).join(' | ') || `HTTP ${resp.status}`;
    return [
      { ok: !!app?.title, label: A, detail: app?.title ? `${app.title} · Client ID ${app.apiKey}` : `تعذّر — ${why}` },
      version,
    ];
  } catch (e) {
    return [{ ok: false, label: A, detail: e.message }, { ok: false, label: V, detail: `المطلوب ${apiVersion} · ${e.message}` }];
  }
}


// ─── §SHOPIFY::orderQuery ───
const ORDER_FIELDS = `
  id
  name
  cancelledAt
  closed
  displayFinancialStatus
  displayFulfillmentStatus
  tags
  manualStatusMetafield: metafield(namespace: "custom", key: "manual_status") { value }
  bostaTrackingS1: metafield(namespace: "custom", key: "bosta_tracking_number_s1") { value }
  customer { displayName phone }
  totalPriceSet { shopMoney { amount currencyCode } }
  lineItems(first: 50) {
    nodes {
      id
      title
      sku
      quantity
      currentQuantity
      unfulfilledQuantity
      merchantEditable
      requiresShipping
      originalUnitPriceSet { shopMoney { amount currencyCode } }
      image { url }
      variant { id title product { id } }
    }
  }
`;

function mapLineItem(li) {
  const fullyUnfulfilled = li.currentQuantity > 0 && li.currentQuantity === li.unfulfilledQuantity;
  let removable = true, reason = null;
  if (!(li.unfulfilledQuantity > 0)) { removable = false; reason = 'لا يوجد كمية Unfulfilled في هذا البند'; }
  else if (!li.merchantEditable)      { removable = false; reason = 'البند غير قابل للتعديل من شوبيفاي حاليًا'; }
  else if (!fullyUnfulfilled)         { removable = false; reason = 'جزء من الكمية اتشحن بالفعل — الحذف الكامل غير متاح'; }

  return {
    lineItemId: li.id,
    numericLineItemId: numericIdFromGid(li.id),
    title: li.title,
    sku: li.sku || '',
    quantity: li.quantity,
    currentQuantity: li.currentQuantity,
    unfulfilledQuantity: li.unfulfilledQuantity,
    unitPrice: moneyText(li.originalUnitPriceSet),
    variantTitle: li.variant?.title || '',
    variantId: numericIdFromGid(li.variant?.id),
    productId: numericIdFromGid(li.variant?.product?.id),
    imageUrl: li.image?.url || null,
    removable,
    reason,
  };
}

function mapOrder(order) {
  const financialOk = ALLOWED_FINANCIAL_STATUS.has(order.displayFinancialStatus);
  const orderEligible = !order.cancelledAt && !order.closed && financialOk;

  const allLineItems = (order.lineItems?.nodes || []).map(mapLineItem);
  const unfulfilledItems = allLineItems.filter(li => li.unfulfilledQuantity > 0);

  let orderBlockReason = null;
  if (order.cancelledAt)      orderBlockReason = 'الأوردر ملغي';
  else if (order.closed)      orderBlockReason = 'الأوردر مقفول (closed)';
  else if (!financialOk)      orderBlockReason = `الأداة تعمل فقط على أوردرات غير مدفوعة أونلاين (financial status الحالي: ${order.displayFinancialStatus || 'فارغ'})`;

  // 🔴 مرفوع على بوسطة (S1) = تاج أو رقم تتبع. نفس حارس الرفع المكرر في أداة الرفع.
  const tracking = String(order.bostaTrackingS1?.value ?? '').trim() || null;
  const hasTag = Array.isArray(order.tags) && order.tags.includes(BOSTA_TAG_S1);
  const bostaUpload = {
    uploaded: !!(tracking || hasTag),
    tracking,
    hasTag,
    // تاج من غير رقم (أو رقم مش أرقام) = مش هنعرف نلغي الشحنة → الحذف بيتمنع
    cannotCancel: !!(tracking || hasTag) && !(tracking && /^\d+$/.test(tracking)),
  };

  return {
    id: order.id,
    numericId: numericIdFromGid(order.id),
    bostaUpload,
    name: order.name,
    displayFinancialStatus: order.displayFinancialStatus || '',
    displayFulfillmentStatus: order.displayFulfillmentStatus || '',
    manualStatus: order.manualStatusMetafield?.value || null,
    totalPrice: moneyText(order.totalPriceSet),
    customerName: order.customer?.displayName || '',
    customerPhone: order.customer?.phone || '',
    cancelledAt: order.cancelledAt,
    closed: !!order.closed,
    orderEligible,
    orderBlockReason,
    unfulfilledItems,
  };
}

async function findOrderByName(env, token, orderName) {
  const query = `query FindOrder($q: String!) { orders(first: 1, query: $q) { edges { node { ${ORDER_FIELDS} } } } }`;
  const data = await shopifyGQL(env, token, query, { q: `name:${orderName}` }, 'FindOrder');
  const node = data?.data?.orders?.edges?.[0]?.node;
  return node ? mapOrder(node) : null;
}

async function getOrderById(env, token, orderId) {
  const query = `query GetOrder($id: ID!) { order: node(id: $id) { ... on Order { ${ORDER_FIELDS} } } }`;
  const data = await shopifyGQL(env, token, query, { id: orderId }, 'GetOrder');
  const node = data?.data?.order;
  return node ? mapOrder(node) : null;
}

// ─── §SHOPIFY::removeLineItem ───
// Order Editing API flow — orderEditBegin → orderEditSetQuantity(0) → orderEditCommit.
// There is NO direct "remove line item" mutation (confirmed against the live
// 2026-01 schema + shopify.dev docs, 26-08-2026; re-validated on 2026-10, 27-12-2026) — quantity:0 is the documented way.
// Requires scopes write_order_edits + read_order_edits (NOT write_orders).
async function removeLineItem(env, token, { orderGid, lineItemGid, restock, notifyCustomer, staffNote }) {
  const actions = [];

  // ① Begin edit session
  const beginData = await shopifyGQL(env, token,
    `mutation BeginEdit($id: ID!) {
       orderEditBegin(id: $id) { calculatedOrder { id } userErrors { field message } }
     }`,
    { id: orderGid }, 'orderEditBegin'
  );
  const beginErrs = beginData?.data?.orderEditBegin?.userErrors || [];
  if (beginErrs.length) throw new Error('orderEditBegin: ' + beginErrs.map(e => e.message).join(' | '));
  const calculatedOrderId = beginData?.data?.orderEditBegin?.calculatedOrder?.id;
  if (!calculatedOrderId) throw new Error('orderEditBegin: شوبيفاي ما رجعتش calculatedOrder — العملية لم تبدأ');
  actions.push('بدء جلسة تعديل الأوردر');

  // ② Find the matching CalculatedLineItem — matched by NUMERIC id (Shopify mints a
  // CalculatedLineItem with the same numeric id as the original LineItem for items
  // that already existed before the edit session — verified live on #47101, 26-08-2026),
  // then sanity-checked by SKU. Never assume the match — always confirm the payload.
  const calcData = await shopifyGQL(env, token,
    `query GetCalcLineItems($id: ID!) {
       node(id: $id) { ... on CalculatedOrder { id lineItems(first: 50) { nodes { id sku title quantity editableQuantity } } } }
     }`,
    { id: calculatedOrderId }, 'GetCalculatedLineItems'
  );
  const calcItems = calcData?.data?.node?.lineItems?.nodes || [];
  const targetNumericId = numericIdFromGid(lineItemGid);
  const match = calcItems.find(ci => numericIdFromGid(ci.id) === targetNumericId);
  if (!match) throw new Error('تعذّر تحديد بند الأوردر داخل جلسة التعديل — العملية أُلغيت قبل أي تغيير');
  actions.push(`تحديد البند: ${match.title}`);

  // ③ Set quantity to 0 — this IS the "remove line item" operation
  const setQtyData = await shopifyGQL(env, token,
    `mutation RemoveLineItem($id: ID!, $lineItemId: ID!, $quantity: Int!, $restock: Boolean) {
       orderEditSetQuantity(id: $id, lineItemId: $lineItemId, quantity: $quantity, restock: $restock) {
         calculatedLineItem { id quantity restocking }
         userErrors { field message }
       }
     }`,
    { id: calculatedOrderId, lineItemId: match.id, quantity: 0, restock: !!restock },
    'orderEditSetQuantity'
  );
  const setQtyErrs = setQtyData?.data?.orderEditSetQuantity?.userErrors || [];
  if (setQtyErrs.length) throw new Error('orderEditSetQuantity: ' + setQtyErrs.map(e => e.message).join(' | '));
  const calcLineItem = setQtyData?.data?.orderEditSetQuantity?.calculatedLineItem;
  if (!calcLineItem || calcLineItem.quantity !== 0) {
    throw new Error('orderEditSetQuantity: شوبيفاي ما أكدتش تصفير الكمية — العملية لم تُحفظ بعد (لسه محتاجة Commit)');
  }
  actions.push(`تصفير الكمية${restock ? ' + استرجاع للمخزون' : ' (بدون استرجاع مخزون)'}`);

  // ④ Commit — nothing changes on the live order before this call
  const commitData = await shopifyGQL(env, token,
    `mutation CommitEdit($id: ID!, $notifyCustomer: Boolean, $staffNote: String) {
       orderEditCommit(id: $id, notifyCustomer: $notifyCustomer, staffNote: $staffNote) {
         order { id name displayFulfillmentStatus displayFinancialStatus }
         userErrors { field message }
       }
     }`,
    { id: calculatedOrderId, notifyCustomer: !!notifyCustomer, staffNote: (staffNote || '').slice(0, 255) },
    'orderEditCommit'
  );
  const commitErrs = commitData?.data?.orderEditCommit?.userErrors || [];
  if (commitErrs.length) throw new Error('orderEditCommit: ' + commitErrs.map(e => e.message).join(' | '));
  const committedOrder = commitData?.data?.orderEditCommit?.order;
  if (!committedOrder?.id) throw new Error('orderEditCommit: شوبيفاي ما أكدتش حفظ التعديل على الأوردر');
  actions.push('تأكيد الحذف على الأوردر (Commit)');

  return { calculatedOrderId, removedTitle: match.title, removedSku: match.sku, committedOrder, actions };
}

// ─── §BOSTA::terminateDelivery (v1.6.0) ───
// نسخة من `Bosta-Orders-Upload/index.js §BOSTA::terminateDelivery`.
// 🔴 بالـ trackingNumber (مسار الـ _id بيرجّع 404). `Authorization` = مفتاح خام بلا Bearer.
// 🔴 الإلغاء المكرر نجاح: 404 + errorCode 1066 = «اتلغت خلاص».
async function terminateDelivery(env, trackingNumber) {
  const tn = String(trackingNumber ?? '').trim();
  if (!/^\d+$/.test(tn)) return { ok: false, status: 0, message: 'رقم التتبع فاضي أو غير صالح' };
  let resp, text;
  try {
    resp = await fetch(`${BOSTA_BASE}/deliveries/business/${encodeURIComponent(tn)}/terminate`, {
      method: 'DELETE',
      headers: { 'Authorization': env.BOSTA_API_KEY, 'Content-Type': 'application/json' },
    });
    text = await resp.text();
  } catch (e) {
    return { ok: false, status: 0, message: `فشل الاتصال ببوسطة — ${e.message}` };
  }
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { /* نص خام */ }
  if (resp.ok) return { ok: true, status: resp.status, alreadyGone: false };
  const errorCode = body?.errorCode != null ? String(body.errorCode) : null;
  if (resp.status === 404 && errorCode === '1066') return { ok: true, status: resp.status, alreadyGone: true };
  return {
    ok: false, status: resp.status, errorCode,
    message: body?.message || body?.error || text.slice(0, 200) || `HTTP ${resp.status}`,
  };
}

// ─── §SHOPIFY::clearBostaUploadMarks (v1.6.0) ───
// نفس عقد `clear_upload_marks` في أداة الرفع: mutation منفصلة لكل واحد، والتأكيد
// من الـ payload الراجع مش من `userErrors:[]` لوحدها. **مابترميش** — الحذف اتنفّذ
// خلاص ومالوش رجعة، فالفشل بيتبلّغ كـ warning.
async function clearBostaUploadMarks(env, token, orderGid) {
  let tagCleared = false, tagError = null, mfCleared = false, mfError = null;
  try {
    const d = await shopifyGQL(env, token,
      `mutation RemoveTag($id: ID!, $tags: [String!]!) {
         tagsRemove(id: $id, tags: $tags) { node { id } userErrors { field message } }
       }`, { id: orderGid, tags: [BOSTA_TAG_S1] }, 'tagsRemove');
    const r = d?.data?.tagsRemove;
    const errs = r?.userErrors || [];
    if (errs.length) throw new Error(errs.map(e => e.message).join(' | '));
    if (!r?.node?.id) throw new Error('شوبيفاي ما أكدتش مسح التاج');
    tagCleared = true;
  } catch (e) { tagError = e.message; }
  try {
    const d = await shopifyGQL(env, token,
      `mutation DeleteMf($metafields: [MetafieldIdentifierInput!]!) {
         metafieldsDelete(metafields: $metafields) {
           deletedMetafields { key namespace ownerId }
           userErrors { field message }
         }
       }`, { metafields: [{ ownerId: orderGid, namespace: 'custom', key: BOSTA_TRACKING_KEY }] }, 'metafieldsDelete');
    const r = d?.data?.metafieldsDelete;
    const errs = r?.userErrors || [];
    if (errs.length) throw new Error(errs.map(e => e.message).join(' | '));
    const ok = (r?.deletedMetafields || []).some(m => m.key === BOSTA_TRACKING_KEY && m.ownerId === orderGid);
    if (!ok) throw new Error(`شوبيفاي ما أكدتش مسح custom.${BOSTA_TRACKING_KEY}`);
    mfCleared = true;
  } catch (e) { mfError = e.message; }
  return { tagCleared, tagError, mfCleared, mfError };
}

// ─── §SHOPIFY::updateOrderStatusMetafields ───
// Side effect required on every removal (Ahmed, 28-08-2026):
//   custom.manual_status        → 'Pending Edit'  (only if the transition is legal)
//   custom.cancel_manual_reason → 'عطلان'          (always)
// Metafield `type` is read from the LIVE definition each call — never hardcoded
// — per shopify-graphql-helper: an exact-string type mismatch fails the whole
// metafieldsSet call, including fields bundled with it.
async function getMetafieldDefinitions(env, token, keys) {
  const data = await shopifyGQL(env, token,
    `query MFDefs { metafieldDefinitions(first: 50, ownerType: ORDER, namespace: "custom") { nodes { key type { name } validations { name value } } } }`,
    {}, 'metafieldDefinitions'
  );
  const nodes = data?.data?.metafieldDefinitions?.nodes || [];
  const map = {};
  for (const n of nodes) {
    // `choices` بترجع **نص JSON** مش مصفوفة. لو التعريف مالوش قيود، الحقل
    // مش موجود أصلاً — وساعتها `choices = null` معناها «أي قيمة مقبولة»،
    // مش «مفيش قيمة مقبولة».
    let choices = null;
    const raw = (n.validations || []).find(v => v.name === 'choices')?.value;
    if (raw) { try { const parsed = JSON.parse(raw); if (Array.isArray(parsed)) choices = parsed; } catch { /* تعريف غريب — نعتبره بلا قيود */ } }
    map[n.key] = { type: n.type?.name, choices };
  }
  const missing = keys.filter(k => !map[k]);
  if (missing.length) throw new Error(`تعريف الميتافيلد غير موجود في شوبيفاي: ${missing.join(', ')} — أنشئه من Settings → Custom data → Orders أولاً`);
  return map;
}

// ─── §PREFLIGHT::checkStatusMetafieldValues — الحارس اللي بيمنع الحذف قبل ما يحصل ───
// 🔴 v1.4.0 (أحمد 07-09-2026). قبل كده الترتيب كان: احذف البند → اكتب
// الميتافيلدات → لو الكتابة فشلت رجّع `warning`. والحذف **مالوش رجعة**، يعني
// قيمة غلط في `CANCEL_MANUAL_REASON_VALUE` كانت بتنتج بند متحذف من أوردر حي
// وسبب إلغاء **مش متكتب** — وده اللي حصل فعلاً على `#53737`.
//
// الحارس ده بيقرا التعريفات الحيّة **قبل أي كتابة** وبيتأكد إن كل قيمة
// إحنا ناويين نكتبها موجودة في `choices` بتاعتها. أي مشكلة = العملية بتتلغي
// بالكامل والأوردر ما بيتلمسش.
//
// ⚠️ الحالة المستثناة الوحيدة: `manual_status` لما الانتقال أصلاً **مش
// مسموح** — القيمة مش هتتكتب، فقيدها مش مهم. (اللي بيتشك عليه هو اللي
// بيتكتب بس.)
function checkStatusMetafieldValues(defs, { statusTransitionAllowed }) {
  const problems = [];
  const planned = [
    { key: 'cancel_manual_reason', label: 'سبب الإلغاء اليدوي', value: CANCEL_MANUAL_REASON_VALUE },
  ];
  if (statusTransitionAllowed) planned.push({ key: 'manual_status', label: 'حالة الأوردر (S1)', value: S1_PENDING_EDIT });

  for (const f of planned) {
    const def = defs[f.key];
    if (!def) { problems.push({ key: f.key, label: f.label, value: f.value, choices: null, reason: 'تعريف الميتافيلد غير موجود على شوبيفاي' }); continue; }
    if (def.choices && !def.choices.includes(f.value)) {
      problems.push({ key: f.key, label: f.label, value: f.value, choices: def.choices, reason: 'القيمة غير موجودة ضمن الخيارات المسموحة في تعريف الميتافيلد' });
    }
  }
  return problems;
}

// ⚠️ التعريفات بتتمرّر من الـ preflight — **مش** بتتجاب تاني هنا. نداء تاني
// معناه إن اللي اتفحص مش بالضرورة اللي هيتكتب (التعريف ممكن يتغيّر بين
// النداءين)، وده بالظبط الفجوة اللي الحارس اتكتب عشانها.
async function updateOrderStatusMetafields(env, token, { orderGid, previousS1, defs, statusTransitionAllowed }) {
  const metafields = [
    { ownerId: orderGid, namespace: 'custom', key: 'cancel_manual_reason', type: defs.cancel_manual_reason.type, value: CANCEL_MANUAL_REASON_VALUE },
  ];
  if (statusTransitionAllowed) {
    metafields.push({ ownerId: orderGid, namespace: 'custom', key: 'manual_status', type: defs.manual_status.type, value: S1_PENDING_EDIT });
  }

  const data = await shopifyGQL(env, token,
    `mutation SetOrderStatusMetafields($metafields: [MetafieldsSetInput!]!) {
       metafieldsSet(metafields: $metafields) { metafields { key value } userErrors { field message } }
     }`,
    { metafields }, 'metafieldsSet(itemRemoved)'
  );
  const result = data?.data?.metafieldsSet;
  const errs = result?.userErrors || [];
  if (errs.length) throw new Error('metafieldsSet: ' + errs.map(e => e.message).join(' | '));

  const written = result?.metafields || [];
  const reasonOk = written.some(m => m.key === 'cancel_manual_reason' && m.value === CANCEL_MANUAL_REASON_VALUE);
  const statusOk = !statusTransitionAllowed || written.some(m => m.key === 'manual_status' && m.value === S1_PENDING_EDIT);
  if (!reasonOk || !statusOk) throw new Error('metafieldsSet: شوبيفاي ما أكدتش كتابة قيم الحالة/السبب');

  return { statusUpdated: statusTransitionAllowed, previousS1 };
}

// ══════════════════════════════════════════════════════════════════
// §HANDLER
// ══════════════════════════════════════════════════════════════════
// ─── §BOSTA::trackingToOrderName (v1.7.0) ───
// قراءة بس: تراكينج بوسطة ← `businessReference` (= اسم الأوردر `#12345`، الهاش بيتكتب مع
// الشحنة دايمًا — Bosta-Orders-Upload). `Authorization` = مفتاح خام بلا Bearer.
// الرد ممكن يبقى `{ data: {...} }` أو الكائن نفسه — بنقرا الاتنين.
async function trackingToOrderName(env, trackingNumber) {
  if (!env.BOSTA_API_KEY || !String(env.BOSTA_API_KEY).trim())
    return { ok: false, status: 500, error: 'الـ Worker مالوش BOSTA_API_KEY — مش هيعرف يحوّل التراكينج لأوردر (شغّل ?action=diag)' };
  let resp, text;
  try {
    resp = await fetch(`${BOSTA_BASE}/deliveries/business/${encodeURIComponent(trackingNumber)}`, {
      method: 'GET',
      headers: { 'Authorization': env.BOSTA_API_KEY, 'Content-Type': 'application/json' },
    });
    text = await resp.text();
  } catch (e) {
    return { ok: false, status: 502, error: `فشل الاتصال ببوسطة — ${e.message}` };
  }
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { /* نص خام */ }
  if (resp.status === 404 || resp.status === 400)
    return { ok: false, status: 404, error: `مفيش شحنة بالتراكينج ${trackingNumber} على بوسطة` };
  if (!resp.ok)
    return { ok: false, status: 502, error: `بوسطة رجّعت خطأ (HTTP ${resp.status}) — ${body?.message || text.slice(0, 120)}` };
  const ref = String(body?.data?.businessReference ?? body?.businessReference ?? '').trim();
  if (!ref)
    return { ok: false, status: 404, error: `شحنة بوسطة ${trackingNumber} مالهاش رقم أوردر (businessReference فاضي)` };
  return { ok: true, orderName: normalizeOrderName(ref) };
}

async function handleLookupOrder(request, env) {
  assertEnv(env, 'shopify');
  const url = new URL(request.url);
  const orderParam    = (url.searchParams.get('order') || '').trim();
  const idParam       = (url.searchParams.get('id') || '').trim();
  const trackingParam = (url.searchParams.get('tracking') || '').trim();

  // باراميتر واحد بس — اتنين معناها إن الواجهة ما عرفتش تحدد النوع
  if ([orderParam, idParam, trackingParam].filter(Boolean).length > 1)
    return badRequest('ابعت باراميتر واحد بس: order أو id أو tracking', request);
  if (!orderParam && !idParam && !trackingParam) return badRequest('اكتب رقم الأوردر أولاً', request);

  // ① Order ID رقمي (باركود فاتورة شوبيفاي) — أرقام بس
  if (idParam) {
    if (!/^\d{6,20}$/.test(idParam)) return badRequest('باركود الفاتورة لازم يكون أرقام بس', request);
    const token = await getAccessToken(env);
    const order = await getOrderById(env, token, `gid://shopify/Order/${idParam}`);
    if (!order) return json({ ok: false, error: `مفيش أوردر بباركود الفاتورة ${idParam} على شوبيفاي` }, 404, request);
    return json({ ok: true, order }, 200, request);
  }

  // ② تراكينج بوسطة ← اسم الأوردر ← نفس مسار الاسم
  let orderName;
  if (trackingParam) {
    if (!/^\d{6,15}$/.test(trackingParam)) return badRequest('التراكينج لازم يكون أرقام بس', request);
    const r = await trackingToOrderName(env, trackingParam);
    if (!r.ok) return json({ ok: false, error: r.error }, r.status, request);
    orderName = r.orderName;
  } else {
    orderName = normalizeOrderName(orderParam);
  }

  const token = await getAccessToken(env);
  const order = await findOrderByName(env, token, orderName);
  if (!order) return json({ ok: false, error: `لم يتم العثور على الأوردر ${orderName}` }, 404, request);

  return json({ ok: true, order }, 200, request);
}

async function handleRemoveItem(request, env) {
  assertEnv(env, 'shopify');
  const body = await request.json().catch(() => null);
  if (!body) return badRequest('Body غير صالح', request);

  const { orderId, lineItemId, employee, notifyCustomer = false, staffNote = '' } = body;
  // restock مفروضة false دايمًا من السيرفر — بغض النظر عن أي قيمة جاية من العميل
  // (دفاع مزدوج مع تعطيل الشيك بوكس في الواجهة). قرار أحمد 28-08-2026.
  const restock = false;
  if (!employee)   return badRequest('بيانات الموظف ناقصة — اعمل Login مرة أخرى', request);
  if (!orderId || !String(orderId).startsWith('gid://shopify/Order/'))       return badRequest('Order ID غير صالح', request);
  if (!lineItemId || !String(lineItemId).startsWith('gid://shopify/LineItem/')) return badRequest('Line Item ID غير صالح', request);

  const token = await getAccessToken(env);

  // Re-read the order immediately before acting — avoid race conditions
  // (order could have shipped, been paid, or been cancelled since lookup).
  const orderBefore = await getOrderById(env, token, orderId);
  if (!orderBefore) return json({ ok: false, error: 'الأوردر غير موجود' }, 404, request);
  if (!orderBefore.orderEligible) return badRequest(orderBefore.orderBlockReason || 'هذا الأوردر غير مؤهل للتعديل', request);

  const target = orderBefore.unfulfilledItems.find(li => li.lineItemId === lineItemId);
  if (!target) return badRequest('هذا البند لم يعد ضمن أوردر Unfulfilled — أعد تحميل الأوردر', request);
  if (!target.removable) return badRequest(target.reason || 'هذا البند غير قابل للحذف', request);

  // ─── §PREFLIGHT — الفحص قبل أي كتابة (v1.4.0 · أحمد 07-09-2026) ───
  // 🔴 الترتيب هنا **هو** الحارس: التعريفات بتتقرا وبتتفحص قبل `removeLineItem`.
  // أي مشكلة = رفض كامل، الأوردر ما بيتلمسش خالص. تحريك الكتلة دي تحت الحذف
  // بيرجّع الباج بالظبط (بند متحذف بلا رجعة + سبب إلغاء مش متكتب).
  const statusTransitionAllowed = orderBefore.manualStatus == null
    || S1_VALID_SOURCES_FOR_PENDING_EDIT.has(orderBefore.manualStatus);

  let defs;
  try {
    defs = await getMetafieldDefinitions(env, token, ['manual_status', 'cancel_manual_reason']);
  } catch (defErr) {
    await writeLog(env.DB, {
      tool: TOOL_NAME, type: 'remove_failed', employee,
      orderId: orderBefore.numericId, orderName: orderBefore.name,
      sku: target.sku, productTitle: target.title,
      notes: `تم إلغاء الحذف قبل تنفيذه — تعذّر قراءة تعريفات الميتافيلد: ${defErr.message}`,
      extra: { orderGid: orderId, lineItemGid: lineItemId, blocked: true, stage: 'preflight', error: defErr.message },
    }).catch(() => {});
    return json({
      ok: false, status: 'error', blocked: true, stage: 'preflight',
      error: `تم إلغاء العملية قبل تنفيذها — تعذّر قراءة تعريفات الميتافيلد من شوبيفاي: ${defErr.message}`,
    }, 409, request);
  }

  const problems = checkStatusMetafieldValues(defs, { statusTransitionAllowed });
  if (problems.length) {
    await writeLog(env.DB, {
      tool: TOOL_NAME, type: 'remove_failed', employee,
      orderId: orderBefore.numericId, orderName: orderBefore.name,
      sku: target.sku, productTitle: target.title,
      notes: `تم إلغاء الحذف قبل تنفيذه — قيم الحالة/السبب مرفوضة من تعريف الميتافيلد: ${problems.map(p => `${p.key}="${p.value}"`).join(' · ')}`,
      extra: { orderGid: orderId, lineItemGid: lineItemId, blocked: true, stage: 'preflight', problems },
    }).catch(() => {});
    return json({
      ok: false, status: 'error', blocked: true, stage: 'preflight',
      error: 'تم إلغاء العملية بالكامل — لم يتم حذف أي بند من الأوردر. قيمة الحالة/السبب اللي الأداة بتكتبها مرفوضة من تعريف الميتافيلد على شوبيفاي.',
      problems,
    }, 409, request);
  }

  // ─── §BOSTA-CANCEL (v1.6.0 · أحمد 30-11-2026) — أوردر مرفوع على بوسطة (S1) ───
  // 🔴 الإلغاء **قبل** الحذف: إلغاء بوسطة بيتكرر بأمان (`alreadyGone`) والحذف مالوش
  // رجعة. أي فشل هنا = `409` وصفر لمسة على الأوردر. ⛔ S1 بس (S2 موقوف بقرار).
  const bu = orderBefore.bostaUpload;
  const bostaInfo = { uploaded: bu.uploaded, tracking: bu.tracking, cancelled: false, alreadyGone: false };
  if (bu.uploaded) {
    // stage دايمًا 'preflight' (المفردات المسجّلة) — التمييز في extra.bostaStage
    const blockLog = async (notes, bostaStage, error = null, t = null) => writeLog(env.DB, {
      tool: TOOL_NAME, type: 'remove_failed', employee,
      orderId: orderBefore.numericId, orderName: orderBefore.name,
      sku: target.sku, productTitle: target.title, notes,
      extra: {
        orderGid: orderId, lineItemGid: lineItemId, blocked: true, stage: 'preflight',
        bostaStage, bosta: bostaInfo, error,
        bostaStatus: t?.status ?? null, bostaErrorCode: t?.errorCode || null,
      },
    }).catch(() => {});
    if (bu.cannotCancel) {
      const msg = bu.tracking
        ? `رقم التتبع على الأوردر مش صالح ("${bu.tracking}")`
        : `الأوردر عليه تاج ${BOSTA_TAG_S1} بس مفيش رقم تتبع في custom.${BOSTA_TRACKING_KEY}`;
      await blockLog(`تم إلغاء الحذف قبل تنفيذه — ${msg}`, 'no_tracking');
      return json({
        ok: false, status: 'error', blocked: true, stage: 'preflight',
        error: `تم إلغاء العملية بالكامل — لم يتم حذف أي بند. الأوردر مرفوع على بوسطة لكن ${msg}، فالأداة مش قادرة تلغي الشحنة. ألغِ الشحنة يدويًا من داشبورد بوسطة وامسح علامات الرفع، أو راجع الأوردر.`,
      }, 409, request);
    }
    if (!env.BOSTA_API_KEY || !String(env.BOSTA_API_KEY).trim()) {
      await blockLog('تم إلغاء الحذف قبل تنفيذه — BOSTA_API_KEY غير مضبوط على الـ Worker', 'no_api_key');
      return json({
        ok: false, status: 'error', blocked: true, stage: 'preflight',
        error: 'تم إلغاء العملية بالكامل — الأوردر مرفوع على بوسطة والـ Worker مالوش BOSTA_API_KEY عشان يلغي الشحنة. (شغّل ?action=diag)',
      }, 409, request);
    }
    const t = await terminateDelivery(env, bu.tracking);
    if (!t.ok) {
      await blockLog(`تم إلغاء الحذف قبل تنفيذه — فشل إلغاء شحنة بوسطة ${bu.tracking}: ${t.message}`,
        'terminate_failed', t.message, t);
      return json({
        ok: false, status: 'error', blocked: true, stage: 'preflight',
        error: `تم إلغاء العملية بالكامل — لم يتم حذف أي بند. فشل إلغاء شحنة بوسطة ${bu.tracking}: ${t.message}`,
      }, 409, request);
    }
    bostaInfo.cancelled = !t.alreadyGone;
    bostaInfo.alreadyGone = !!t.alreadyGone;
  }

  const note = `Removed via EcomModa Order Item Remover by ${employee}` + (staffNote ? ` — ${staffNote}` : '');

  let result;
  try {
    result = await removeLineItem(env, token, {
      orderGid: orderId, lineItemGid: lineItemId,
      restock, notifyCustomer, staffNote: note,
    });

    // ─── ميتافيلدات الحالة/السبب — side effect إلزامي على كل حذف (أحمد 28-08-2026) ───
    // فشل الخطوة دي لا يُسقط نجاح حذف البند نفسه — العملية بالفعل اتنفذت على
    // شوبيفاي ولا رجعة فيها؛ النتيجة تبقى 'warning' مش 'error' (3 حالات مش اتنين).
    let metaOutcome = { statusUpdated: false, error: null };
    try {
      metaOutcome = await updateOrderStatusMetafields(env, token, {
        orderGid: orderId, previousS1: orderBefore.manualStatus, defs, statusTransitionAllowed,
      });
      result.actions.push(metaOutcome.statusUpdated
        ? `تحديث الحالة إلى "${S1_PENDING_EDIT}" + سبب الإلغاء اليدوي إلى "${CANCEL_MANUAL_REASON_VALUE}"`
        : `تحديث سبب الإلغاء اليدوي إلى "${CANCEL_MANUAL_REASON_VALUE}" فقط — تخطي تحديث الحالة (الانتقال من "${orderBefore.manualStatus || '—'}" إلى "${S1_PENDING_EDIT}" غير مسموح)`);
    } catch (metaErr) {
      metaOutcome.error = metaErr.message;
      result.actions.push(`⚠️ تعذّر تحديث ميتافيلدات الحالة/السبب: ${metaErr.message}`);
    }

    // ─── مسح علامات الرفع (تاج + رقم تتبع) — بعد الحذف. الفشل = warning ───
    let marks = null;
    if (bu.uploaded) {
      marks = await clearBostaUploadMarks(env, token, orderId);
      bostaInfo.tagCleared = marks.tagCleared; bostaInfo.mfCleared = marks.mfCleared;
      result.actions.push(`${bostaInfo.alreadyGone ? 'شحنة بوسطة ' + bu.tracking + ' كانت ملغية خلاص' : 'إلغاء شحنة بوسطة ' + bu.tracking}`);
      result.actions.push(marks.tagCleared ? `مسح التاج ${BOSTA_TAG_S1}` : `⚠️ تعذّر مسح التاج ${BOSTA_TAG_S1}: ${marks.tagError}`);
      result.actions.push(marks.mfCleared ? `مسح custom.${BOSTA_TRACKING_KEY}` : `⚠️ تعذّر مسح custom.${BOSTA_TRACKING_KEY}: ${marks.mfError}`);
    }
    const marksFailed = !!marks && !(marks.tagCleared && marks.mfCleared);
    const status = (metaOutcome.error || !metaOutcome.statusUpdated || marksFailed) ? 'warning' : 'success';

    let message = `تم حذف "${target.title}" من الأوردر ${orderBefore.name}`;
    if (status === 'warning') {
      message += metaOutcome.error
        ? ` — ⚠️ تعذّر تحديث الحالة/السبب: ${metaOutcome.error}`
        : ` — ⚠️ لم يتم تحديث الحالة (الانتقال من "${orderBefore.manualStatus || '—'}" غير مسموح) — تم تحديث سبب الإلغاء فقط`;
    } else {
      message += ` — تم تحديث الحالة إلى "${S1_PENDING_EDIT}" وسبب الإلغاء إلى "${CANCEL_MANUAL_REASON_VALUE}"`;
    }
    if (bu.uploaded) {
      message += bostaInfo.alreadyGone
        ? ` — شحنة بوسطة ${bu.tracking} كانت ملغية خلاص`
        : ` — اتلغت شحنة بوسطة ${bu.tracking}`;
      message += marksFailed
        ? ` — ⚠️ تعذّر مسح علامات الرفع (${[!marks.tagCleared && 'التاج: ' + marks.tagError, !marks.mfCleared && 'رقم التتبع: ' + marks.mfError].filter(Boolean).join(' · ')}) — امسحها يدويًا قبل إعادة الرفع`
        : ' ومسح التاج ورقم التتبع';
    }

    let logged = true;
    try {
      await writeLog(env.DB, {
        tool: TOOL_NAME, type: 'remove_item', employee,
        orderId: orderBefore.numericId, orderName: orderBefore.name,
        sku: target.sku, productTitle: target.title,
        delta: -target.unfulfilledQuantity,
        notes: `تم حذف "${target.title}" من الأوردر — بدون استرجاع مخزون (معطّل دائمًا)`,
        extra: {
          orderGid: orderId, lineItemGid: lineItemId,
          productId: target.productId || null, variantId: target.variantId || null,
          restock: false, notifyCustomer: !!notifyCustomer,
          actions: result.actions, calculatedOrderId: result.calculatedOrderId,
          result: status, statusUpdated: metaOutcome.statusUpdated, statusUpdateError: metaOutcome.error,
          bosta: bostaInfo,
          ...(marks ? { tagError: marks.tagError, mfError: marks.mfError } : {}),
        },
      });
    } catch (e) { logged = false; }

    if (metaOutcome.statusUpdated) {
      try {
        await writeLog(env.DB, {
          tool: 'metafields_change', type: 'update', employee,
          orderId: orderBefore.numericId, orderName: orderBefore.name,
          notes: `S1: ${orderBefore.manualStatus || '—'} → ${S1_PENDING_EDIT} (حذف منتج "${target.title}" عبر Order Item Remover)`,
          // ⚠️ v1.8.0: `metafieldKey` (بدون `custom.`) + `workerTimestamp` في أول مستوى جنب `sourceTool`/`newValue`
          // — نفس شكل `order_status`/`order_cancel` (Rule 9 · order-lifecycle v1.18.0). `field` فاضل للتوافق.
          extra: {
            field: 'custom.manual_status', previousValue: orderBefore.manualStatus || null,
            metafieldKey: 'manual_status',
            newValue: S1_PENDING_EDIT, sourceTool: TOOL_NAME,
            workerTimestamp: new Date().toISOString(),
          },
        });
      } catch (e) { /* الحذف نفسه اتسجل فعلاً — فشل السجل الثانوي ده مش حرج */ }
    }

    return json({
      ok: true, status, logged,
      message,
      order: result.committedOrder, removedItem: target, actions: result.actions,
    }, 200, request);

  } catch (err) {
    await writeLog(env.DB, {
      tool: TOOL_NAME, type: 'remove_failed', employee,
      orderId: orderBefore.numericId, orderName: orderBefore.name,
      sku: target.sku, productTitle: target.title,
      notes: `فشل حذف "${target.title}" — ${err.message}`,
      extra: { orderGid: orderId, lineItemGid: lineItemId, restock: !!restock, error: err.message, bosta: bostaInfo },
    }).catch(() => {});

    // ⚠️ لو الشحنة اتلغت قبل الفشل، بيتقال صراحةً — الأوردر لسه فيه البند والعلامات
    // (التاج/الرقم) لسه عليه، وإعادة المحاولة آمنة (الإلغاء المكرر = alreadyGone).
    const bostaNote = (bostaInfo.cancelled || bostaInfo.alreadyGone)
      ? ` — ⚠️ شحنة بوسطة ${bostaInfo.tracking} اتلغت قبل الفشل. البند لسه على الأوردر والعلامات لسه عليه؛ أعد المحاولة (الإلغاء المكرر آمن).`
      : '';
    return json({ ok: false, status: 'error', error: err.message + bostaNote }, 500, request);
  }
}

async function handleDiag(request, env) {
  const checks = {};
  // ⚠️ `diag` **بيبلّغ ومابيرميش** — الغرض منه إنه يشتغل بالظبط لما حاجة
  //    ناقصة، فـ `assertEnv` هنا بتترمي جوّه try وبترجع كنص.
  try { assertEnv(env, 'shopify'); checks.envAssert = 'ok'; }
  catch (e) { checks.envAssert = `FAILED: ${e.message}`; }
  checks.envKeys = Object.fromEntries(
    ['SHOP_DOMAIN', 'CLIENT_ID', 'CLIENT_SECRET', 'WORKER_SECRET', 'BOSTA_API_KEY'].map(k => [k, env[k] ? `set (${String(env[k]).length} chars)` : 'MISSING'])
  );
  // بصمة السر — لازم تطابق باقي أعضاء مجموعة `warehouse_ops`
  // (order-printer-worker · orders-packing-checker-worker). اختلافها = المجموعة مكسورة.
  checks.secretFingerprint = await secretFingerprint(env.WORKER_SECRET);
  checks.secretGroup       = 'warehouse_ops';
  // v1.6.0 — بدونه الحذف بيتمنع (409) على أي أوردر مرفوع على بوسطة.
  checks.bostaApiKey = env.BOSTA_API_KEY ? `ok (set, ${String(env.BOSTA_API_KEY).length} chars)` : 'FAILED: BOSTA_API_KEY غير مضبوط — حذف منتج من أوردر مرفوع على بوسطة هيتمنع';
  try {
    const token = await getAccessToken(env);
    checks.oauth = 'ok';
    try {
      const data = await shopifyGQL(env, token, `{ currentAppInstallation { accessScopes { handle } } }`, {}, 'diag-scopes');
      const scopes = (data?.data?.currentAppInstallation?.accessScopes || []).map(s => s.handle);
      checks.accessScopes = scopes;
      checks.hasWriteOrderEdits = scopes.includes('write_order_edits');
      checks.hasReadOrderEdits  = scopes.includes('read_order_edits');
      if (!checks.hasWriteOrderEdits || !checks.hasReadOrderEdits) {
        checks.scopeWarning = 'ناقص write_order_edits و/أو read_order_edits — الأداة هتفشل في remove_item حتى لو كل حاجة تانية تمام. أضف الصلاحية من Shopify Partner Dashboard وأعد تثبيت التطبيق.';
      }
    } catch (e) { checks.accessScopesError = e.message; }

    try {
      const defs = await getMetafieldDefinitions(env, token, ['manual_status', 'cancel_manual_reason']);
      checks.metafieldDefs = Object.fromEntries(Object.entries(defs).map(([k, d]) => [k, d.type]));
      // 🔴 الفحص ده هو نفسه حارس §PREFLIGHT — بيخلّي «قيمة مرفوضة من التعريف»
      // بند أحمر في 🩺 فحص النظام **قبل** ما موظف يقف على أوردر حي.
      const problems = checkStatusMetafieldValues(defs, { statusTransitionAllowed: true });
      checks.metafieldValues = problems.length
        ? `FAILED: ${problems.map(p => `${p.key}="${p.value}" — ${p.reason}`).join(' | ')}`
        : 'ok';
    } catch (e) { checks.metafieldDefsError = e.message; }

    // v1.10.0 — سطري التطبيق والإصدار (Step 5A ⑨) جوّه نفس كائن `checks` (المفاتيح القديمة زي
    // ما هي) كبند كائن بـ `ok` صريحة — الشكل التالت اللي `diagRows` في الهب بتعرضه ✅/❌.
    const [appRow, verRow] = await diagShopifyApp(env, token, API_VERSION);
    checks.shopifyApp        = { ok: appRow.ok, label: appRow.label, detail: appRow.detail };
    checks.shopifyApiVersion = { ok: verRow.ok, label: verRow.label, detail: verRow.detail };
  } catch (e) { checks.oauth = `FAILED: ${e.message}`; }

  // ⑮ — معلومة (ℹ️) مش فحص: الرصيد المتبقي وتكلفة آخر نداء، كبندين منفصلين
  checks.throttleStatus = _lastThrottle || null;
  checks.queryCost      = _lastQueryCost || null;

  try { await env.DB.prepare('SELECT 1').first(); checks.d1 = 'ok'; }
  catch (e) { checks.d1 = `FAILED: ${e.message}`; }

  checks.origin = request.headers.get('Origin') || '(none)';
  checks.originAllowed = ALLOWED_ORIGINS.includes(checks.origin);

  return json({ ok: true, version: WORKER_VERSION, checks }, 200, request);
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: getCORS(request) });

    // ── R6: حارس WORKER_SECRET الغايب — **قبل** أي مقارنة ─────────
    // من غير السطور دي: لو السيكرت اتنسي أو النسخة اتنشرت بدون Promote،
    // يبقى env.WORKER_SECRET === undefined، والقالب بيتقيّم للنص الحرفي
    // "Bearer undefined" — فأي طلب بالرأس ده **بيعدّي المصادقة**.
    // (مراجعة 03-09-2026 · R6 · نفس حارس logistics-control-center-worker)
    // v1.10.0: `typeof … !== 'string' || !trim()` — سر كله مسافات كان بيعدّي `!env.WORKER_SECRET`.
    if (typeof env.WORKER_SECRET !== 'string' || !env.WORKER_SECRET.trim()) {
      return json({
        error: 'WORKER_SECRET غير مضبوط على الـ Worker — أضفه من Settings → Variables ثم اعمل Promote',
        step:  'env',
      }, 500, request);
    }

    const auth = request.headers.get('Authorization');
    if (!auth || auth !== `Bearer ${env.WORKER_SECRET}`) return json({ ok: false, error: 'Unauthorized' }, 401, request);

    const url = new URL(request.url);
    const action = url.searchParams.get('action') || '';

    try {
      // ─── §AUTH ────────────────────────────────────────────
      if (action === 'check_employee') {
        const username = url.searchParams.get('username');
        if (!username) return badRequest('username مطلوب', request);
        return json({ ok: true, ...(await checkEmployee(env.DB, username)) }, 200, request);
      }
      if (action === 'register_pin') {
        if (request.method !== 'POST') return json({ error: 'POST required' }, 405, request);
        const { username, pin } = await request.json().catch(() => ({}));
        if (!username || !pin) return badRequest('username و pin مطلوبان', request);
        await registerPin(env.DB, username, pin);
        return json({ ok: true }, 200, request);
      }
      if (action === 'verify_employee') {
        if (request.method !== 'POST') return json({ error: 'POST required' }, 405, request);
        const { username, pin } = await request.json().catch(() => ({}));
        if (!username || !pin) return badRequest('username و pin مطلوبان', request);
        const displayName = await verifyEmployee(env.DB, username, pin);
        if (!displayName) return json({ ok: false, error: 'PIN خطأ أو المستخدم غير موجود' }, 401, request);
        let logged = true;
        try { await writeLog(env.DB, { tool: TOOL_NAME, type: 'login', employee: username, notes: `دخول: ${displayName}` }); }
        catch (e) { logged = false; }
        return json({ ok: true, displayName, logged }, 200, request);
      }
      if (action === 'log_logout') {
        const username = url.searchParams.get('username');
        let logged = true;
        if (username) {
          try { await writeLog(env.DB, { tool: TOOL_NAME, type: 'logout', employee: username, notes: `خروج: ${username.replace(/_/g, ' ')}` }); }
          catch (e) { logged = false; }
        }
        return json({ ok: true, logged }, 200, request);
      }
      if (action === 'get_employees') {
        const { results } = await env.DB.prepare(
          'SELECT username, display_name FROM employees WHERE is_active = 1 ORDER BY display_name'
        ).all();
        return json({ ok: true, employees: results }, 200, request);
      }
      // ──────────────────────────────────────────────────────

      // ─── §TOOL ────────────────────────────────────────────
      if (action === 'lookup_order') return await handleLookupOrder(request, env);
      if (action === 'remove_item') {
        if (request.method !== 'POST') return json({ error: 'POST required' }, 405, request);
        return await handleRemoveItem(request, env);
      }
      // ──────────────────────────────────────────────────────

      // ─── §LOG-ENDPOINTS ───────────────────────────────────
      if (action === 'get_logs') {
        const p       = logParamsFrom(url, TOOL_NAME);
        // 🔴 parseInt('abc') → NaN · Math.min(NaN,100) → NaN → بيوصل لـ D1 كـ bind ويرجّع
        //    خطأ غامض. نفس الافتراضي (100 · 0) ونفس السقف (100).
        const limitRaw  = parseInt(url.searchParams.get('limit')  || '100', 10);
        const offsetRaw = parseInt(url.searchParams.get('offset') || '0',   10);
        const limit   = Number.isFinite(limitRaw)  ? Math.min(Math.max(limitRaw, 1), 100) : 100;
        const offset  = Number.isFinite(offsetRaw) ? Math.max(offsetRaw, 0) : 0;
        const entries = await getLogs(env.DB, { ...p, limit, offset });
        return json({ ok: true, entries }, 200, request);
      }

      if (action === 'get_logs_count') {
        const total = await getLogsCount(env.DB, logParamsFrom(url, TOOL_NAME));
        return json({ ok: true, total }, 200, request);
      }

      // ⚠️ getLogsExport بتقص عند LOG_EXPORT_MAX **في السكوت** — الرد لازم
      // يرجّع cap/total/truncated، والواجهة بتعرض تحذير. من غير ده الموظف
      // بيصدّر ملف ناقص وهو فاكره كامل.
      if (action === 'get_logs_export') {
        const p = logParamsFrom(url, TOOL_NAME);
        const [entries, total] = await Promise.all([
          getLogsExport(env.DB, p),
          getLogsCount(env.DB, p),
        ]);
        return json({ ok: true, entries, cap: LOG_EXPORT_MAX, total,
                      truncated: total > LOG_EXPORT_MAX }, 200, request);
      }
      // ──────────────────────────────────────────────────────

      // ─── §DIAG (mandatory) ────────────────────────────────
      if (action === 'diag')       return await handleDiag(request, env);
      if (action === 'get_config') return json({ ok: true, version: WORKER_VERSION }, 200, request);
      // ──────────────────────────────────────────────────────

      return json({ ok: false, error: 'Not found' }, 404, request);
    } catch (err) {
      return json({ ok: false, error: err.message }, 500, request);
    }
  },
};
