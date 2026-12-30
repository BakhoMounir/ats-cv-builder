<div align="center">

<p>
  <img src="src/assets/sutech-logo.png" alt="Elsewedy University of Technology — Polytechnic of Egypt" height="72" />
  &nbsp;&nbsp;&nbsp;
  <img src="src/assets/ieee-sutech-logo.png" alt="IEEE Elsewedy University Student Branch" height="72" />
</p>

# ATS CV Builder

**Made by IEEE SUTECH** · A 100% browser-only, ATS-friendly CV studio for university students.  
Build, import, refine, and export synchronized **PDF**, **Word (`.docx`)**, and **Plain Text (`.txt`)** CVs—with real A4 pagination, Overleaf-style click-to-edit preview, and built-in writing guidance.

[![Live Site](https://img.shields.io/badge/Live%20App-bakhomounir.github.io%2Fats--cv--builder-009ea8?style=for-the-badge&logo=githubpages&logoColor=white)](https://bakhomounir.github.io/ats-cv-builder/)
[![React + TypeScript](https://img.shields.io/badge/React%2019%20%2B%20TypeScript-61dafb?style=for-the-badge&logo=react&logoColor=0f172a)](#tech-stack)
[![Vite](https://img.shields.io/badge/Vite%206-646cff?style=for-the-badge&logo=vite&logoColor=white)](#local-setup)
[![Privacy](https://img.shields.io/badge/CV%20Data-100%25%20Browser--Only-ff5a52?style=for-the-badge)](#privacy--architecture)

**[Open ATS CV Builder →](https://bakhomounir.github.io/ats-cv-builder/)** · **[Student CV Reviewer Skill →](skills/review-student-cv)** · **[Local Setup →](#local-setup)**

</div>

---

## Why ATS CV Builder?

Most student CVs get tripped up by multi-column templates, decorative graphics, vague bullets, or spilling onto a third page. **ATS CV Builder** enforces clean, recruiter-ready formatting from a single normalized CV model so your **PDF**, **Word**, and **Plain Text** exports always match—down to the section order, GPA rules, bullet order, and clickable HTTPS links.

---

## Recommended Workflow

```mermaid
flowchart LR
    A["1. Review Existing CV<br/>(Optional: review-student-cv skill)"] --> B["2. Import cv-revised.md<br/>or PDF / DOCX / TXT"]
    B --> C["3. Polish in Studio<br/>Click-to-Edit & 2-Page Check"]
    C --> D["4. Export Synchronized<br/>.pdf · .docx · .txt"]
```

1. **Start fast:** Either run the bundled [**Student CV Reviewer (`review-student-cv`)**](skills/review-student-cv) skill on your existing CV to generate `cv-revised.md`, upload an existing `.pdf`/`.docx`/`.txt`, or start from scratch.
2. **Refine interactively:** Click any element in the live A4 preview (Overleaf-style) to jump directly to its editor field, follow the inline bullet-writing guidance, and keep your CV within **1–2 A4 pages**.
3. **Export everywhere:** Download a selectable-text **PDF**, editable **Word (`.docx`)**, and UTF-8 **Plain Text (`.txt`)**—all generated locally in your browser.

---

## Key Features

| Feature | What It Does |
| --- | --- |
| **Two CV Modes (CADS & Custom)** | **CADS Student Mode (Default)** enforces the SUTech CADS template layout (*Profile, Education, Experience, Projects, Publications, Certificates and Awards, Skills*), centered Navy `#1F3A5F` header, thin full-width navy rules under headings, right-aligned dates, italic organization lines, 11 pt default (10.5–12 pt selectable, 10 pt removed), and reverse chronological sorting. **Custom Mode** unlocks custom sections with `↑`/`↓` placement arrows, standalone Languages/Extracurriculars, and custom ordering—switching modes never deletes data. |
| **Synchronized Exports (PDF, Standard & ATS Word, TXT)** | Generates **A4 PDF** (selectable text, bundled SIL OFL Liberation Sans for Arial & Carlito for Calibri, clickable HTTPS links), **Standard Word `.docx`** (native Arial/Calibri, right-aligned tab stops, native headings & bullet lists, zero tables/text boxes), **ATS Word `.docx`** (plain black-on-white structure), and **UTF-8 `.txt`** with automatic `Firstname_Lastname_Target_Job_Title_CV` filenames (plus optional institutional programme preset & override). |
| **Real A4 2-Page Enforcement** | Measures length with the actual A4 PDF renderer: **Green** (1 page recommended), **Amber** (2 pages — consider shortening to 1 page), **Red** (3+ pages — export blocked with **"What to Shorten"** jump-to-field advice, including recurring-award merge suggestions). |
| **Upgraded Achievement Validation & Proofreading** | Local heuristic bullet reviewer (`bulletReview.ts`) recognizes specialized tools/frameworks (`Oracle Simphony`, `LangGraph`, `FastMCP`, `Groq`, `PostgreSQL`, `DINOv2`, `Terraform`, etc.) and qualitative outcomes while avoiding false-positive digit hits (years, versions, course codes). Browser-side **Proofreading & Consistency Checks** (`proofread.ts`) detect duplicate/near-duplicate skills, punctuation spacing, repeated words, inconsistent bullet punctuation, and recurring awards (e.g., multiple Dean's List entries) with user-confirmed merging. |
| **Review Before Export Checklist** | Separates automatic checks (page count, placeholders, coursework 4–6 counter, email/phone hygiene, duplicates, personal skills evidence) from manual confirmation items, with optional links to Jobscan, Resume Worded, WordClouds, and SUTech CADS support (`CADS@sut.edu.eg`, Room 206). |
| **100% Local CV Import & Click-to-Edit** | Imports `.pdf`, `.docx`, `.md` (`cv-revised.md`), `.txt`, or pasted text locally in the browser; click any element in the live A4 preview to jump straight to its editor field. |
| **6 Multi-Discipline Examples & Themes** | Dark mode by default with light mode toggle, SUTECH + IEEE SUTECH branding, and 6 sample CVs spanning AI & Data Science, Software Engineering, Electrical Engineering, Mechanical Engineering, Design, and Data Analytics. |

---

## Student CV Reviewer Skill

[**`skills/review-student-cv`**](skills/review-student-cv) is an optional companion skill for **ChatGPT** and **Claude** that audits a student CV PDF and produces:
- A clean Markdown transcription
- A prioritized, evidence-first review (with exact shortening advice if the CV exceeds 2 pages)
- A ready-to-import **`cv-revised.md`** file

### How to Install the Skill
1. Download the `skills/review-student-cv` folder from this repository and ZIP it (keeping the folder name intact).
2. **In ChatGPT:** Go to **Plugins → Skills → Add → Upload from your computer**.
3. **In Claude:** Go to **Customize → Skills → Create skill → Upload a skill**.
4. Upload your CV, review the AI's suggestions, and import the resulting `cv-revised.md` into **ATS CV Builder** via **Import existing CV**.

---

## Privacy & Architecture

- **Your CV never leaves your browser.** All editing, validation, CV file parsing (PDF.js / JSZip), live previewing, and `.pdf`/`.docx`/`.txt` generation execute 100% client-side.
- **No accounts, no LLMs, no analytics, and no external fonts.** All JavaScript, CSS, and SIL OFL Liberation Sans (Arial metric) + Carlito (Calibri metric) fonts are statically bundled.
- **Explicit draft saving:** Drafts are saved to `localStorage` **only** when you click **Save Draft**. Uploaded files and raw extracted text are discarded immediately after review.
- **Anonymous feedback & counter (optional):** When Firebase is configured, the site reads a single global `"This CV builder helped X students"` counter once per visit and—only after a student completes their own CV—sends anonymous feedback (`rating`, `helpful`, optional `comment`). **Zero CV fields are ever transmitted.** If Firebase is unconfigured or unreachable, the app fails open locally so no student is ever blocked.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 6, plain CSS (custom dark/light themes)
- **Exports:** `pdf-lib` + `@pdf-lib/fontkit` (PDF), `docx` (Office Open XML), native UTF-8 `.txt`
- **Local Import:** `pdfjs-dist` (on-demand PDF text extraction), `jszip` (on-demand `.docx` XML parsing)
- **Testing:** Vitest, Testing Library, `pdftotext`, and LibreOffice headless verification

---

## Local Setup

Requires **Node.js 22** (pinned in `.nvmrc`).

```bash
git clone https://github.com/BakhoMounir/ats-cv-builder.git
cd ats-cv-builder
npm ci
npm run dev
```

To test the production build under a GitHub Pages repository subpath:

```bash
VITE_BASE_PATH="/ats-cv-builder/" npm run build
VITE_BASE_PATH="/ats-cv-builder/" npm run preview
```

### Optional: Firebase Feedback & Counter Configuration

The app works completely offline without Firebase. To enable the live `"This CV builder helped X students"` counter and anonymous feedback collection in Firestore:

1. Create a Firestore database and deploy [`firestore.rules`](firestore.rules).
2. Add a local `.env.local` file (gitignored) or GitHub Actions Repository Variables:
   ```env
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=...
   VITE_FIREBASE_PROJECT_ID=...
   VITE_FIREBASE_APP_ID=...
   ```

---

## Available Scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Start the local Vite development server |
| `npm run lint` | Run ESLint across TypeScript and React files |
| `npm run typecheck` | Run strict TypeScript type checking (`tsc -b --noEmit`) |
| `npm test` | Run Vitest unit, UI, import, page-limit, and 3-way export parity tests |
| `npm run build` | Typecheck and build the production bundle into `dist/` |
| `npm run preview` | Preview the built `dist/` bundle locally |

---

## Deploying to GitHub Pages

The repository ships with [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml):

- **Pull requests to `main`:** Runs lint, typecheck, tests, and a subpath production build.
- **Pushes to `main` & manual `workflow_dispatch`:** Runs all checks, builds with `VITE_BASE_PATH=/<REPO>/`, uploads `dist/`, and deploys to the `github-pages` environment.

### Enabling GitHub Pages
1. Open **Settings → Pages** in your GitHub repository.
2. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. Push to `main` or run **CI and Deploy to GitHub Pages** from the **Actions** tab.
4. Find the live URL in the `deploy` job summary (`page_url` output) or under **Settings → Pages** (`https://<OWNER>.github.io/<REPO>/`).

---

## Bundled Fonts, Compliance & Licensing

- **CADS Compliance & QA:** See [`CADS_COMPLIANCE.md`](CADS_COMPLIANCE.md) for the full requirement traceability matrix and [`TEST_REPORT.md`](TEST_REPORT.md) for automated verification results. *(Aligned with the SUTech CADS Student Toolkit; not officially certified or endorsed by CADS.)*
- **Fonts:** This project bundles `LiberationSans-{Regular,Bold,Italic}.ttf` (Arial metric equivalent, [`OFL-Liberation.txt`](src/assets/fonts/OFL-Liberation.txt)) and `Carlito-{Regular,Bold,Italic}.ttf` (Calibri metric equivalent, [`OFL-Carlito.txt`](src/assets/fonts/OFL-Carlito.txt)) under the **SIL Open Font License 1.1**.
