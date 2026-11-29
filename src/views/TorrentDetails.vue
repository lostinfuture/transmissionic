<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button defaultHref="#" text="" @click="modalClose()"></ion-back-button>
        </ion-buttons>
        <ion-title>{{privateState.details.name}}</ion-title>
        <ion-buttons slot="end">
          <ion-button 
            @click="switchTorrentState()"
            fill="clear" 
            :aria-label="privateState.details.status==0 ? Locale.actions.start : Locale.actions.stop">
            <ion-icon 
              slot="icon-only"
              :ios="privateState.details.status==0 ? playOutline : stopOutline"
              :md="privateState.details.status==0 ? playSharp : stopSharp">
            </ion-icon>
          </ion-button>
          <ion-button @click="saveDetails()" fill="clear" v-if="privateState.modified" aria-label="Save">
            <ion-icon slot="icon-only" :ios="saveOutline" :md="saveSharp"></ion-icon>
          </ion-button>
          <ion-button @click="torrentActions()" fill="clear" v-else aria-label="Actions">
            <ion-icon slot="icon-only" :ios="ellipsisVerticalOutline" :md="ellipsisVerticalSharp"></ion-icon>
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
      <ion-toolbar>
        <ion-segment ref="tabs" @ionChange="tabController.setTab($event.detail.value)" v-model="tabController.state.selectedTab" scrollable>
          <ion-segment-button :value="0" id="tab1">
            <ion-label>{{ Locale.general }}</ion-label>
          </ion-segment-button>
          <ion-segment-button :value="1" id="tab2">
            <ion-label>{{ Locale.options }}</ion-label>
          </ion-segment-button>
          <ion-segment-button :value="2" id="tab3">
            <ion-label>{{ Locale.files }}</ion-label>
          </ion-segment-button>
          <ion-segment-button :value="3" id="tab4">
            <ion-label>{{ LocaleController.getForm("tracker","other") }}</ion-label>
          </ion-segment-button>
          <ion-segment-button :value="4" id="tab5">
            <ion-label>{{ LocaleController.getForm("peer","other") }}</ion-label>
          </ion-segment-button>
        </ion-segment>
      </ion-toolbar>
    </ion-header>

    <ConnectionStatus
      v-if="privateState.connectionStatus.loading || privateState.connectionStatus.error!=''"
      v-on:retry="loadDetails()">
    </ConnectionStatus>

    <div class="tab-views" v-show="!privateState.connectionStatus.loading && privateState.connectionStatus.error==''">
      <div class="tab-pane" role="tabpanel" aria-labelledby="tab1" :aria-hidden="tabController.state.selectedTab!=0">
        <Infos v-if="tabController.isVisible(0)"></Infos>
      </div>
      <div class="tab-pane" role="tabpanel" aria-labelledby="tab2" :aria-hidden="tabController.state.selectedTab!=1">
        <Options v-if="tabController.isVisible(1)"></Options>
      </div>
      <div class="tab-pane" role="tabpanel" aria-labelledby="tab3" :aria-hidden="tabController.state.selectedTab!=2">
        <Files v-if="tabController.isVisible(2)" v-on:changeDirectory="changeDirectory"></Files>
      </div>
      <div class="tab-pane" role="tabpanel" aria-labelledby="tab4" :aria-hidden="tabController.state.selectedTab!=3">
        <Trackers v-if="tabController.isVisible(3)"></Trackers>
      </div>
      <div class="tab-pane" role="tabpanel" aria-labelledby="tab5" :aria-hidden="tabController.state.selectedTab!=4">
        <Peers v-if="tabController.isVisible(4)"></Peers>
      </div>
    </div>
  </ion-page>
</template>

<script lang="ts">
import { defineComponent, computed, inject} from 'vue';
import { 
  modalController,
  loadingController,
  alertController,
  actionSheetController,
  createGesture,
  IonPage,
  IonHeader, 
  IonTitle, 
  IonToolbar,
  IonButtons,
  IonBackButton,
  IonSegment,
  IonSegmentButton,
  IonLabel,
  IonIcon,
  IonButton,
} from '@ionic/vue';
import {
  playOutline,
  stopOutline,
  playSharp,
  stopSharp,
  saveOutline,
  saveSharp,
  ellipsisVerticalOutline,
  ellipsisVerticalSharp,
  add
} from 'ionicons/icons';
import { Locale } from "../services/Locale";
import { LocaleController } from "../services/LocaleController";
import { Utils } from "../services/Utils";
import { UserSettings } from "../services/UserSettings";
import LocationAlert from './components/LocationAlert.vue';
import ConnectionStatus from './components/ConnectionStatus.vue';
import Infos from './components/Infos.vue';
import Options from './components/Options.vue';
import Files from './components/Files.vue';
import Trackers from './components/Trackers.vue';
import Peers from './components/Peers.vue';
import TabController from '../services/TabController';
import { TransmissionRPC } from '../services/TransmissionRPC';

