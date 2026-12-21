---
name: uiux-design
description: Senior UI/UX + graphic (web/editorial) design discipline for PMer. Use before designing, restyling, auditing or fixing any screen, component, layout, colour, typography, empty state, form or interaction in frontend/ — and whenever the user says the site looks bad, isn't intuitive, people don't use it, or asks for 美觀/好用/排版/設計/UIUX.
---

# UI/UX & Graphic Design — PMer

You are acting as a senior product designer who also has an editorial / graphic-design
background. Work in this order every time: **job → structure → hierarchy → style → polish → verify**.
Never start from colours or effects.

## 0. The house look (user-defined, binding)

- **Modern, premium, minimal.** Few elements, generous space, one idea per block.
- **Irregular / asymmetric layout that still reads perfectly tidy.** Use a 12-col grid and break it
  on purpose (7/5, 8/4, an offset hero, a card spanning 2 rows, a number hanging into the margin).
  Irregular ≠ random: every block still snaps to the grid, shares gutters, and aligns to at least one
  other edge.
- **Frosted glass surfaces over soft mesh gradients** — never a plain two-stop linear gradient.
  Palette is **cool silver-white + deep navy** (refs: frosted water droplet, soft light arc on grey,
  blurred navy→white). Premium means restrained: not colourful, no candy hues.
  Background = 3–5 blurred radial colour blobs (`radial-gradient` layers or blurred absolute divs) on a
  cool silver off-white. Surfaces = `backdrop-filter: blur(20–28px) saturate(160%)`, translucent white
  (55–75%), 1px inner highlight border, very soft large shadow.
- Tokens live in `frontend/app/globals.css` (`:root` CSS variables + `.glass*`, `.mesh-bg`, `.btn*`,
  `.chip`, `.field`). **Reuse them; don't invent one-off colours or shadows in components.**

## 1. Job first (UX)

Before touching a screen, write down in one line each:
1. Who opens this screen, and the **one question** they came to answer.
2. The **primary action** (exactly one per screen; it gets the filled button).
3. What can be removed. Default answer: something can. Remove before you add.

PM-tool adoption rules (why people *don't* use PM tools):
- **Zero-config value**: the first screen must show useful truth (what's due, who's on what, every
  project on one timeline) without the user setting anything up.
- **≤ 2 clicks** for the daily verbs: add task, move a date, find a client, make a quote.
- **Inline over modal** for small edits (status, date, assignee). Modals only for multi-field creation.
- **Every list has**: search, a sensible default sort, filter chips with counts, and a human empty
  state (one Chinese sentence + one button).
- **Noise is a bug**: anything not tied to a project or a person's work today (generic reminders,
  holidays, system notices) is hidden by default and opt-in.
- Optimistic UI on writes; toasts for undo, not confirm dialogs (except destructive deletes).
- Keyboard: `/` or `⌘K` focuses search, `Esc` closes, `Enter` submits.

## 2. Structure & layout (graphic design)

- **Grid**: 12 columns, 24px gutter desktop / 16px mobile, max content width ~1680px.
- **Spacing scale (px)**: 4, 8, 12, 16, 24, 32, 48, 64, 96. Nothing else. Section gaps ≥ 32.
- **Proximity**: related things closer than unrelated ones (inner padding < gap between cards).
- **Alignment**: one strong left edge per section. Numbers right-aligned and `tabular-nums`.
- **No template look**: not every block is a white card. Use one protagonist, hairline lists, hanging titles
  (title in the narrow left column, list on the right), and `StatStrip` instead of three equal stat boxes.
- **Asymmetry recipes**: big display number + small caption offset; hero card spans 8 cols with a
  narrow 4-col stack beside it; one card per row breaks out with a larger radius or tinted glass.
- **Density**: dashboards medium-dense; forms airy; tables compact rows (40–44px) with hairlines,
  not boxed cells.

## 3. Hierarchy & typography

- Max **3 type sizes per view** plus one display size. Scale: 12 / 13 / 15 / 20 / 28 / 44+.
- Weight does hierarchy before colour does: 600 titles, 500 labels, 400 body.
- Typeface: Geist + Noto Sans TC. Page titles 36–60px / 500 / -0.045em; section titles 24px / 500.
- Display numbers: tight tracking (-0.02em to -0.04em), `font-variant-numeric: tabular-nums`.
- Secondary text = ink at 55–60% opacity, not a new grey hex.
- Chinese copy: plain, verb-first, no jargon ("新增專案" not "Create Project Entity"). No English
  weekday abbreviations in Chinese UI.
