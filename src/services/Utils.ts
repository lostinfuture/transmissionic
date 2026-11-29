import {
  isPlatform,
  modalController,
  alertController,
  popoverController,
  actionSheetController,
  menuController,
  toastController
} from '@ionic/vue';
import { UserSettings } from "./UserSettings";
import { Locale } from "./Locale";
import Autolinker from 'autolinker';
import Moment from "moment";
import { Emitter } from './Emitter';
import { createHistoryGuard } from './historyGuard';
import { TransmissionRPC } from "./TransmissionRPC";
import { formatByteCount, readByteUnits } from "./units";

declare global {
  interface Navigator
  {
    registerProtocolHandler : (scheme: string, url: string, title: string) => void;
    unregisterProtocolHandler : (scheme: string, url: string) => void;
  }
}

const ipToCountryList: Record<string,any> = {};

// The toast wrapper stretches to the viewport unless its box is set on the element.
function toastContentBox(): DOMRect | null {
  const modals = Array.from(document.querySelectorAll("ion-modal"));
  let scope: ParentNode = document;
  for (let i = modals.length - 1; i >= 0; i--) {
    const modal = modals[i];
    if (!(modal instanceof HTMLElement)) continue;
    if (modal.classList.contains("overlay-hidden")) continue;
    const bounds = modal.getBoundingClientRect();
    if (bounds.width < 80 || bounds.height < 80) continue;
    scope = modal;
    break;
  }
  const lists = Array.from(scope.querySelectorAll("ion-list"));
  for (const list of lists) {
    if (!(list instanceof HTMLElement)) continue;
    if (list.closest("ion-menu")) continue;
    const bounds = list.getBoundingClientRect();
    if (bounds.width >= 120 && bounds.height >= 24) return bounds;
  }
  return null;
}

function placeToast(toast: HTMLElement): void {
  const wrapper = toast.shadowRoot?.querySelector(".toast-wrapper");
  if (!(wrapper instanceof HTMLElement)) return;
  const box = toastContentBox();
  if (!box) return;
  const host = toast.getBoundingClientRect();
  const left = Math.max(0, Math.round(box.left - host.left));
  const width = Math.round(box.width);
  wrapper.style.setProperty("width", `${width}px`, "important");
  wrapper.style.setProperty("max-width", `${width}px`, "important");
  wrapper.style.setProperty("margin-left", "0px", "important");
  wrapper.style.setProperty("margin-right", "0px", "important");
  wrapper.style.setProperty("left", `${left}px`, "important");
  wrapper.style.setProperty("right", "auto", "important");
  wrapper.style.setProperty("inset-inline-start", `${left}px`, "important");
  wrapper.style.setProperty("inset-inline-end", "auto", "important");
}


const historyGuard = createHistoryGuard(() => {
  history.go(1);
});

