<!--
 * @Author: shufei.han
 * @Date: 2025-01-15 17:40:45
 * @LastEditors: shufei.han
 * @LastEditTime: 2025-04-08 16:02:00
 * @FilePath: \electron-vite-app\src\renderer\src\components\Video.vue
 * @Description: 
-->
<template>
  <div class="video-container" :style="{ opacity: containerOpacity }">
    <video ref="videoRef" autoplay muted playsinline @click="handleClick"></video>
    <div class="overlay-panel" :style="{ opacity: overlayPanelOpacity }">
      <div class="toolbar">
        <button @click="getStream">camera</button>
        <button @click="getDisplayStream">display</button>
        <button @click="stopStream">stop</button>
        <label class="control-field">
          检测频率(ms)
          <input v-model.number="detectIntervalMs" type="number" min="30" max="2000" step="10" />
        </label>
        <label class="control-field">
          运动阈值
          <input
            v-model.number="motionRatioThreshold"
            type="number"
            min="0.0001"
            max="1"
            step="0.001"
          />
        </label>
        <label class="control-field">
          面板透明度
          <input v-model.number="overlayPanelOpacity" type="number" min="0" max="1" step="0.1" />
        </label>
        <label class="control-field">
          画面透明度
          <input v-model.number="containerOpacity" type="number" min="0" max="1" step="0.1" />
        </label>
      </div>
      <div class="status" :class="{ alert: motionDetected }">
        <span>{{ motionDetected ? '检测到运动' : '画面稳定' }}</span>
        <span>变化率: {{ motionScore.toFixed(4) }}</span>
        <span>阈值: {{ motionRatioThreshold.toFixed(4) }}</span>
        <span>频率: {{ detectIntervalMs }}ms</span>
        <span>面板透明度: {{ overlayPanelOpacity.toFixed(1) }}</span>
        <span>画面透明度: {{ containerOpacity.toFixed(1) }}</span>
      </div>
    </div>
    <canvas ref="captureCanvasRef" class="hidden-canvas"></canvas>
    <canvas ref="diffCanvasRef" class="hidden-canvas"></canvas>
  </div>
</template>

<script setup lang="ts">
import { useMotionDetection } from '../hooks/useMotionDetection'

const {
  videoRef,
  captureCanvasRef,
  diffCanvasRef,
  motionDetected,
  motionScore,
  detectIntervalMs,
  motionRatioThreshold,
  overlayPanelOpacity,
  containerOpacity,
  getStream,
  getDisplayStream,
  stopStream
} = useMotionDetection()

const handleClick = () => {
  window.api.minimum()
}
</script>

<style lang="scss" scoped>
.video-container {
  position: fixed;
  inset: 0;
  overflow: hidden;
  background: #000;
}

video {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  background: #111;
}

.overlay-panel {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  opacity: 0.2;
  transition: opacity 0.18s ease;
  background: linear-gradient(to top, rgba(0, 0, 0, 0.72), rgba(0, 0, 0, 0.24));
}

.video-container:hover .overlay-panel {
  opacity: 1 !important;
}

.toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.control-field {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #f3f3f3;
}

.control-field input {
  width: 84px;
}

.status {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 13px;
  padding: 8px 10px;
  border-radius: 6px;
  background: rgba(30, 118, 39, 0.86);
  color: #fff;
}

.status.alert {
  background: rgba(170, 45, 35, 0.9);
}

.hidden-canvas {
  display: none;
}
</style>
