# Accessibility and low-bandwidth results

## Targets (from the brief)
- Any page used in the Solomon Islands stays **under 1 MB on first load**.
- Main content **readable within 5 seconds on slow 3G**.
- **WCAG 2.2 AA**: alt text, contrast, keyboard navigation, form labels. Our Definition of Done also asks for a **Lighthouse accessibility score of 90+**.

## How we tested (2 December 2026)
Headless Chrome, phone-sized screen (390 × 844), cache off, network throttled to Lighthouse's "slow 3G" (400 kbps, 400 ms round trip). An automated check on every page looked for: missing `lang`, images without alt text, form fields without labels, empty links and buttons, skipped heading levels, duplicate IDs, text contrast below 4.5 : 1 (3 : 1 for large text) and tap targets under 24 × 24 px (WCAG 2.2, 2.5.8).

## Results
| Page | First load | Text readable (slow 3G) | Issues |
|---|---|---|---|
| Home | 427 KB | 1.6 s | 0 |
| Our work | 207 KB | 0.5 s | 0 |
| Pillar pages (×3) | 34–83 KB | 0.5 s | 0 |
| About | 91 KB | 0.6 s | 0 |
| Accountability | 35 KB | 0.5 s | 0 |
| Contact | 34 KB | 0.5 s | 0 |
| Get involved (hub + 3 paths) | 32–230 KB | 0.5 s | 0 |
| University board, problem, team page | 33–35 KB | 0.5 s | 0 |
| Admin: university, application, public info, audit log | 80–127 KB | 0.4–2.2 s | 0 |

Every page is well under 1 MB and readable in under 2 seconds on slow 3G. Fixed during testing: heading levels that skipped from h1 to h3, and checkboxes smaller than 24 px.

Why the pages are light: the phone's built-in font (no web-font download), photos resized and compressed, images below the fold load only when scrolled to (`loading="lazy"`), one small CSS file, almost no JavaScript on public pages, and a one-week browser cache for images and CSS.

## Colors
Every text color pair in the design passes WCAG AA (see `brand/SRCA-brand-guide.pdf`): navy on white 10.0 : 1, green on white 5.1 : 1, ink on sand 15.0 : 1, white on deep navy 13.9 : 1. Sun yellow is only used behind dark text (9.6 : 1), never as text on white.

## Keyboard and screen readers
- "Skip to content" link first on every page; visible yellow focus outline on every link, button and field.
- Every form field has a visible label; required fields and errors are announced (`role="alert"` / `role="status"`).
- Progress bars and the money chart have text labels (`role="img"` + `aria-label`); tables have header cells.
- Mobile menu button reports open/closed (`aria-expanded`).

## Still to do before Thursday's hand-in
Run **Lighthouse** in Chrome DevTools on the live site (Lighthouse tab → Mobile → Accessibility + Performance) for the home page and one pillar page, and save the screenshots for the FigJam/presentation. Also measure the impact map page there: it loads Google Maps, so it was not part of the test above and will be heavier than the other pages.
