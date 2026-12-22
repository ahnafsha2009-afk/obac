# Sharp Framed Hero Slideshow & Live Image Adjustment Controls

Redesign the OBAC Home hero to display the 8 club photos inside a sharper framed-card layout and add complete per-slide image adjustment controls with a live preview inside the Admin Panel.

## User Review & Critical Decisions

> [!IMPORTANT]
> All confirmed choices from our alignment questions are built directly into this plan.

- **Hero Presentation (Confirmed)**: Keep all 8 uploaded OBAC photos in a **framed card layout** inside the hero so the `206 × 206 px` Facebook thumbnails stay compact, balanced, and dramatically sharper instead of stretching across full desktop width.
- **Per-Slide Controls (Confirmed)**: Every slide gets **Crop Position** (Left/Right & Up/Down), **Zoom** (`1.0×–2.5×`), **Fit Mode** (`Cover` / `Contain`), **Dark Overlay** (`0–90%`), **Brightness** (`50–150%`), **Contrast** (`50–150%`), **Blur** (`0–12px`), **Duration in seconds** (`1–60s`), and **Move Up / Move Down** ordering controls.
- **Scope (Confirmed)**: Controls live in the **Admin Panel → Pages Copy → Home Hero Slideshow** paired with a **real-time live preview** directly inside each slide editor.
- **Optional Future Upgrade (Recommended Default)**: Include a single **Hero Layout Mode** selector (`Framed Card` default / `Full-Screen Banner`) so once full-resolution wide photos are uploaded later, the hero can switch back to edge-to-edge full-screen with one click.

## 1. Overview & Core Concept

- **What It Does**: Eliminates pixelation caused by stretching low-resolution thumbnails across `1440px+` screens by presenting the rotating OBAC slideshow inside an editorial framed card alongside the club headline and buttons. Admins gain fine-grained visual tuning per slide with immediate visual feedback before saving.
- **Target Audience**: OBAC visitors on mobile and desktop viewing club expeditions, and club administrators curating and framing slideshow photos without external photo editors.
- **Key Value**: Sharper immediate visual quality with full creative control over framing, lighting, contrast, overlay legibility, pacing, and slide sequence directly inside the website.

## 2. User Experience & Visual Design

- **Key User Flows**:
  - *Visitor on Home*: Sees a balanced two-column hero on desktop (headline, subtitle, tactile CTA buttons, and progress dots on the left; a framed, softly glowing square/4:3 expedition photo card rotating smoothly on the right). On mobile, the text and buttons sit cleanly above the full-width framed slideshow card with zero horizontal overflow.
  - *Admin Editing Slides*: Opens **Admin Panel → Pages Copy → Home Hero Slideshow**, clicks **Adjust Photo** on any slide, adjusts crop X/Y, zoom, fit mode, dark overlay, brightness, contrast, blur, duration, or order while watching the **Live Preview** update smoothly in real time, taps **Reset** if needed, then clicks **Save All Changes** to publish to all visitors and sync with Firebase.
- **Visual Identity & Theme**:
  - *Aesthetic Direction*: Deep forest-green outdoor expedition journal paired with warm trail-orange highlights and subtle topographic contour texture behind the hero.
  - *Color Palette & Mood*: Deep pine canvas (`#081711`), structural moss surface (`#0B1F17` / `#133427`), hairline border (`#1C4736`), warm trail orange accent (`#F97316` / `#FB923C`), crisp mist typography (`#F2F7F4` / `#C8DAD0`).
  - *Typography & Hierarchy*: **Sora** display headline (`clamp(2.1rem, 4.4vw, 3.6rem)`, balanced line wrapping), **Poppins** body copy, monospace **tabular numerals** on all sliders, duration badges, and percentage readouts.
  - *Spatial & Layout Balance*: Desktop two-column split using `items-center` with the framed slideshow card capped visually (`max-w-[460px]`–`max-w-[500px]`, rounded `24px`, single hairline border, soft warm emerald/amber ambient backdrop) so small photos never blow up excessively. Full-width 4-column legacy metrics strip stays directly below the hero split.
