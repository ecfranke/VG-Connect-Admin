-- AlterTable: optional big-text highlight on deal tiles (additive, existing rows unchanged)
ALTER TABLE "Promotion" ADD COLUMN     "highlightEn" TEXT,
ADD COLUMN     "highlightNoteEn" TEXT,
ADD COLUMN     "highlightNoteZh" TEXT,
ADD COLUMN     "highlightZh" TEXT;
