-- تصحيح مرة واحدة (بلاغ ORDER-PRINTER-ZONE-REASSIGN-SOURCETOOL-ISSUE §7، قرار أحمد 14-12-2026) —
-- صفوف metafields_change/update القديمة بتاعة order_item_remover من غير metafieldKey/workerTimestamp (newValue موجود أصلاً).
-- الترتيب: ١) انشر v1.8.0  ٢) npx wrangler d1 time-travel info ecommoda-dev-logs  ٣) (أ)  ٤) (ب)  ٥) (ج) لازم 0.

-- (أ) عدّ المرشّحين
SELECT COUNT(*) AS candidates, SUM(json_extract(extra,'$.newValue') IS NULL) AS no_newvalue, SUM(json_extract(extra,'$.field') IS NULL) AS no_field
FROM logs WHERE tool='metafields_change' AND type='update'
  AND json_extract(extra,'$.sourceTool')='order_item_remover' AND json_extract(extra,'$.metafieldKey') IS NULL;

-- (ب) التصحيح
UPDATE logs
SET extra = json_set(extra,'$.metafieldKey',replace(json_extract(extra,'$.field'),'custom.',''),'$.workerTimestamp',timestamp)
WHERE tool='metafields_change' AND type='update'
  AND json_extract(extra,'$.sourceTool')='order_item_remover'
  AND json_extract(extra,'$.metafieldKey') IS NULL AND json_extract(extra,'$.field') IS NOT NULL;

-- (ج) تحقق — لازم 0
SELECT COUNT(*) AS still_unfixed FROM logs WHERE tool='metafields_change' AND type='update'
  AND json_extract(extra,'$.sourceTool')='order_item_remover' AND (json_extract(extra,'$.metafieldKey') IS NULL OR json_extract(extra,'$.newValue') IS NULL);
