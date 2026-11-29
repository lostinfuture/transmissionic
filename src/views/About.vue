<template>
  <ion-page>
    <ion-header :translucent="true">
      <ion-toolbar>
        <ion-title>{{ Locale.about.about }}</ion-title>
        <ion-buttons slot="end">
          <ion-button @click="modalClose()" fill="clear" aria-label="Close">
            <ion-icon slot="icon-only" :ios="closeOutline" :md="closeSharp"></ion-icon>
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content :fullscreen="true" class="ion-padding" ref="content">
      <div class="app-details">
        <img :src="iconSrc" alt="Logo">
        <h4>Transmissionic {{appVersion}}</h4>
        <p class="subtitle">Maintained fork of <a href="https://github.com/6c65726f79/Transmissionic" target="_blank" rel="noopener">6c65726f79/Transmissionic</a></p>
        <p class="copyright">Copyright (c) 2021 Transmissionic<br>Copyright (c) 2026 lostinfuture</p>
      </div>

      <ion-list>
        <ion-list-header>
          <ion-label>{{ Locale.about.about }}</ion-label>
        </ion-list-header>
        <ion-item>
          <div class="about-prose">
            <p>
              Web interface for Transmission built with Vue 3 and Ionic. Maintained fork. Adds Transmission 4.1+ JSON-RPC 2.0 support, plain-HTTP LAN compatibility, live transfer graphs, and a redesigned desktop and mobile layout.
            </p>
            <p>
              Repository:
              <a href="https://github.com/lostinfuture/transmissionic" target="_blank" rel="noopener">github.com/lostinfuture/transmissionic</a>
            </p>
          </div>
        </ion-item>
        <div class="ion-padding small">
          <ion-button size="default" @click="checkForUpdates()">{{ Locale.checkUpdates }}</ion-button>
          <span v-if="updateAvailable && downloadUrl" class="update-note">
            <strong>{{formatText(Locale.updateAvailable).before}}</strong>
            <a :href="downloadUrl" target="_blank" rel="noopener">{{newVersion}}</a>
            <strong>{{formatText(Locale.updateAvailable).after}}</strong>
          </span>
          <span v-else-if="updateStatus" class="update-note muted">{{ updateStatus }}</span>
        </div>
      </ion-list>
    </ion-content>
  </ion-page>
</template>

<script lang="ts">
import {
  modalController,
  IonContent,
  IonHeader,
  IonTitle,
  IonToolbar,
  IonButton,
  IonButtons,
  IonPage,
  IonIcon,
  IonList,
  IonListHeader,
  IonItem,
  IonLabel
} from '@ionic/vue';
import { closeOutline, closeSharp } from 'ionicons/icons';
import { defineComponent } from 'vue';
import { Locale } from "../services/Locale";
import { Utils } from "../services/Utils";

export default defineComponent({
  name: 'About',
  components: {
    IonContent,
    IonHeader,
    IonTitle,
    IonToolbar,
    IonButton,
    IonButtons,
    IonPage,
    IonIcon,
    IonList,
    IonListHeader,
    IonItem,
    IonLabel
  },
  data() {
    return {
      updateAvailable: false,
      newVersion: "",
      downloadUrl: "",
      updateStatus: ""
    }
  },
  setup() {
    Utils.pushState();

    return {
      Locale,
      Utils,
      closeOutline,
      closeSharp,
      iconSrc: "./assets/icon/favicon.png" // Force Vue.js to load relative path without transformAssetUrls
    }
  },
  mounted() {
    Utils.customScrollbar(this.$refs.content);
  },
  computed: {
    appVersion: function(): string {
      return `v${process.env.PACKAGE_VERSION||"1.0.0"}`;
    }
  },
  methods: {
    modalClose () {
      modalController.dismiss();
    },
    formatText(text: string) {
      const clean = Locale.formatString(text,"","") as string;
      const linkStart = text.indexOf("{0}");
      return {
        before:clean.substring(0,linkStart),
        after:clean.substring(linkStart)
      }
    },
    checkForUpdates() {
      fetch('https://api.github.com/repos/lostinfuture/transmissionic/releases/latest')
        .then(async (response) => {
          const result = await response.json();
          const tag = result.tag_name || result.name;
          if(!result.prerelease && tag){
            this.updateAvailable = this.isNewerVersion(this.appVersion, tag);
            this.newVersion = tag;
            this.downloadUrl = `https://github.com/lostinfuture/transmissionic/releases/tag/${tag}`;
            if (this.updateAvailable) {
              this.updateStatus = "";
              Utils.responseToast(Locale.formatString(Locale.updateAvailable, tag) as string);
            } else {
              this.updateStatus = `Up to date (${this.appVersion})`;
              Utils.responseToast(this.updateStatus);
            }
          }
        })
        .catch(() => {
          this.updateStatus = "";
          Utils.responseToast(Locale.error.error);
        });
    },
    isNewerVersion(current: string, latest: string) {
      if(current==latest) return false;
      const currentNums = current.substring(1).split('.');
      const latestNums = latest.substring(1).split('.');
      for (let i = 0; i < latestNums.length; i++) {
        const latestNum = parseInt(latestNums[i]);
        const currentNum = parseInt(currentNums[i]);
        if(!isNaN(latestNum) && !isNaN(currentNum)){
          if(latestNum>currentNum){
            return true;
          }
          else if(latestNum<currentNum){
            return false;
          }
        }
        else if(isNaN(currentNum)){
          return false;
        }
      }
      return false;
    }
  },
});
</script>

<style scoped>
h4 {
  margin-top: 0px;
}

.app-details {
  text-align: center;
  margin: 28px 0px 24px;
}

.app-details img {
  height: 60px;
  margin-bottom: 10px;
}

.info-value {
  font-size: var(--fs-body);
  color: var(--muted);
}

.subtitle {
  margin: 4px 0;
  color: var(--muted);
}

.copyright {
  margin: 4px 0 0;
  font-size: var(--fs-small);
  color: var(--muted);
}

.about-prose {
  padding: 14px 0;
  font-size: var(--fs-body);
  line-height: 1.65;
  color: var(--ink);
}

.about-prose p {
  margin: 0 0 12px;
}

.about-prose p:last-child {
  margin-bottom: 0;
}

.update-note {
  font-size: var(--fs-body);
}

.update-note.muted {
  color: var(--muted);
}
</style>
