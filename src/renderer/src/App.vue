<script setup lang="ts">
import Video from './components/Video.vue'

const ipcHandle = () => window.electron.ipcRenderer.send('ping')

</script>

<template>
  <Video />
  <div class="action">
    <a target="_blank" rel="noreferrer" @click="ipcHandle">Send IPC</a>
  </div>
</template>
