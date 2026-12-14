-- Mobile plan data amounts: "75GB" → "75 GB" (same rule the plan form now applies on save)
UPDATE "MobilePlan" SET
  "dataEn" = regexp_replace(regexp_replace(regexp_replace("dataEn",
    '([0-9])\s*gb(?![a-z])', '\1 GB', 'gi'),
    '([0-9])\s*mb(?![a-z])', '\1 MB', 'gi'),
    '([0-9])\s*tb(?![a-z])', '\1 TB', 'gi'),
  "dataZh" = regexp_replace(regexp_replace(regexp_replace("dataZh",
    '([0-9])\s*gb(?![a-z])', '\1 GB', 'gi'),
    '([0-9])\s*mb(?![a-z])', '\1 MB', 'gi'),
    '([0-9])\s*tb(?![a-z])', '\1 TB', 'gi');
