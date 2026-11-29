// Every action menu is the same centred card. Ionic's own sheet animation
// slides that card up from the bottom, so these builders only fade it.
// The caption sits on the left and a close icon on the right. A Cancel row
// is omitted: the icon and a tap outside the card both dismiss it.
import { actionSheetController, createAnimation } from "@ionic/vue";

type MenuButton = {
  text?: string;
  role?: string;
  handler?: () => boolean | void | Promise<boolean | void>;
};

type MenuSheet = HTMLElement & {
  dismiss: (data?: unknown, role?: string) => Promise<boolean>;
};

const CLOSE_PATH =
  "M400 145.49 366.51 112 256 222.51 145.49 112 112 145.49 222.51 256 112 366.51 145.49 400 256 289.49 366.51 400 400 366.51 289.49 256 400 145.49z";

export async function openMenu(options: { header: string; buttons: MenuButton[] }) {
  const header = options.header || "";
  const buttons = options.buttons
    .filter((button) => button.role !== "cancel")
    .map((button) => ({
      text: button.text,
      role: button.role || undefined,
      handler: button.handler,
    }));
  const sheet = await actionSheetController.create({
    header: header || undefined,
    buttons,
    cssClass: "torrent-menu",
    enterAnimation: torrentMenuEnter,
    leaveAnimation: torrentMenuLeave,
  });
  const paint = () => mountMenuCaption(sheet, header);
  paint();
  sheet.addEventListener("ionActionSheetWillPresent", paint);
  sheet.addEventListener("ionActionSheetDidPresent", paint);
  return sheet.present();
}

function mountMenuCaption(sheet: MenuSheet, header: string) {
  const container = sheet.querySelector(".action-sheet-container");
  if (!container || container.querySelector(".torrent-menu-bar")) return;

  const label = document.createElement("span");
  label.className = "torrent-menu-caption";
  label.textContent = header;
  if (header) {
    label.id = `${sheet.id || "torrent-menu"}-caption`;
    sheet.setAttribute("aria-labelledby", label.id);
  }

  const close = document.createElement("button");
  close.type = "button";
  close.className = "torrent-menu-close";
  close.setAttribute("aria-label", "Close");
  close.append(closeIcon());
  close.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    void sheet.dismiss();
  });

  const bar = document.createElement("div");
  bar.className = "torrent-menu-bar";
  bar.append(label, close);
  container.prepend(bar);
  sheet.classList.add("torrent-menu-ready");
}

function closeIcon(): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 512 512");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("fill", "currentColor");
  path.setAttribute("d", CLOSE_PATH);
  svg.append(path);
  return svg;
}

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
