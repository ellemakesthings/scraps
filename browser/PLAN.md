# Tactile plan

Goal: every interaction should feel like handling paper, not clicking UI.
Each feature ends the same way: I run it live in Chrome (real-time recording, frame-by-frame check),
re-run the QA scripts so nothing that already works breaks, fix what looks off, then you try it.

## Done
- **Phase 0 · Groundwork:** fold engine (`fold.js`), touch router (corner.js), page-local placed items.
- **Phase 1 · Corner turning + riffle:** corner curl, peek, pull to turn, riffle the outer edge.
- **Phase 2 · Peel and press stickers:** curl off the sheet, carry, press with sheen, peel off a page.
- **QA pass (2026-11-15):** six testers, 25 fixes, all re-verified.

## Shared groundwork for the next five (small, first)
- **Page items get a type.** Today the `placed` store only holds stickers. It becomes `items`
  (DB v4, auto-migrated): `{id, face, type: sticker | tape | ink | stamp, z, ...type data}`.
  Each type has a renderer for the live page (full) and a light renderer for turning strips
  (one image, no filters), the same split stickers already use.
- **Ink and tape bake to an image per page.** Pen strokes and stamps are drawn into one transparent
  canvas per page (saved as a PNG data URL with the page), so a page with 300 strokes still
  turns like an empty one.
- **Desk objects.** A small layer for things lying on the desk beside the book (tape roll, pen, stamp,
  ink pad): each has a home spot, follows the hand when picked up, glides home when let go.
  The touch router gains one rule: a press on a desk object goes to the object.

---

## 1 · Paper sounds that follow your hand (small to medium)
**What you feel**
- A slow page drag rustles softly; a fast flick is a bright snap; a riffle purrs as pages fan past.
- Peel a sticker: a little tacky *tk*. Press it down: a soft thud. Drop it on the desk: a light tap.
- Corner peek: a quiet crinkle. Cover: a heavier, duller board sound.

**How it works**
- A Web Audio engine (no library). Each sound is a short clip; playback rate and volume come from
  how fast your hand or the page is moving at that moment (the page already tracks its own speed for the bend).
- Continuous sounds (drag rustle, riffle) are looping grain that fades in and out with speed,
  so a held page goes quiet and moving it brings the rustle back.
- Every play gets a small random pitch and level shift so no two turns sound identical.
- Audio starts only after your first touch (browsers require it); a small mute toggle sits on the desk,
  remembered per browser.

**Where the sounds come from (your call)**
- **Your own recordings (most honest):** I list ~12 takes (page turn slow/fast, riffle, peel, press,
  tape pull, tape rip, pen scratch, stamp, board close). Record on your phone, drop them in a folder,
  I trim, level and loop them with ffmpeg.
- **ElevenLabs sound effects:** I quote the credit cost first (roughly 12 effects x a few variations), then generate.

**Done when:** sound follows motion with no lag or clicks, nothing plays twice on one action,
mute works, and 200 mixed turns don't pile up audio nodes.

---

## 2 · Washi tape torn from a roll (medium)
**What you feel**
- A tape roll lies on the desk. Grab its free end and pull: tape unrolls along your drag across the page,
  the roll turns as it feeds out.
- Let go: it tears with a ragged edge, a little different every time. Slow release = clean tear,
  yank = longer fibrous rip.
- Tape is see-through with a fine crinkle, so stickers and dots show under it. It can hold a sticker down,
  run across the gutter onto both pages, or hang off the page edge.
- Tap the roll to change colour (tomato, sunshine, crayon blue, kraft, plus a striped and a dotted roll).
- Peel tape like a sticker: grab an end, it lifts (fold engine), pull it free or drop it back.

**How it works**
- Tape = a strip (start point, angle, length, width, roll pattern, tear seeds for both ends).
  Rendered as a patterned div with a mask for the torn ends (generated from the seeds, so a reload
  draws the same tear).
- Multiply blend + a subtle highlight so it reads as thin plastic-paper, not a coloured box.
- Crossing the gutter: stored as two items (one per page) cut at the spine, so each page turns with its half.

