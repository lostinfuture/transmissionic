// The torrent action menu is a centred card. Ionic's own sheet animation
// slides that card up from the bottom, so these builders only fade it.
import { createAnimation } from "@ionic/vue";

function overlayFade(baseEl: HTMLElement, opening: boolean) {
  const animation = createAnimation()
    .addElement(baseEl)
    .easing("cubic-bezier(.36,.66,.04,1)")
    .duration(opening ? 180 : 140);
  const parts = [];
  const backdrop = baseEl.querySelector("ion-backdrop");
  if (backdrop) {
    parts.push(
      createAnimation()
        .addElement(backdrop)
        .fromTo(
          "opacity",
          opening ? "0.01" : "var(--backdrop-opacity)",
          opening ? "var(--backdrop-opacity)" : "0"
        )
    );
  }
  const wrapper = baseEl.querySelector(".action-sheet-wrapper");
  if (wrapper) {
    parts.push(
      createAnimation()
        .addElement(wrapper)
        .beforeStyles({ transform: "none" })
        .afterStyles({ transform: "none" })
        .fromTo("opacity", opening ? "0.01" : "1", opening ? "1" : "0")
    );
  }
  return parts.length > 0 ? animation.addAnimation(parts) : animation;
}

export function torrentMenuEnter(baseEl: HTMLElement) {
  return overlayFade(baseEl, true);
}

export function torrentMenuLeave(baseEl: HTMLElement) {
  return overlayFade(baseEl, false);
}
