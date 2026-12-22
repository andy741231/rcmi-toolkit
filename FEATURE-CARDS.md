# RCMI Feature Cards — usage notes

`rcmi/feature-cards` is a grid of `rcmi/feature-card` children in four
families: **Content** cards (image-top / overlay / horizontal / text
layouts), **Hover reveal** cards (the eight Codrops effect ports),
**Icon** cards and **Half page**. **Card type** is the first control in
the Layout panel.

## Half page

**Half page** renders each card as a 50/50 split row: a flush image on
one side and a warm off-white copy panel (eyebrow, heavy heading,
paragraph, filled red button) on the other. The grid is forced to a
single column and the card width/alignment cap, image ratio, overlay
colors and the content layout selector don't apply — saved values are
kept, just ignored while the type is Half page. Use the block's **Full
width** toolbar alignment for an edge-to-edge band.

Per card (Image panel, open by default for this type): **Image side** —
Left (default) or Right — swaps which column holds the image. On screens
≤700px the row always stacks image-first at a 4:3 ratio. A card with no
image renders its copy panel full-width.

**Image width (%)** (20–70, default/reset 50) sizes the image column as a
share of the row — the text panel automatically fills the remaining
width, so 40 gives a 40/60 image/text split and 65 with Image side Right
a 35/65 split. Cards in the same grid can use different widths.

**Card height (px)** in the Layout panel (default automatic) sets a
fixed minimum card height — the copy stays vertically centered and the
image fills its column edge-to-edge. The slider's minimum is the
measured height of the currently previewed card's copy (padding
included), so it can't be set smaller than what the text needs; a
taller explicit height never inflates that minimum. The card still
grows to fit the text, and mobile (≤700px) always uses automatic height
— the control then explains that a desktop preview is needed to adjust
it. **Reset to automatic height** clears a saved value back to auto.

A half-page grid previews **one card at a time** in the editor — the
selected card, or the first when none is selected — so new blocks insert
a single placeholder card and the Add card button/appender is hidden.
Blocks converted from another card type keep every saved card on the
page (switching to Half page only collapses untouched placeholder
cards); select another card in List View to edit it.

Half-page cards have exactly one link mode: set **Card URL** and
**Link / button text** to show a single filled button — there is no CTA
style choice and no whole-card stretched link (a URL alone renders no
link at all). Per-card colors still work: **Card background** and
**Card text** repaint the copy panel (defaults `#f2f0ed` / `#24252a`),
**Accent** keeps the eyebrow color.

## Corner radius

**Corner radius (px)** in the Layout panel (0–40, step 2, default 0 =
square) rounds every card in the grid, for all card types. A
non-zero value adds `rcmi-fc-grid--rounded` and `--rcmi-fc-radius` on the
grid; cards get `border-radius` + `overflow:hidden` so images, overlay
scrims and hover-effect layers clip to the corners. At 0 the markup is
unchanged.

## Icon cards

Each card shows a WordPress core Dashicon above the eyebrow/title/text/CTA
(no image — image layouts and ratios are ignored and the grid renders as
`rcmi-fc-grid--layout-text`). Pick a card's icon by clicking the icon on
the card (popover) or in the card's **Icon** sidebar panel; both are a
searchable grid of every icon in `wp-includes/css/dashicons.css`, read at
runtime by `rcmi_toolkit_dashicon_names()` so the list follows the
installed WordPress version. The editor additionally bundles a JS snapshot
of that same list (`rcmiFcBundledIcons`) merged with whatever the inline
script delivers — so the picker stays complete even if the inline list is
missing or partial; the non-icon `.dashicons-before` helper is excluded on
both sides. The card stores the bare slug in `icon`
(`dashicons-` prefixes are normalized; invalid names are dropped).

Parent controls (icon type only): **Icon style** circle / rounded square /
plain, **Icon size** S/M/L, **Icon alignment** left/center/right (default center) and an
independent **Text alignment** left/center/right (default center) (`iconAlign`/`textAlign`
→ `rcmi-fc-grid--icon-align-*` / `rcmi-fc-grid--text-align-*`), plus grid
**Icon color** and **Icon background** colors (`--rcmi-fc-icon-color`,
`--rcmi-fc-icon-bg`; default = accent color on a 10% accent tint). Both
link modes work as on content cards.

Icon cards use roomier padding than content cards: 32px (`--rcmi-fc-icon-pad`,
24px at ≤560px), with a 20px gap between the icon and the copy.

**Hover effect** (`iconHover`, default none): Zoom icon, Tilt icon, Spin
icon, Fill icon background (icon and its background swap; plain icons
zoom gently instead), or Lift card. It plays on `:hover` and
`:focus-within` via `rcmi-fc-grid--icon-hover-*`; under
`prefers-reduced-motion` the motion effects are static and Fill (a color
change) still applies. In the editor, focus from typing does not trigger it.

## Per-card colors

