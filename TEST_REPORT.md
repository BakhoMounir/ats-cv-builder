# Test & Quality Assurance Report

**Date:** 2026-12-28  
**Environment:** Linux, Node.js v22.23.5, Vitest v3.2.7, Poppler (`pdfinfo` / `pdftotext`), LibreOffice (headless).

---

## 1. Automated Verification Summary

| Check | Command | Result |
| --- | --- | --- |
| TypeScript Strict Typecheck | `npm run typecheck` (`tsc -b --noEmit`) | **PASS** (0 errors) |
| ESLint | `npm run lint` (`eslint .`) | **PASS** (0 errors, 0 warnings) |
| Full Automated Test Suite | `npm test` (`vitest run`) | **PASS — 6/6 files, 44/44 tests passed** |
| Subpath Production Build | `VITE_BASE_PATH="/ats-cv-builder/" npm run build` | **PASS** (`dist/` built cleanly in 6.12s) |

### Test Suites Executed
1. `src/test/validation.test.ts` — **10/10 passed** (empty-state confirmations, required field blocking, GPA validation, Custom-mode Key/Supporting bullet counts, HTTPS link validation, deterministic objectives, skill deduplication, filename sanitization, localStorage save/load/clear/malformed handling).
2. `src/test/cadsCompliance.test.ts` — **9/9 passed** (covering all 18 CADS scenarios: AI/DS, SWE, Electrical, Mechanical, Design examples; Behance link; no experience/no certificates omission; CGPA < 3.00 display & unavailable CGPA omission; reverse chronological sorting; Publications in Custom mode; multi-part name CADS filename; 1-page, 2-page, 3+-page checks; `cv-revised.md` Markdown import with Profile, Behance, categorized skills, languages, and personal skills; non-destructive CADS ↔ Custom mode switching; legacy draft migration; Profile generator; Bullet Reviewer; Job Description Tailoring; real `pdftotext` & `pdfinfo` checks).
3. `src/test/exports.test.ts` — **5/5 passed** (3-way PDF/DOCX/TXT reading-order parity, empty-section omission, multi-page accented-character parity, `PdfGlyphError` detection, and headless **LibreOffice** `.docx` open/conversion check).
4. `src/test/importer.test.tsx` — **9/9 passed** (PDF/DOCX/TXT round-trip import, alternate headings, Markdown `cv-revised.md` import, Fill vs Replace merge modes, XSS-safe text rendering, error handling for oversized/malformed/scanned files).
5. `src/test/app.test.tsx` — **8/8 passed** (live preview always accessible without feedback lock, optional feedback workflow, dark/light toggle, explicit Save Draft, manual objective preservation, priority revalidation in Custom mode, keyboard bullet reordering, Overleaf-style click-to-edit, custom section creation & `↑`/`↓` arrow reordering).
6. `src/test/pageLimit.test.tsx` — **3/3 passed** (1-page and 2-page export allowed, 3-page export blocked across PDF/DOCX/TXT with jump-to-field shortening advice, rapid-edit guard).

---

## 2. Sample Exported Documents Verification

Generated and verified locally in `samples/`:

| Sample File | Format | `pdfinfo` Page Count | `pdfinfo` Page Size | File Size |
| --- | --- | --- | --- | --- |
| `samples/Karim_Nabil_Junior_Electrical_Engineer_CV.pdf` | PDF | **1 page** | `595.28 x 841.89 pts (A4)` | 34 KB |
| `samples/Karim_Nabil_Junior_Electrical_Engineer_CV.docx` | DOCX | — (verified OOXML, zero tables/text boxes) | A4, CADS layout | 11 KB |
| `samples/Karim_Nabil_Junior_Electrical_Engineer_CV.txt` | TXT | — (UTF-8 plain text) | — | 1.8 KB |
| `samples/Nadia_Tarek_Junior_Mechanical_Engineer_CV.pdf` | PDF | **1 page** | `595.28 x 841.89 pts (A4)` | 34 KB |
| `samples/Nadia_Tarek_Junior_Mechanical_Engineer_CV.docx` | DOCX | — (verified OOXML, zero tables/text boxes) | A4, CADS layout | 11 KB |
| `samples/Nadia_Tarek_Junior_Mechanical_Engineer_CV.txt` | TXT | — (UTF-8 plain text) | — | 1.5 KB |
| `samples/Salma_Adel_Junior_Brand_UI_Designer_CV.pdf` | PDF | **1 page** | `595.28 x 841.89 pts (A4)` | 34 KB |
| `samples/Salma_Adel_Junior_Brand_UI_Designer_CV.docx` | DOCX | — (verified OOXML, zero tables/text boxes) | A4, CADS layout | 11 KB |
| `samples/Salma_Adel_Junior_Brand_UI_Designer_CV.txt` | TXT | — (UTF-8 plain text) | — | 1.7 KB |

---

## 3. Live Browser QA & Release Status

- **Live Chromium / Playwright E2E QA:** Verified against the local `/ats-cv-builder/` production preview across 5 viewports (`1920×1080`, `1366×768`, `768×1024`, `390×844`, `360×800`) including clean import, repeated merge import, replace populated draft, editing, saving, reloading, and PDF/DOCX/TXT exports with `0 px` horizontal overflow, `0` console errors, `0` failed asset requests, `0` external network calls transmitting CV data, and `0` unlabeled form controls or buttons.
- **4-Config PDF & DOCX Pagination Matrix:** Verified 1-page A4 output for both PDF (Poppler + Ghostscript visual checks with OpenType ligature substitution disabled) and DOCX (LibreOffice Writer with Liberation Sans / Carlito metrics) across `Arial 11 pt`, `Arial 10.5 pt`, `Calibri 11 pt`, and `Calibri 10.5 pt`.
- **Remote Deployment:** Changes have **not** been committed, pushed, or deployed pending explicit user approval.
