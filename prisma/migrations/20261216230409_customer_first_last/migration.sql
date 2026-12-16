-- AlterTable
ALTER TABLE "Inquiry" ADD COLUMN     "firstName" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "lastName" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "InquiryLink" ADD COLUMN     "firstName" TEXT,
ADD COLUMN     "lastName" TEXT;

-- Split existing names (same rule as splitName in src/lib/person-name.ts):
-- English at the last space; Chinese or a single word → all in firstName
UPDATE "Inquiry" SET
  "firstName" = CASE
    WHEN "name" ~ '[一-鿿]' OR btrim("name") !~ '\s' THEN btrim("name")
    ELSE regexp_replace(regexp_replace(btrim("name"), '\s+', ' ', 'g'), ' [^ ]+$', '')
  END,
  "lastName" = CASE
    WHEN "name" ~ '[一-鿿]' OR btrim("name") !~ '\s' THEN ''
    ELSE substring(regexp_replace(btrim("name"), '\s+', ' ', 'g') from ' ([^ ]+)$')
  END;

UPDATE "InquiryLink" SET
  "firstName" = CASE
    WHEN "name" ~ '[一-鿿]' OR btrim("name") !~ '\s' THEN btrim("name")
    ELSE regexp_replace(regexp_replace(btrim("name"), '\s+', ' ', 'g'), ' [^ ]+$', '')
  END,
  "lastName" = CASE
    WHEN "name" ~ '[一-鿿]' OR btrim("name") !~ '\s' THEN NULL
    ELSE substring(regexp_replace(btrim("name"), '\s+', ' ', 'g') from ' ([^ ]+)$')
  END
WHERE "name" IS NOT NULL;