export const Utils = {
  formatBytes(bytes: number, decimals = 2, speed = false): string|void{
    if(bytes===undefined||bytes<0) return;
    // Bits stays a display preference: 4.1.4 rates are bytes per second.
    if(speed && UserSettings.state.useBits){
      const k = 1000;
      const unit = Locale.units.bit + Locale.units.perSecond;
      const dm = decimals < 0 ? 0 : decimals;
      const sizes = ['', 'K', 'M', 'G', 'T', 'P', 'E', 'Z', 'Y'];
      if (bytes === 0) return '0 ' + unit;
      const val = bytes*8;
      const i = Math.floor(Math.log(val) / Math.log(k));
      return (val / Math.pow(k, i)).toLocaleString(UserSettings.getLanguage(), {maximumFractionDigits:dm}) + ' ' + sizes[i] + unit;
    }
    const units = TransmissionRPC.sessionArguments && TransmissionRPC.sessionArguments.units;
    return formatByteCount(
      bytes,
      readByteUnits(units, speed ? "speed" : "size"),
      decimals,
      UserSettings.getLanguage()
    );
  },

  getPercent(percentDone=0): string {
    return (percentDone*100).toLocaleString(UserSettings.getLanguage(), {maximumFractionDigits:2})+'%'
  },

  getRatio(ratio=0, decimal=3): string {
    return ratio.toLocaleString(UserSettings.getLanguage(), {maximumFractionDigits:decimal});
  },

  durationToString(seconds: number): string{
    if(seconds<0) return "∞";
    Moment.locale(UserSettings.getLanguage())
    const duration = Moment.duration(seconds)
    return duration.humanize();
  },

  secondsToDate(seconds: number, timeSince=false, hourOnly=false): string{
    if(seconds === 0) return Locale.never;
    Moment.locale(UserSettings.getLanguage())
    const data = Moment(seconds*1000);
    let result = data.format(hourOnly && data.isSame(Date.now(), 'day') ? 'LT' : 'L LT');
    if(timeSince){
      result += " (" + this.timeSince(seconds) + ")";
    }
    return result
  },

  timeSince(seconds: number): string{
    Moment.locale(UserSettings.getLanguage())
    const since = Moment.duration(Date.now()-seconds*1000);
    return Locale.formatString(Locale.ago,since.humanize()) as string;
  },

  autoLink(unsafe: string): string {
    return Autolinker.link(unsafe,{
      stripPrefix:false,
      stripTrailingSlash:false,
      sanitizeHtml:true
    })
  },

  async clipboardCopy(text: string): Promise<any> {
    if(navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.value = text;
    input.focus();
    input.select();
    const result = document.execCommand('copy');
    input.remove();
    if (!result) {
      throw Error('Failed to copy text.');
    }
  },

  async ipToCountry(ip: string): Promise<any>{
    const found = (ipToCountryList[ip]!=null);
    if(found && ipToCountryList[ip]!="loading"){
      return ipToCountryList[ip];
    }
    else if(!found) {
      ipToCountryList[ip] = "loading";
      ipToCountryList[ip] = await fetch(`https://api.country.is/${ip}`)
        .then(res => res.json())

      return ipToCountryList[ip];
    }
    
  },

  trackerDomain(host: string): Record<string,any>{
    const result: Record<string, any> = {};
    if (typeof host !== "string" || host.length === 0) return result;
    // Transmission's tracker host is often "name:port" with no scheme.
    const url = host.match(/^(\w+):\/\/([\w\d.-]+)(?::(\d+))?/);
    if (url) {
      return {
        protocol: url[1],
        domain: url[2],
        port: url[3] || 80
      };
    }
    const bare = host.match(/^([\w\d.-]+)(?::(\d+))?/);
    if (bare) {
      return {
        domain: bare[1],
        port: bare[2] || 80
      };
    }
    return result;
  },

  actionStatusResult(action: string, current: number, percentDone: number): number{
    // Predict what will be the status of a torrent after an action
    switch (action) {
      case "start":
      case "start-now":
        return (percentDone==1) ? 6 : 4;
      case "verify":
        return 2;
      case "stop":
        return 0;
      default:
        return current;
    }
  },

  getTorrentFilters(torrent: Record<string,any>): Array<number> {
    const filters = [0];
    if(torrent.activityDate*1000 > Date.now()-60000) { // active
      filters.push(1);
    }
    if(torrent.status == 4){ // downloading
      filters.push(2);
    }
    if(torrent.status == 6) { // seeding
      filters.push(3);
    }
    if(torrent.percentDone == 1) { // completed
      filters.push(4);
    }
    if(torrent.status == 0) { // stopped
      filters.push(5);
    }
    if(torrent.errorString != "") { // error
      filters.push(6);
    }
    if(torrent.status == 3 || torrent.status == 5) { // queued to download or seed
      filters.push(7);
    }
    if(torrent.status == 1 || torrent.status == 2) { // verifying
      filters.push(8);
    }
    return filters;
  },

  setTheme(theme: string): void {
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches || window.navigator.userAgent.includes('AndroidDarkMode');
    let dark: boolean;
    switch (theme) {
      case "light":
        dark=false;
        break;
      case "dark":
        dark=true;
        break;
      default:
        dark=prefersDark
        break;
    }
    document.body.classList.toggle('dark', dark);
  },

  async responseToast(result: string): Promise<void> {
    let text;
    switch (result) {
      case "success":
        text = Locale.success
        break;
      case "":
        text = Locale.error.error
        break;
      default:
        text = this.localizeError(result);
        break;
    }
    const toast = await toastController.create({
      message: text,
      duration: 2000,
      position: 'bottom'
    });
    const place = () => placeToast(toast);
    toast.addEventListener("ionToastWillPresent", place);
    toast.addEventListener("ionToastDidPresent", place);
    await toast.present();
    place();
  },

  localizeError(error: string): string{
    let result;
    let str = error ? error.toLowerCase() : "";
    const electronError = str.match(/net::[a-z_]+/)
    str = electronError ? electronError[0] : str;
    switch (str) {
      case "unable to reach host (timeout)":
      case "net::err_connection_timed_out":
        result = Locale.error.timeout;
        break;
      case "net::err_internet_disconnected":
      case "net::err_network_changed":
      case "net::err_address_unreachable":
        result = Locale.error.noInternetConnection;
        break;
      case "unable to reach host":
      case "net::err_connection_refused":
        result = Locale.error.hostUnreachable;
        break;
      case "unable to reach transmission daemon":
        result = Locale.error.daemonUnreachable;
        break;
      case "invalid token":
        result = Locale.error.invalidToken;
        break;
      case "authentication error":
        result = Locale.error.authenticationError;
        break;
      case "torrent not found":
        result = Locale.error.torrentNotFound;
        break;
      case "unregistered torrent":
        result = Locale.error.unregisteredTorrent;
        break;
      case "invalid argument":
        result = Locale.error.invalidArgument;
        break;
      case "http -1":
        result = Locale.error.requestAborted;
        break;
      case "connection failed":
        result = Locale.error.connectionFailed;
        break;
      case "could not connect to tracker":
        result = Locale.error.trackerConnectionError;
        break;
      case "no data found! ensure your drives are connected or use \"set location\". to re-download, remove the torrent and re-add it.":
        result = Locale.error.noDataFound;
        break;
      case "download directory path is not absolute":
        result = Locale.error.pathNotAbsolute;
        break;
      case "tracker did not respond":
        result = Locale.error.trackerDidNotRespond;
        break;
      case "not found":
        result = Locale.error.notFound;
        break;
      case "no response":
        result = Locale.error.noResponse;
        break;
      default:
        result = error;
        break;
    }
    if(result){
      const trackerError = result.match(/Tracker gave HTTP response code (\d+) \(([\w\s]+)\)/);
      if(trackerError){
        result = Locale.formatString(Locale.error.trackerResponseCode, trackerError[1], this.localizeError(trackerError[2])).toString();
      }
    }
    return result;
  },

  customScrollbar(el: unknown, shadowRoot=true, padding=true): void{
    if(el && isPlatform("desktop")){
      let content;
      if((el as any).$el){
        content = (el as any).$el as Element;
      }
      else{
        content = el as Element;
      }
      const styles = document.createElement('style');

      styles.textContent = `
      ::-webkit-scrollbar {
          width: 6px;
          height: 6px;
      }

      ::-webkit-scrollbar-track {
          background:transparent;
      }

      ::-webkit-scrollbar-thumb {
          background:rgba(127,127,127,.2);
          border-radius:3px;
      }

      ::-webkit-scrollbar-thumb:hover {
          background:rgba(127,127,127,.5);
      }
      `;

      if(padding){
          styles.textContent+= `
          ::-webkit-scrollbar-button:increment {
            height:var(--offset-bottom);
          }

          ::-webkit-scrollbar-button:decrement {
              height:var(--offset-top);
          }
          `;
      }
      
      if(shadowRoot && content.shadowRoot){
        content.shadowRoot.appendChild(styles);
      }
      else {
        content.appendChild(styles);
      }
    }
  },

  customDirectives(app: Record<string, any>): void {
    app.directive('longpress', {
      beforeMount(el: any, binding: any) {
        let pressTimer: any = null
        
        const handler = () => {
          binding.value(parseInt(el.getAttribute("attr-id")))
        }
    
        const start = (e: any) => {
            if (e.type === 'click' && e.button !== 0) {
                return;
            }
            if (pressTimer === null) {
                binding.value(); // Init fallback
                pressTimer = setTimeout(() => {
                    handler()
                }, 600)
            }
        }
    
        const cancel = () => {
            if (pressTimer !== null) {
                clearTimeout(pressTimer)
                pressTimer = null
            }
        }
    
        el.addEventListener("mousedown", start);
        el.addEventListener("touchstart", start, {passive: true});
        el.addEventListener("click", cancel);
        el.addEventListener("mouseout", cancel);
        el.addEventListener("mouseup", cancel);
        el.addEventListener("touchend", cancel);
        el.addEventListener("touchcancel", cancel);
        el.addEventListener("touchmove", cancel, {passive: true});
      }
    })
  },

  backButtonHandle(): void {
    Emitter.on('back', () => { this.popState() });

    if(!isPlatform('ios')) {
      window.addEventListener('popstate', (e: any) => {
        if (e.origin && e.origin !== window.location.origin)
          return;

        this.popState(e)
      });
    }
  },
  async popState(e: Event|null=null): Promise<void> {
    await historyGuard.run(async () => {
      const top = await this.getTop();
      if(!top.hasTop){
        return false;
      }
      e?.preventDefault();
      if(top.actionsheet){
        top.actionsheet.dismiss();
      }
      else if(top.popover){
        top.popover.dismiss();
      }
      else if(top.alert){
        top.alert.dismiss();
      }
      else if(top.modal){
        top.modal.dismiss();
      }
      else if(top.menu){
        menuController.close();
      }
      return true;
    });
  },
  pushState(): void {
    if (isPlatform('ios')) {
      return;
    }
    if (!window.history.state || !window.history.state.modal) {
      const modalState = { modal: true };
      history.pushState(modalState, "");
    }
  },
  async getTop(): Promise<Record<string,any>> {
    const menu = await menuController.isOpen();
    const modal = await modalController.getTop();
    const alert = await alertController.getTop();
    const popover = await popoverController.getTop();
    const actionsheet = await actionSheetController.getTop();
    return {
      menu,
      modal,
      alert,
      popover,
      actionsheet,
      hasTop:(menu || modal || alert || popover || actionsheet)
    }
  },
  async loadAppleTouchIcon(): Promise<void> {
    // Workaround to prevent authentication error on iOS, see https://trac.transmissionbt.com/ticket/5329
    const data: string = await fetch("./assets/icon/apple-touch-icon.png")
      .then(response => response.blob())
      .then(blob => new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onloadend = () => resolve(reader.result as string)
        reader.onerror = reject
        reader.readAsDataURL(blob)
      }))
    document.querySelector("link[title=ATI]")?.setAttribute("href",data);
  },
  registerMagnetLinkProtocol(): void {
    const href = window.location.href.replace(window.location.hash,"");
    if(UserSettings.state.openMagnetLinks){
      if(navigator.registerProtocolHandler){
        navigator.registerProtocolHandler("magnet", `${href}#%s`, "Transmissionic Magnet Handler" );
      }
    }
    else if(navigator.unregisterProtocolHandler){
      navigator.unregisterProtocolHandler("magnet", `${href}#%s`);
    }
  },
  downloadFile(content: string, filename: string, type: string) {
    const base64 = Buffer.from(content, 'utf-8').toString('base64');
    fetch(`data:${type};base64,${base64}`)
      .then(res => res.blob())
      .then(blob => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
      });
  }
}