**Done when:** tape tracks the drag at 60fps, tears look torn not cut, overlaps stickers correctly,
survives reload, and turns with its page without seams at the gutter.

---

## 3 · A pen whose ink responds to speed (medium)
**What you feel**
- A pen lies on the desk. Pick it up, it follows your hand (nib under the pointer). Write on any page.
- Slow strokes are dark and wide; fast strokes thin and a little dry; a pause leaves a tiny pool of ink.
- Ink catches the paper grain (slight bleed), so it looks written, not drawn with a vector line.
- Put the pen down (drop on the desk or tap its spot): it rolls back home.
- Undo the last stroke with ⌘Z; a cap on the pen toggles a pencil (grey, grainy, no pooling).

**How it works**
- Pointer events with coalesced samples for smooth strokes at full rate; pressure used when the device
  reports it (Apple Pencil, some trackpads), speed otherwise.
- Strokes are smoothed (centripetal Catmull-Rom), drawn as overlapping stamps of a soft nib texture,
  then multiplied by the paper grain.
- Live drawing goes to an overlay canvas; on pen-up it merges into that page's ink image (shared groundwork),
  and the stroke points are kept too so undo can redraw.
- While the pen is in hand, page turns only happen from corners and arrow keys (so writing never flips a page).

**Done when:** no visible lag behind the nib, strokes match the hand at all three speeds,
a 300-stroke page turns at full speed, undo works, and ink saves and reloads exactly.

---

## 4 · A rubber stamp and an ink pad (small to medium)
**What you feel**
- A stamp and an ink pad on the desk. Pick up the stamp, tap it on the pad (it darkens), press it on the page.
- Every print is a little different: patchy where the press was light, heavier at the edge you leaned on,
  a slight doubled edge if you wiggled.
- Prints get fainter each time until you re-ink. Holding longer on the pad = more ink.
- Stamp faces: a few designs in the brand kit (a date stamp, "kept", a star, a small sun), and later
  any sticker can become a stamp (its silhouette).

**How it works**
- Each impression = the stamp design multiplied by a generated noise mask (speckle + uneven coverage),
  with ink amount, press time and pointer wobble feeding the mask. Seeded, so it redraws the same after reload.
- Bakes into the page's ink image (shared groundwork).
- Small press animation: the stamp squashes, lifts, leaves the print.

**Done when:** ten prints in a row look like ten real prints (none identical, fading believably),
re-inking works, prints save and turn with the page.

---

## 5 · A book that swells as you fill it (small to medium)
**What you feel**
- Pages with stickers and tape add a little thickness. The page block grows on the side holding the full pages.
- At full sections the page edges fan open slightly (a soft gap in the striped edge) so you can see
  where your full pages are from the side.
- A full book no longer closes perfectly flat: the front cover rests a few degrees open and the closed
  book casts a slightly taller shadow.
- Turning a heavy page is a touch slower and lands with a bit more weight.

**How it works**
- Each page gets a thickness from its items (sticker area x layers, tape counts double), capped so a
  book never gets silly.
- The page-block edge, stack depth (`--lt/--rt`) and the cover's resting angle read from those totals
  instead of a flat 1.1px per leaf; the edge gradient gets a gap where a heavy page sits.
- The turn duration and the bend spring get a small weight factor per page.

**Done when:** adding stickers visibly thickens the right place, the closed full book rests open a little,
nothing jumps when a page with items turns, and an empty book looks exactly like it does now.

---

## Order and size
| # | What | Size | Depends on |
|---|---|---|---|
| 0 | Shared groundwork (typed items, baked ink, desk objects) | small | |
| 1 | Sound | small to medium | your recordings or a credit OK |
| 2 | Washi tape | medium | 0 |
| 3 | Pen | medium | 0 |
| 4 | Stamp + ink pad | small to medium | 0, 3 (ink image) |
| 5 | Swelling book | small to medium | 0 |

Sound goes first so tape, pen and stamp get their sounds as they're built.
