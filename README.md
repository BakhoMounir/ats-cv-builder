# ATS CV Builder

A 100% browser-only, static web application that helps final-year university students create an English-language, ATS-friendly CV for their first full-time job.

All editing, validation, previewing, and file generation run locally in the browser. It exports three synchronized files from one normalized CV model:

- **Selectable-text PDF (`.pdf`)** — A4 portrait with bundled SIL OFL Liberation Sans fonts, explicit text wrapping, pagination, and clickable HTTPS link annotations.
- **Editable Word document (`.docx`)** — A4 portrait Office Open XML using built-in heading styles, native bullet lists, paragraph borders, and clickable HTTPS hyperlinks (no tables, text boxes, or remote assets).
- **UTF-8 Plain Text (`.txt`)** — Predictable line endings, standard headings, plain-text bullets, and visible URLs in the same reading order.

## Privacy & Architecture

- **No backend, no accounts, no API keys, no LLMs, no analytics, and no external fonts.**
- All JavaScript, CSS, and font files are bundled statically with the app.
- **Import existing CV (100% local)**: Upload one `.pdf`, `.docx`, `.md`, `.markdown`, or `.txt` file (up to **10 MB**) or use **Paste CV text**. PDF.js and JSZip are loaded on demand in the browser; raw uploads and extracted text are temporary and discarded when the review dialog closes.
- Drafts are saved to `localStorage` **only** when you explicitly click **Save Draft**.
- Student input is never placed in URLs, sent over the network, logged to the console, or written to CI artifacts.

## Student CV Reviewer

[Student CV Reviewer](skills/review-student-cv) is an optional skill for reviewing CV PDFs in ChatGPT or Claude. It returns a Markdown transcription, a prioritized review, and a revised CV. When a rendered CV exceeds two pages, the review identifies exactly what to shorten and leaves each proposed edit for the student to approve.

Download the `skills/review-student-cv` folder from this repository and ZIP the folder with its name intact. In a ChatGPT workspace with skill uploads enabled, use **Plugins → Skills → Add → Upload from your computer**. In Claude, use **Customize → Skills → Create skill → Upload a skill**.

To bring the revision into the builder, open **Import existing CV** and upload `cv-revised.md` or paste its contents under **Paste CV text**. Review the extracted fields before applying them.

## Local Setup

Requires **Node.js 22** (pinned in `.nvmrc`).

```bash
npm ci
npm run dev
```

To test the production build under a GitHub Pages repository subpath (for example `/ats-cv-builder/`):

```bash
VITE_BASE_PATH="/ats-cv-builder/" npm run build
VITE_BASE_PATH="/ats-cv-builder/" npm run preview
```

## Available Scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Start the local Vite development server |
| `npm run lint` | Run ESLint across TypeScript and React files |
| `npm run typecheck` | Run strict TypeScript type checking (`tsc -b --noEmit`) |
| `npm test` | Run Vitest unit, UI, and 3-way export parity tests |
| `npm run build` | Typecheck and build the production bundle into `dist/` |
| `npm run preview` | Preview the built `dist/` bundle locally |

## Deploying to GitHub Pages

The repository includes [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml):

- **Pull requests to `main`**: runs lint, typecheck, tests, and a subpath production build.
- **Pushes to `main` and manual `workflow_dispatch` runs on `main`**: runs all checks, builds with `VITE_BASE_PATH=/<REPO>/`, uploads `dist/`, and deploys to the `github-pages` environment.

### Enabling GitHub Actions as the Pages Publishing Source

1. Open your GitHub repository and go to **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. Push to `main` (or trigger **CI and Deploy to GitHub Pages** manually from the **Actions** tab).

### Finding the Published URL

After the `deploy` job completes:

- The live URL is exposed as the `deploy` job's `page_url` output and shown directly on the **Deploy to GitHub Pages** job summary in the **Actions** tab.
- It is also listed under **Settings → Pages** and follows the format `https://<OWNER>.github.io/<REPO>/`.

## Bundled Fonts & Licensing

This project bundles `LiberationSans-Regular.ttf`, `LiberationSans-Bold.ttf`, and `LiberationSans-Italic.ttf` under the SIL Open Font License 1.1 (see `src/assets/fonts/OFL-Liberation.txt`).
