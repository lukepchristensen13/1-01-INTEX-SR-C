# SRCA logo and brand kit

Owned by Solomon Rise & Care Association. Read **SRCA-brand-guide.pdf** first.

| Need | Use |
|---|---|
| Website, documents, slides | `srca-logo-full-color.svg` (or a PNG from `png/`) |
| Dark background or photo | `srca-logo-full-white.svg` |
| One-ink printing, stamps, T-shirts | `srca-logo-full-black.svg` / `pdf/srca-logo-full-black.pdf` |
| Small or square spaces (app icon, favicon, social avatar) | `srca-icon-*.svg`, `srca-app-icon.svg` (white tile) |
| Sending to a printer | the PDFs in `pdf/` |
| Editing the logo | `srca-logo-full-color-EDITABLE.svg` (live text; install the free Montserrat font) |

- `srca-logo-*.svg` and `srca-icon-*.svg` have the lettering converted to outlines, so they look the same on any computer without the font.
- PNGs have transparent backgrounds. Sizes: full logo 600 / 1200 / 2400 px wide; icons 32 / 192 / 512 / 1024 px.
- `source/make_logo.py` rebuilds every SVG; `source/make_guide.py` rebuilds the guide (Python, `fonttools`, `reportlab`, Montserrat). Then export PNG/PDF with `rsvg-convert`.

Colors: navy `#123E8C`, deep navy `#0F2A5C`, green `#2E7D32`, sea blue `#1E5BC6`, sun `#F5C21B`, ink `#14213D`, sand `#F7F8F4`.