- **Interactive Feedback & Motion**:
  - Cross-fade + gentle zoom transitions between slides (`AnimatePresence`), smooth linear progress bars, clickable slide dots, and instant tactile slider/button response (`≤ 200ms`) respecting `prefers-reduced-motion`.
  - Admin controls show exact live numeric readouts (e.g., `X 50%`, `Y 32%`, `1.00×`, `Brightness 105%`), collapsible adjustment panels to keep the Admin screen tidy, and a clear confirmation toast upon saving.
  - Resolution hint displayed subtly in the Admin slide editor when an uploaded or selected image is low-resolution, reminding admins that higher-resolution originals look crisper in full-screen mode.

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: Framed Card Default + Layout Toggle**
  - *Chosen Approach*: Default the Home hero to the crisp framed-card layout (`Framed Card`), with a one-click toggle to `Full-Screen Banner`.
  - *Why*: Immediately solves the blurriness of the `206 × 206 px` Facebook thumbnails while preserving future flexibility for HD landscape photos.
  - *Alternatives Considered*: Simply adding sharpening filters on a full-screen 206px image (rejected because CSS filters cannot restore missing pixels when stretched 7×).
- **Decision 2: Structured Numeric Adjustment Values**
  - *Chosen Approach*: Persist each slide's adjustments as strictly bounded numbers (`posX`, `posY`, `zoom`, `overlayOpacity`, `brightness`, `contrast`, `blur`, `durationSeconds`) plus an enum (`fitMode: 'cover' | 'contain'`).
  - *Why*: Safe against malformed CSS values, easy to validate identically in client UI, Express server, and Firestore rules, and allows instant **Reset to Default** per slide.
  - *Alternatives Considered*: Storing raw CSS filter strings (rejected for security and validation fragility).
- **Decision 3: Live Admin Preview Mirrors Exact Hero Rendering**
  - *Chosen Approach*: Share a single slide rendering helper between the live Home hero and the Admin Panel's preview card.
  - *Why*: Guarantees what the admin sees while dragging sliders matches what visitors see pixel-for-pixel.

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

```text
┌─────────────────────────────────────────────────────────────────────┐
│                          Persistence Layer                          │
│   Express Server Store (validated JSON)  ◄──►  Firebase Firestore   │
│   • siteContent.heroLayout: 'framed' | 'full'                       │
│   • siteContent.heroSlides[]: bounded (max 12) adjusted slides      │
└───────────────────────────────┬─────────────────────────────────────┘
                                │
             Public Read        │        Authenticated Admin Save
             (Live Sync)        │        (Bearer Session + Bounds)
                                ▼
┌─────────────────────────────────────────────────────────────────────┐
│                         Shared Slide Renderer                       │
│   Computes safe clamped inline transform/filter/overlay values:     │
│   object-position · object-fit · scale · brightness · contrast ·    │
│   blur · dark gradient scrim opacity                                │
└────────────────┬────────────────────────────────┬───────────────────┘
                 │                                │
                 ▼                                ▼
┌─────────────────────────────────┐  ┌────────────────────────────────┐
│       Home Hero Slideshow       │  │   Admin Panel Slide Editor     │
│  • Framed Card / Full toggle    │  │  • Live Preview Frame          │
│  • Rotating timer per slide     │  │  • Crop X/Y, Zoom, Fit Mode    │
│  • Progress bars & captions     │  │  • Overlay, Bright, Contrast   │
│  • Touch/click slide switching  │  │  • Blur, Duration, Reorder     │
│  • Tactile primary/2nd buttons  │  │  • Reset Adjustments & Upload  │
└─────────────────────────────────┘  └────────────────────────────────┘
```

- **Data Model & State**:
  - Extend `heroSlides` entries with optional numeric fields (defaulting safely when absent so older records remain 100% compatible): `posX` (`0–100`, default `50`), `posY` (`0–100`, default `32`), `zoom` (`1.0–2.5`, default `1.0`), `fitMode` (`'cover' | 'contain'`, default `'cover'`), `overlayOpacity` (`0–90`, default `35`), `brightness` (`50–150`, default `100`), `contrast` (`50–150`, default `100`), `blur` (`0–12`, default `0`).
  - Add `heroLayout` (`'framed' | 'full'`, default `'framed'`) to `siteContent`.
- **Interactive Component & State Mapping**:
  - Every slider updates React draft state instantly at 60fps for smooth live preview without spamming network writes.
  - Changes persist only when the admin clicks **Save All Changes**, sending validated JSON to the protected server endpoint and dual-writing to Firestore when connected.
  - Reset button restores a single slide's visual parameters to crisp defaults without removing its image, caption, or order.
- **Validation & Security**:
  - Server and Firestore security rules clamp/enforce allowed types, enum values, safe media URLs, and array size limits (`≤ 12` slides).
