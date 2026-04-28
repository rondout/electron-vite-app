<!--
 * @Author: shufei.han
 * @Date: 2025-01-15 17:40:45
 * @LastEditors: shufei.han
 * @LastEditTime: 2025-04-08 16:02:00
 * @FilePath: \electron-vite-app\src\renderer\src\components\Video.vue
 * @Description: 
-->
<template>
  <div class="video-container">
    <!-- <iframe
      width="1366"
      height="768"
      src="https://192.168.8.185/#/"
      frameborder="0"
      sandbox="allow-scripts allow-same-origin"
      allow="camera;microphone;autoplay;fullscreen;display-capture;"
    ></iframe> -->
    <video ref="videoRef" autoplay muted @click="handleClick"></video>
    <button @click="getStream">camera</button>
    <button @click="getDisplayStream">display</button>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'

const videoRef = ref<HTMLVideoElement>()
const getStream = async () => {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices()
    console.log('Available devices:', devices)
    const stream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: true
    })
    console.log(stream)
    videoRef.value!.srcObject = stream
  } catch (error) {
    console.log(error)
  }
}

const getDisplayStream = async () => {
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: true
    })
    // window.electronAPI.getDesktopCapturerSources()
    console.log(stream)
    // videoRef.value!.srcObject = stream
  } catch (error) {
    console.log(error)
  }
}

const handleClick = () => {
  window.api.minimum()
}
</script>

<style lang="scss" scoped></style>