Every content and icon card has a **Card colors** panel (open by default on
icon cards) that overrides the grid colors for that card only: **Icon
color** / **Icon background** (icon cards), **Card background**, **Card
text**, and **Accent (eyebrow & link)**. They render as the same
`--rcmi-fc-*` custom properties on the card's `<article>`, so clearing a
color falls back to the grid setting. Invalid hex values are dropped;
hover cards ignore per-card colors.
Dashicons is enqueued on the frontend only when an icon grid renders.

## Card width & alignment

The parent grid (and RCMI Directory, which shares the same controls) has:

- **Card width** — Automatic (each card fills its column, the classic
  behavior) or Custom, with a **Maximum card width (px)** slider
  (200–800, step 10; 360 is a good starting point).
- **Card alignment** — Left / Center / Right: justifies each row of
  cards, including an incomplete final row. Column count still caps how
  many cards fit per row; the grid simply centers (or right-aligns) the
  capped group instead of stretching cards wider.

A common recipe is columns = 3, width = 360px, alignment = Center: one or
two cards sit centered instead of stretching full-width. Cards still
shrink responsively — the grid collapses exactly like the default layout
(→2 at ≤900px, →1 at ≤560px, directory also 6→3 at ≤1100px), and a lone
card on mobile centers under the cap.

Alignment and width only move the cards as a group — text inside cards is
unchanged. With no cap set (Automatic) and Left alignment, markup and
layout are identical to before (no extra class or inline styles).

## Lists in body text

Place the caret in a card's body text (any card type) and the floating
toolbar shows **Bulleted list** and **Numbered list** buttons. They act on
the selection — or the caret's whole line when nothing is selected — so
paragraphs and lists can mix in one field:

- Select one or more lines (or part of a line) and click a list button to
  turn just those lines into list items; untouched text stays paragraphs.
  Inline formatting (bold, italic) is preserved per item, even when a
  formatted run spans a break or crosses a paragraph/list boundary.
- **Enter** inside an item splits it at the caret; Enter on an empty item
  leaves the list. **Backspace** at an item's start merges it into the
  previous item or paragraph (the first item unlists instead); Delete at
  an item's end merges the next one in.
- Click the active button to turn the affected lines back to paragraphs.
  Click the other button to switch list styles.
- On the frontend, uniform text keeps the legacy single `<p>`/`<ul>`/
  `<ol>` while mixed content renders a
  `<div class="rcmi-fc-text rcmi-fc-copy">` wrapper with `p`/`ul`/`ol`
  children (the same is previewed in the editor); empty lines produce no
  empty `<li>`, and consecutive same-type items share one list element.

## Line alignment in body text

The same floating toolbar also has the standard alignment control
(left/center/right). It applies to every line the selection touches —
or the caret's whole line — inside body text only:

- Aligning a selection in a paragraph re-aligns whole lines; lines with a
  different alignment render as their own `<p style="text-align:…">`,
  adjacent same-alignment lines stay joined with line breaks.
- On a list item it aligns just that item (`<li style="text-align:…">`);
  centered/right items switch to inside markers so the bullet or number
  follows the text. Differently aligned items keep sharing one list, so
  numbering continues uninterrupted.
- Choosing the active alignment again resets to the inherited alignment
  (no style emitted). Values are stored per line in `textAlignLines`
  alongside `textListLines`; entries outside the left/center/right
  allowlist are ignored server-side.
- Card titles, the eyebrow and the grid-level icon text alignment are
  unaffected.

## Links and CTAs (per card, Link panel)

- **Card URL** — a plain text field on purpose: it accepts absolute
  (`https://…`) or site-relative (`/path/`) links and stays put while you
  type — a plain field avoids the suggestion-popover layout changes the
  old URLInput control made while typing.
- **Link / button text** — optional CTA label.
- **CTA style** — Text link (with a decorative arrow) or Button (a solid
  UH-red navigation anchor — it's a link, not a `<button>`).

Behavior, decided per card:

| URL | Label | Result |
| --- | ----- | ------ |
| set | set | **CTA mode** — the title is plain text and the label is the card's *only* link (text or button style). Title, image and background are not clickable; keyboard focus outlines the CTA. |
| set | empty | **Whole-card link** — legacy behavior: the title anchor stretches over the card (a bare labelled anchor covers title-less cards). |
| empty / invalid | any | No link at all — `javascript:` and friends are rejected by `esc_url`. |

Whitespace-only labels count as empty. Unknown `ctaStyle` values fall
back to the text style. "Open card links in a new tab" on the parent
adds `target="_blank" rel="noopener noreferrer"` to whichever link mode
the card uses.

Hover-reveal cards support the same two modes. In CTA mode the anchor is
pinned to a reserved strip at the bottom of the caption, outside the
animated copy, so it stays visible and clickable on touch screens, with
reduced motion, and for keyboard users on all eight effects.

Editor notes: the card preview uses inert spans for the title/CTA (real
anchors exist only in frontend markup), so editing never navigates or
remounts the title. The CTA preview mounts whenever a URL is set so its
label stays editable inline.