import { Emitter } from "../services/Emitter";
import {
  allowsBackSwipe,
  backSwipeShouldClose,
  backSwipeStartsAtEdge,
} from "../services/backSwipe";
import { torrentMenuEnter, torrentMenuLeave } from "../services/torrentMenu";
import * as _ from 'lodash';

const backSwipes = new WeakMap<object, { destroy: () => void }>();

export default defineComponent({
  name: 'TorrentDetails',
  props: ['id','name'],
  components: { 
    ConnectionStatus,
    Infos,
    Options,
    Files,
    Trackers,
    Peers,
    IonPage,
    IonHeader, 
    IonTitle, 
    IonToolbar,
    IonButtons,
    IonBackButton,
    IonSegment,
    IonSegmentButton,
    IonLabel,
    IonIcon,
    IonButton,
  },
  data() {
    return {
      sharedState: UserSettings.state,
      privateState: {
        details: {} as Record<string,any>,
        newOptions: {} as Record<string,any>,
        modified:false,
        connectionStatus: {} as Record<string,any>,
        refreshInterval: null as any,
        released: false,
        unmountListener: null as null | (() => void),
        currentDirectory:"",
        optionKeys:[
          "downloadLimit",
          "downloadLimited",
          "uploadLimit",
          "uploadLimited",
          "seedRatioMode",
          "seedRatioLimit",
          "seedIdleMode",
          "seedIdleLimit",
          "peer-limit",
          "bandwidthPriority"
        ]
      }
    }
  },
  provide() {
    return {
      id:  computed(() => this.id),
      details:  computed(() => this.privateState.details),
      newOptions:  computed(() => this.privateState.newOptions),
      fileStats:  computed(() => this.privateState.newOptions.fileStats),
      currentDirectory:  computed(() => this.privateState.currentDirectory),
    } 
  },
  watch: {
    'privateState.newOptions': {
      handler: function (){
        this.privateState.modified=!_.isEqual(this.optionList(this.privateState.details), this.optionList(this.privateState.newOptions))
      },
      deep: true
    }
  },
  setup() {
    Utils.pushState()

    const tabController = new TabController();

    return { 
      Locale,
      LocaleController,
      Utils,
      tabController,
      playOutline,
      stopOutline,
      playSharp,
      stopSharp,
      saveOutline,
      saveSharp,
      ellipsisVerticalOutline,
      ellipsisVerticalSharp,
      add
    }
  },
  created() {
    this.privateState.connectionStatus = inject('connectionStatus') as Record<string,any>;

    this.privateState.details.name=this.name;

    this.loadDetails();
    this.privateState.refreshInterval = setInterval(() => {
      if(!this.privateState.connectionStatus.loading && this.privateState.connectionStatus.error=="") { 
        this.loadDetails(true);
      }
    },this.sharedState.refreshInterval*1000);
  },
  mounted() {
    Utils.customScrollbar(this.$refs.tabs, false, false);

    this.tabController.init(this.$refs.tabs);

    const release = () => this.releaseDetails();
    this.privateState.unmountListener = release;
    Emitter.on("unmount-torrent-details", release);
    Emitter.emit("swipe-enabled", false);
    this.bindBackSwipe();
  },
  beforeUnmount() {
    this.releaseDetails();
  },
  methods: {
    releaseDetails() {
      if(this.privateState.released) return;
      this.privateState.released = true;
      if(this.privateState.unmountListener){
        Emitter.off("unmount-torrent-details", this.privateState.unmountListener);
        this.privateState.unmountListener = null;
      }
      if(this.privateState.refreshInterval){
        clearInterval(this.privateState.refreshInterval);
        this.privateState.refreshInterval = null;
      }
      this.tabController.destroy();
      const swipe = backSwipes.get(this);
      if(swipe){
        swipe.destroy();
        backSwipes.delete(this);
      }
      Emitter.emit("swipe-enabled", true);
    },
    bindBackSwipe() {
      const el = this.$el as HTMLElement;
      if(!el || backSwipes.has(this)) return;
      let sheet: HTMLElement | null = null;
      let sheetTransform = "";
      const gesture = createGesture({
        el,
        gestureName: "torrent-back",
        direction: "x",
        threshold: 12,
        canStart: (detail) => {
          const coarse = window.matchMedia("(pointer: coarse)").matches;
          if(!allowsBackSwipe(window.innerWidth, coarse)) return false;
          if(this.overlayIsOpen()) return false;
          const origin = el.getBoundingClientRect().left;
          return backSwipeStartsAtEdge(detail.startX - origin, el.getBoundingClientRect().width);
        },
        onStart: () => {
          sheet = el.closest("ion-modal") as HTMLElement | null;
          if(!sheet){
            const open = document.querySelectorAll("ion-modal");
            sheet = open.length ? open[open.length - 1] as HTMLElement : null;
          }
          sheetTransform = sheet ? sheet.style.transform : "";
        },
        onMove: (detail) => {
          if(!sheet || detail.deltaX <= 0) return;
          sheet.style.transform = `translate3d(${detail.deltaX}px, 0, 0)`;
        },
        onEnd: (detail) => {
          const width = el.getBoundingClientRect().width;
          const close = backSwipeShouldClose(detail.deltaX, detail.deltaY, width);
          if(sheet && !close){
            const moving = sheet;
            moving.style.transition = "transform 160ms ease-out";
            const done = () => {
              moving.style.transition = "";
              moving.removeEventListener("transitionend", done);
            };
            moving.addEventListener("transitionend", done);
          }
          if(sheet) sheet.style.transform = sheetTransform;
          if(close) this.modalClose();
        },
      });
      gesture.enable(true);
      backSwipes.set(this, gesture);
    },
    overlayIsOpen() {
      const overlays = document.querySelectorAll("ion-action-sheet, ion-alert, ion-popover, ion-loading");
      for(const overlay of overlays){
        if(!overlay.classList.contains("overlay-hidden")) return true;
      }
      return false;
    },
    addTracker() {
      Emitter.emit("add-tracker");
    },
    async loadDetails(refresh=false) {
      if(!refresh){
        this.privateState.connectionStatus.error="";
        this.privateState.connectionStatus.loading=true;
      }
      await TransmissionRPC.getTorrentDetails(this.id)
        .then((response) => {
          this.privateState.connectionStatus.error="";
          this.privateState.connectionStatus.connected=true;
          this.privateState.details = response
        })
        .catch((error) => {
          if(error.message){
            this.privateState.connectionStatus.connected=false;
            this.privateState.connectionStatus.error=error.message;
          }
        })

      if(UserSettings.state.useBits){
        // Bytes to bits
        this.privateState.details.downloadLimit = this.privateState.details.downloadLimit*8;
        this.privateState.details.uploadLimit = this.privateState.details.uploadLimit*8;
      }

      if(!this.privateState.modified){
        this.privateState.newOptions = _.cloneDeep(this.privateState.details);
      }
      
      this.privateState.connectionStatus.loading=false;
      this.$nextTick(() => {
        this.tabController.layout();
      });
    },
    optionList(details: Record<string,any>): Record<string,any> {
      // Return torrent options only
      const result = _.pickBy(details, (value, key) => this.privateState.optionKeys.includes(key));
      result.fileStats = _.map(details.fileStats, (f) => {
        return {
          priority:f.priority,
          wanted:f.wanted
        }
      });
      return result;
    },
    async saveDetails() {
      const loading = await loadingController.create({});
      await loading.present();
      
      const args: Record<string,any>={};
      
      this.privateState.optionKeys.forEach((key) => {
        args[key]=this.privateState.newOptions[key];
      });

      if(UserSettings.state.useBits){
        // Bits to bytes
        args.downloadLimit = Math.round(args.downloadLimit/8);
        args.uploadLimit = Math.round(args.uploadLimit/8);
      }

      const wanted=[];
      const unwanted=[];
      const priorityHigh=[];
      const priorityLow=[];
      const priorityNormal=[];

      for(const file in this.privateState.newOptions.fileStats){
        const id = parseInt(file);

        if(this.privateState.newOptions.fileStats[file].wanted){
          wanted.push(id);
        }
        else {
          unwanted.push(id);
        }

        switch (this.privateState.newOptions.fileStats[file].priority) {
          case 1:
            priorityHigh.push(id);
            break;
          case -1:
            priorityLow.push(id);
            break;
          default:
            priorityNormal.push(id);
            break;
        }
      }

      if(wanted.length>0){
        args["files-wanted"]=wanted;
      }
      if(unwanted.length>0){
        args["files-unwanted"]=unwanted;
      }
      if(priorityHigh.length>0){
        args["priority-high"]=priorityHigh;
      }
      if(priorityLow.length>0){
        args["priority-low"]=priorityLow;
      }
      if(priorityNormal.length>0){
        args["priority-normal"]=priorityNormal;
      }

      await TransmissionRPC.torrentAction("set",this.id,args)
        .then((response) => {
          Utils.responseToast(response.result)
          this.privateState.modified=false;
        })
        .catch((error) => {
          Utils.responseToast(error.message);
        })

      loading.dismiss();
    },
    async torrentActions() {
      let buttons = [
        {
          text: Locale.formatString(Locale.actions.startNow).toString(),
          handler: () => this.torrentAction("start-now",this.id)
        },
        {
          text: Locale.actions.setLocation,
          handler: async () => {
            actionSheetController.dismiss();
            this.setLocation()
          }
        },
        {
          text: Locale.actions.copyMagnet,
          handler: () => this.copyMagnet()
        },
        {
          text: Locale.actions.reannounce,
          handler: () => this.torrentAction("reannounce",this.id)
        },
        {
          text: Locale.actions.verify,
          handler: () => this.torrentAction("verify",this.id)
        },
        {
          text: Locale.actions.remove,
          role: 'destructive',
          handler: async()  => {
            actionSheetController.dismiss();
            this.removeTorrents();
          },
        },
        {
          text: Locale.actions.cancel,
          role: 'cancel'
        },
      ]

      const actionSheet = await actionSheetController
        .create({
          buttons: buttons,
          cssClass: "torrent-menu",
          enterAnimation: torrentMenuEnter,
          leaveAnimation: torrentMenuLeave,
        });
      return actionSheet.present();
    },
    copyMagnet() {
      Utils.clipboardCopy(this.privateState.details.magnetLink)
        .then(() => {
          Utils.responseToast("success");
        }).catch((error) => {
          Utils.responseToast(error)
        })
    },
    torrentAction(action: string, torrentIds: Array<number>){
      TransmissionRPC.torrentAction(action,torrentIds)
        .then((response) => {
          Utils.responseToast(response.result)
          this.privateState.details.status=Utils.actionStatusResult(action,this.privateState.details.status,this.privateState.details.percentDone);
        })
        .catch((error) => {
          Utils.responseToast(error.message);
        })
    },
    async removeTorrents(){
      const alert = await alertController
        .create({
          header: Locale.prompt.confirmation,
          message: Locale.formatString(Locale.prompt.remove,`"${this.privateState.details.name}"`) as string,
          inputs: [
            {
              name: 'deleteData',
              value: 'deleteData',
              label: Locale.prompt.deleteData,
              type: 'checkbox',
            },
          ],
          buttons: [
            {
              text: Locale.actions.cancel,
              role: 'cancel'
            },
            {
              text: Locale.prompt.confirm,
              handler: async (data) => {
                TransmissionRPC.torrentAction("remove",[this.id],{'delete-local-data':data.includes("deleteData")})
                  .then(async (response) => {
                    Utils.responseToast(response.result);
                    this.modalClose();
                  })
                  .catch((error) => {
                    Utils.responseToast(error.message);
                  })
              },
            },
          ],
        });
      return alert.present();
    },
    async setLocation() {
      const modal = await modalController
        .create({
          component: LocationAlert,
          cssClass:"location-alert",
          componentProps: {
            value:this.privateState.details.downloadDir,
          }
        })
      modal.onDidDismiss()
        .then((result) => {
          if(result.data){
            TransmissionRPC.torrentAction("set-location",[this.id],result.data)
              .then(async (response) => {
                Utils.responseToast(response.result);
                this.privateState.details.downloadDir=result.data.location;
              })
              .catch((error) => {
                Utils.responseToast(error.message);
              })
          }
        })
      return modal.present();
    },
    changeDirectory(directory: string) {
      this.privateState.currentDirectory=directory;
    },
    modalClose() {
      modalController.dismiss();
    },
    switchTorrentState() {
      Emitter.emit('switch', this.id)
      this.privateState.details.status = this.privateState.details.status==0 ? 6 : 0
    }
  }
});
</script>