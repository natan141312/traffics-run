// Swipe a row to the right to delete it, the way an RTL (Hebrew) iPhone list deletes.
// The decision is a pure function so it can be tested without a browser.

import { icons } from "./icons.js";

// One row that slides. The red tab with the arrow marks, before any touch, that it can be pulled right.
export const swipeRow = (i, inner) => `
    <li class="swipe" data-row="${i}"><span class="swipe-under" aria-hidden="true">${icons.close}מחיקה</span><div class="swipe-row">${inner}<span class="swipe-grip" aria-hidden="true">${icons.back}</span></div></li>`;

// A swipe deletes when the finger went right far enough and mostly sideways (not a scroll).
export function swipeDecision(dx, dy, width = 360) {
  const far = Math.max(80, width * 0.35);
  if (dx <= 0 || Math.abs(dx) < Math.abs(dy) * 1.5) return "stay";
  return dx >= far ? "delete" : "stay";
}

// The row follows the finger only to the right, and only once the move is clearly sideways.
export function dragOffset(dx, dy) {
  if (dx <= 0 || Math.abs(dx) < Math.abs(dy)) return 0;
  return dx;
}

export const withoutIndex = (list, i) => list.filter((_, n) => n !== Number(i));

// Wires one row: `row` moves, `onDelete` runs after a delete swipe. Returns true from `wasSwiped`
// right after a drag, so the row's own tap does not also open the search.
export function swipeToDelete(row, onDelete) {
  let start = null, moved = false;
  const shown = (on) => row.parentElement?.classList.toggle("open", on);
  const reset = () => { row.style.transform = ""; row.classList.remove("dragging"); shown(false); start = null; };
  row.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    start = { x: e.clientX, y: e.clientY, id: e.pointerId };
    moved = false;
  });
  row.addEventListener("pointermove", (e) => {
    if (!start || e.pointerId !== start.id) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y, off = dragOffset(dx, dy);
    if (off > 8) {
      if (!moved) { moved = true; row.classList.add("dragging"); shown(true); try { row.setPointerCapture(e.pointerId); } catch { /* older browsers */ } }
      row.style.transform = `translateX(${off}px)`;
    }
  });
  const end = (e) => {
    if (!start || e.pointerId !== start.id) return;
    const decision = moved ? swipeDecision(e.clientX - start.x, e.clientY - start.y, row.offsetWidth) : "stay";
    if (decision === "delete") {
      row.classList.remove("dragging");
      row.classList.add("leaving");
      row.style.transform = "translateX(100%)";
      start = null;
      setTimeout(onDelete, 180);
    } else reset();
  };
  row.addEventListener("pointerup", end);
  row.addEventListener("pointercancel", reset);
  // A drag is not a tap.
  row.addEventListener("click", (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
}
