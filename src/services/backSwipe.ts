// Drag from the left side of the torrent screen toward the right.
// That is the same back gesture as the arrow in the top left.
// A vertical drag still scrolls.

export const BACK_SWIPE_MIN_EDGE_PX = 32;
export const BACK_SWIPE_MAX_EDGE_PX = 72;

export function allowsBackSwipe(viewportWidth: number, coarsePointer: boolean): boolean {
  if (coarsePointer) return true;
  return Number.isFinite(viewportWidth) && viewportWidth > 0 && viewportWidth < 768;
}

export function backSwipeEdgePx(screenWidth: number): number {
  const width = Number.isFinite(screenWidth) && screenWidth > 0 ? screenWidth : 390;
  return Math.min(BACK_SWIPE_MAX_EDGE_PX, Math.max(BACK_SWIPE_MIN_EDGE_PX, Math.round(width * 0.18)));
}

export function backSwipeStartsAtEdge(localX: number, screenWidth: number): boolean {
  return localX >= 0 && localX <= backSwipeEdgePx(screenWidth);
}

export function backSwipeShouldClose(deltaX: number, deltaY: number, screenWidth: number): boolean {
  if (deltaX <= 0) return false;
  if (Math.abs(deltaY) > deltaX) return false;
  const width = Number.isFinite(screenWidth) && screenWidth > 0 ? screenWidth : 390;
  const need = Math.min(120, Math.max(64, Math.round(width * 0.22)));
  return deltaX >= need;
}