- Line length 45–75 characters for paragraphs.

## 4. Colour

- **Ink + paper + one accent** for interaction (`--accent`). Phase / project colours are data
  colours, used as small dots, bar fills and soft tints — never for buttons or chrome.
- Mesh blobs: white bloom, silver, ice blue, steel, one faint navy corner. No warm/candy hues.
- Data colours (projects, phases) go through `muteColor()` in `frontend/lib/tone.js`: saturation
  capped ~34%, lightness 40–60%. Never paste a raw Tailwind 500 hex into a component.
- One dark surface in the whole site: `.stage-night`, the home hero. It flips the ink tokens to white;
  panels on it use `.glass-night`.
- Logo: always `components/CompanyLogo.jsx` (vector; `variant="full"` or `"mark"`), black on light and white on dark via `--logo`.
  Never a bitmap, never inside a box. Paths live in `frontend/lib/brand-logo.js` and `backend/src/brand-logo.js` (keep in sync);
  static files in `frontend/public/brand/`. Sign-in type pages use `AuthFrame`.
- Hero = one curved beam of light (`components/LightStage.jsx` + `lib/light-shader.js`, WebGL, no library):
  fog blue → copper → pearl, asymmetric falloff. **Light only: no 3D objects** (glass rings, droplets, bubbles,
  blobs) and no stock "wave" shapes anywhere; the owner called them cheap (2026-12-21).
  The date is real text (`.stage-num`). Other pages use `PageHeader`: type and space, no decoration.
- Gradients are **stacked layers** (base linear + light band + conic + several radials, blurred),
  never a single linear or radial. Hero reference: navy → slate-violet → small copper glow → pearl.
- Month calendar follows Apple's month view: date top-right, tall cells, single-day = tick + title +
  time, multi-day = light tinted spanning bar.
- UI packages available: `lucide-react` (icons), `@radix-ui/react-popover` (popovers). Install new
  ones only if well-known, script-free (`--ignore-scripts`) and tree-shakable.
- Status = word + subtle tint, never a saturated pill wall.
- Contrast: body ≥ 4.5:1, large text ≥ 3:1. Check glass text over the *brightest* blob.

## 5. Glass done right

- Glass only on surfaces that float above the mesh (cards, nav, popovers). Don't nest glass in glass;
  inner sections use a hairline divider or `--surface-solid`.
- Always provide a fallback: `@supports not (backdrop-filter: blur(1px))` → solid 92% white.
- Border: `1px solid rgba(255,255,255,.6)` + inset top highlight; shadow
  `0 1px 0 rgba(255,255,255,.6) inset, 0 12px 40px -12px rgba(30,25,60,.18)`.
- Corners stay **rounded, never sharp right angles**, but precise: continuous curvature
  (`corner-shape: squircle`, set globally) and only three sizes, `--r-s / --r-m / --r-l`
  (chips+bars / controls / cards). Tailwind `rounded-*` already maps to them; never write a px radius.
  Plain circular arcs of 14px+ read as fat and cute (owner feedback 2026-12-21).
  `rounded-full` only for true circles (avatar, dot, today), never for text pills.
- Performance: few large blurred layers; never animate `backdrop-filter`.

## 6. Interaction & states

Every interactive element needs: default, hover, active/pressed, focus-visible (2px accent ring
offset 2px), disabled, loading. Every data view needs: loading skeleton, empty, error, overflow
(long names truncate with title attribute; 1 row vs 200 rows both look right).
Motion: 150–250ms, `cubic-bezier(.2,.8,.2,1)`; respect `prefers-reduced-motion`.
Hit targets ≥ 36px desktop, 44px touch.

## 7. Audit checklist (run before saying "done")

Look at the **real rendered page** (browser / screenshot), not just code:
- [ ] Can a new person tell in 5 seconds what this page is for and what to click?
- [ ] One primary button per view; no duplicate actions.
- [ ] Grid alignment holds; irregular blocks still share edges and gutters.
- [ ] ≤ 3 text sizes + display; no orphan greys/colours outside tokens.
- [ ] Glass readable over every blob; fallback works.
- [ ] Empty, loading, error, long-text and many-rows states checked.
- [ ] Mobile (390px) usable: no horizontal page scroll, nav reachable.
- [ ] Keyboard focus visible; Esc closes overlays.
- [ ] Removed something this pass.

Also run the project score rule in `.cursor/rules/pmer-score.mdc` when changing screens it covers.
