# Test plan: every rendering element, used like a person would

## How the tests run

**Real Chrome, real extension, real time.** Chrome loads the extension through its debugging
protocol, and a live screen recording (~60 fps) captures every frame while input plays.

**Input that moves like a hand, not a robot**
- Mouse paths follow gentle curves with a little wobble (±1–2 px), speed up and slow down,
  sometimes overshoot and correct, and pause before letting go.
- Three speeds for every gesture: **careful** (slow), **normal**, **careless** (fast, flicky).
- Some releases happen mid-motion (a flick), some after a still pause.
- The same gestures run again as **touch** (finger) input, not just mouse.
- Mistakes on purpose: double presses, letting go off the book, pressing while something is still moving,
  mashing keys, grabbing slightly off-target.

**Where:** laptop 1440×900 @2x, desktop 1920×1080 @1x, small window 1024×700, phone 390×844 touch.

**What every test records**
1. **Motion:** a contact sheet of the gesture, plus frame timing (any frame over 33 ms is flagged as a hitch).
2. **Render:** close-up crops at the moment that matters (mid-fold, landing, settled).
3. **Context:** before vs after diff of the rest of the screen. Anything that changed outside the element
   being used is flagged (things jumping, flashing, leftovers).
4. **State:** which spread is showing, what's saved, console errors. After key steps: reload and confirm it stuck.

**Pass** = smooth (no hitches), looks physical (no hard edges, seams, gray shapes, flicker),
nothing else on the page reacts, and the result is saved correctly.

---

## Scene

| Element | Human action | Watch (motion) | Look (render) | Rest of page | Pass |
|---|---|---|---|---|---|
| Walnut desk | Resize window from big to small and back; zoom 90–125% | Nothing should shimmer or crawl while resizing | Grain runs left to right, no visible tile seams | Book stays centred | No seams, no blur at 2x |
| Room light | Same | — | Glow upper left, darker lower right, no banding stripes | — | Smooth gradient |
| Book shadow | Open/close the book, turn pages | Shadow follows each board as it moves | Tight contact shadow + soft spread, both to lower right | Shadow never detaches or doubles | Grounded at every frame |

## The book

| Element | Human action | Watch | Look | Rest of page | Pass |
|---|---|---|---|---|---|
| Cover cloth + foil title | Look closed; open slowly; close from the back | Cover swings stiffly, no wobble | Weave visible, worn edges, matte title, no pixelation at 2x | Book slides to centre smoothly as it opens | No jump when the slide ends |
| Endpapers | Open the cover | — | Even yellow, grain, no dots | — | Clean |
| Page block thickness | Turn from first page to last, then riffle back | Edges thin on one side, thicken on the other, gradually | Striped edge, no gaps between block and page | No jump at the end of each turn | Thickness changes continuously |
| Paper grain + dot grid | Inspect several spreads at 1x and 2x; turn pages | Dots stay put relative to paper during turns | Dots irregular but even, grain matches on both pages | — | No moiré, no grid swimming |
| Gutter shading | Every spread | — | Soft darkening into the spine on both pages | Matches during and after turns | No hard line at the spine |

## Page turning

| Element | Human action | Watch | Look | Rest of page | Pass |
|---|---|---|---|---|---|
| Whole-page turn (keys) | Arrow right ×1; then ×6 mashed; then left ×6 | Lift, bend, swing, settle; queued turns riffle faster | No strip seams, no flicker on the turning page | Next page shown underneath, no flash of the wrong page | Every press counted; lands on the right spread |
| Whole-page turn (drag) | Drag middle of page: slow full drag, half drag + let go, quick flick, drag then reverse direction | Page follows the hand, bend lags then catches up | Smooth curve, lighting changes across strips | Shadow on the page below grows/shrinks with lift | Half drag falls back, flick completes |
| Turning-page lighting + shadow | Slow drag, pause at ~45°, ~90°, ~135° | — | Lit side brighter, shadow under the page softens with height | No dark band left after landing | Matches light from upper left |
| Cover turn | Open/close front and back covers by key, tap and drag | Stiff, slightly slower than paper | No bend, cloth on outside, endpaper inside | Book slides centre; empty side of desk is clean | No pop at the end |
| Corner curl | Pinch each corner (4 corners × 3 speeds); peek and let go; pull to turn; pull then back off; fast flick from a corner | Crease follows the finger; peek springs back; full pull sweeps to the spine | Flap shows the back of the page, next page in the triangle, crease shadow, no hard gray edges | Stickers on that page ride along on the flap and under page | Never pokes outside the book; no jump at hand-off |
| Riffle | Drag down the right edge slow and fast; drag down the left edge; riffle to the last page | Pages fan past, faster with faster drags | Each fast turn still bends cleanly | Stops before the covers | Lands on the expected spread |
| Mixed input | Corner-grab during a key turn; tap while a riffle is running; drag on a sticker near a corner | — | — | Nothing turns by accident | Only the intended action happens |

## Stickers

| Element | Human action | Watch | Look | Rest of page | Pass |
|---|---|---|---|---|---|
| Die-cut capture | Cut out: a photo, a logo on a busy background, text, a tiny icon, a huge image, a see-through PNG | Lasso follows the hand, fly-off is smooth | Cream rim even all round, no leftover background, no jagged fringe | Page you cut from is restored exactly (no overlay left behind) | Sticker lands on the right sheet |
| Sticker sheet + tabs | Open/close sheet; add 6 sheets; rename (long name, emoji, empty); switch quickly | Slides smoothly, notebook slides over in sync | Tabs readable, long names truncate, colours cycle | Notebook pages never get clicked through the sheet | Typing a name never turns pages |
| Peel off the sheet | Press and hold; press and let go; press and pull slowly; quick yank | Edge curls first, then lifts and grows to page size | Fold starts at the real edge, cream back, no gray shapes | Sheet shows faint ghost where it was | Early release settles back |
| Carry + press | Carry across both pages; drop on left page, right page, gutter, page edge, desk, sheet | Follows the hand with a lifted shadow and curled edge | Press squash + sheen across the sticker shape only | Dropped off the book = springs back | Saved where dropped |
| Placed sticker + rest lift | Place 20 stickers, overlapping; turn away and back; reload | — | Subtle lifted corner, layered shadows, no halos | Turning pages carry stickers on the bend | All 20 come back after reload |
| Peel off a page | Grab near edge: let go early; pull to free; move to other page; drop on sheet; drop on desk | Edge peels, settles back with a press, or comes free | Clean fold on irregular shapes (ears, rings, two-part stickers) | Neighbouring stickers don't move | Moves and saves correctly |
| Select, rotate, resize | Click; rotate with shift snapping; resize tiny and huge; delete key; × button | Handles track the hand with no lag | Handles crisp, outline follows rotation | Click on empty paper only deselects | Values saved; delete returns it to the sheet |
| See-through areas | Click between a sticker's parts; grab a page corner right next to a sticker | — | — | The press reaches the paper (turns, corner curl) | Sticker doesn't move |

## Shared engine

| Element | Test | Pass |
|---|---|---|
| Fold engine | Run every corner and sticker fold at 1000 random pull points, including extreme ones | No missing flaps, no folds outside the paper, no page corner stretched past the spine |

---

## Stress and endurance
- 200 page turns in a row mixing keys, drags, corners and riffles: frame timing must not degrade.
- 50 stickers on one spread: turning that page must stay smooth.
- Rapid window resizing during a turn.
- Close the tab mid-turn, reopen: nothing half-saved.

## What you get back
- A short report per section: pass / fail, with the frame sheet and close-ups for anything that fails.
- A list of fixes, ranked by how visible they are.
