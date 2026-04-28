import { onBeforeUnmount, ref, watch, type Ref } from 'vue'
import pixelmatch from 'pixelmatch'

interface MotionSettings {
  detectIntervalMs: number
  motionRatioThreshold: number
  overlayPanelOpacity: number
  containerOpacity: number
}

const SETTINGS_STORAGE_KEY = 'motion-detection-settings'
const DEFAULT_SETTINGS: MotionSettings = {
  detectIntervalMs: 100,
  motionRatioThreshold: 0.01,
  overlayPanelOpacity: 0.35,
  containerOpacity: 0.6
}

const ANALYZE_WIDTH = 320
const ANALYZE_HEIGHT = 180
const MIN_INTERVAL_MS = 30
const MAX_INTERVAL_MS = 2000
const MIN_OPACITY = 0
const MAX_OPACITY = 1
const MOTION_DETECTED_CHANNEL = 'MOTION_DETECTED'
const WINDOW_SHOWN_CHANNEL = 'WINDOW_SHOWN'

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value))

const sanitizeSettings = (settings: Partial<MotionSettings>): MotionSettings => {
  const normalizedInterval = Number.isFinite(settings.detectIntervalMs)
    ? Math.floor(Number(settings.detectIntervalMs))
    : DEFAULT_SETTINGS.detectIntervalMs

  const normalizedThreshold = Number.isFinite(settings.motionRatioThreshold)
    ? Number(settings.motionRatioThreshold)
    : DEFAULT_SETTINGS.motionRatioThreshold

  return {
    detectIntervalMs: clamp(normalizedInterval, MIN_INTERVAL_MS, MAX_INTERVAL_MS),
    motionRatioThreshold: clamp(normalizedThreshold, 0.0001, 1),
    overlayPanelOpacity: clamp(
      Number.isFinite(settings.overlayPanelOpacity)
        ? Number(settings.overlayPanelOpacity)
        : DEFAULT_SETTINGS.overlayPanelOpacity,
      MIN_OPACITY,
      MAX_OPACITY
    ),
    containerOpacity: clamp(
      Number.isFinite(settings.containerOpacity)
        ? Number(settings.containerOpacity)
        : DEFAULT_SETTINGS.containerOpacity,
      MIN_OPACITY,
      MAX_OPACITY
    )
  }
}

const loadSettings = (): MotionSettings => {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY)
    if (!raw) return DEFAULT_SETTINGS
    const parsed = JSON.parse(raw) as Partial<MotionSettings>
    return sanitizeSettings(parsed)
  } catch {
    return DEFAULT_SETTINGS
  }
}

const saveSettings = (settings: MotionSettings): void => {
  localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings))
}

export interface UseMotionDetectionResult {
  videoRef: Ref<HTMLVideoElement | undefined>
  captureCanvasRef: Ref<HTMLCanvasElement | undefined>
  diffCanvasRef: Ref<HTMLCanvasElement | undefined>
  motionDetected: Ref<boolean>
  motionScore: Ref<number>
  detectIntervalMs: Ref<number>
  motionRatioThreshold: Ref<number>
  overlayPanelOpacity: Ref<number>
  containerOpacity: Ref<number>
  getStream: () => Promise<void>
  getDisplayStream: () => Promise<void>
  stopStream: () => void
}

export const useMotionDetection = (): UseMotionDetectionResult => {
  const settings = loadSettings()

  const videoRef = ref<HTMLVideoElement>()
  const captureCanvasRef = ref<HTMLCanvasElement>()
  const diffCanvasRef = ref<HTMLCanvasElement>()

  const motionDetected = ref(false)
  const motionScore = ref(0)
  const detectIntervalMs = ref(settings.detectIntervalMs)
  const motionRatioThreshold = ref(settings.motionRatioThreshold)
  const overlayPanelOpacity = ref(settings.overlayPanelOpacity)
  const containerOpacity = ref(settings.containerOpacity)

  let currentStream: MediaStream | null = null
  let timerId: ReturnType<typeof setTimeout> | null = null
  let prevFrame: ImageData | null = null
  let waitingForWindowShow = false

  const normalizeInterval = () => {
    const normalized = Number.isFinite(detectIntervalMs.value)
      ? Math.floor(Number(detectIntervalMs.value))
      : DEFAULT_SETTINGS.detectIntervalMs
    detectIntervalMs.value = clamp(normalized, MIN_INTERVAL_MS, MAX_INTERVAL_MS)
  }

  const normalizeThreshold = () => {
    const normalized = Number.isFinite(motionRatioThreshold.value)
      ? Number(motionRatioThreshold.value)
      : DEFAULT_SETTINGS.motionRatioThreshold
    motionRatioThreshold.value = clamp(normalized, 0.0001, 1)
  }

  const normalizeOpacities = () => {
    const normalizedPanel = Number.isFinite(overlayPanelOpacity.value)
      ? Number(overlayPanelOpacity.value)
      : DEFAULT_SETTINGS.overlayPanelOpacity

    const normalizedContainer = Number.isFinite(containerOpacity.value)
      ? Number(containerOpacity.value)
      : DEFAULT_SETTINGS.containerOpacity

    overlayPanelOpacity.value = clamp(normalizedPanel, MIN_OPACITY, MAX_OPACITY)
    containerOpacity.value = clamp(normalizedContainer, MIN_OPACITY, MAX_OPACITY)
  }

  const stopDetectionLoop = (resetState = true) => {
    if (timerId !== null) {
      clearTimeout(timerId)
      timerId = null
    }
    prevFrame = null
    if (resetState) {
      motionDetected.value = false
      motionScore.value = 0
    }
  }

  const startDetectionLoop = () => {
    const video = videoRef.value
    const captureCanvas = captureCanvasRef.value
    const diffCanvas = diffCanvasRef.value

    if (!video || !captureCanvas || !diffCanvas) return

    captureCanvas.width = ANALYZE_WIDTH
    captureCanvas.height = ANALYZE_HEIGHT
    diffCanvas.width = ANALYZE_WIDTH
    diffCanvas.height = ANALYZE_HEIGHT

    const captureCtx = captureCanvas.getContext('2d', { willReadFrequently: true })
    const diffCtx = diffCanvas.getContext('2d', { willReadFrequently: true })
    if (!captureCtx || !diffCtx) return

    normalizeInterval()
    normalizeThreshold()
    normalizeOpacities()

    const tick = () => {
      if (!video.srcObject || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
        timerId = setTimeout(tick, detectIntervalMs.value)
        return
      }

      captureCtx.drawImage(video, 0, 0, ANALYZE_WIDTH, ANALYZE_HEIGHT)
      const currentFrame = captureCtx.getImageData(0, 0, ANALYZE_WIDTH, ANALYZE_HEIGHT)

      if (prevFrame) {
        const diffFrame = diffCtx.createImageData(ANALYZE_WIDTH, ANALYZE_HEIGHT)
        const changedPixels = pixelmatch(
          prevFrame.data,
          currentFrame.data,
          diffFrame.data,
          ANALYZE_WIDTH,
          ANALYZE_HEIGHT,
          {
            threshold: 0.15,
            includeAA: false
          }
        )

        const ratio = changedPixels / (ANALYZE_WIDTH * ANALYZE_HEIGHT)
        motionScore.value = ratio
        const triggered = ratio > motionRatioThreshold.value
        motionDetected.value = triggered
        diffCtx.putImageData(diffFrame, 0, 0)

        if (triggered && !waitingForWindowShow) {
          waitingForWindowShow = true
          stopDetectionLoop(false)
          window.electron.ipcRenderer.send(MOTION_DETECTED_CHANNEL, {
            ratio,
            timestamp: Date.now()
          })
          return
        }
      }

      prevFrame = new ImageData(
        new Uint8ClampedArray(currentFrame.data),
        ANALYZE_WIDTH,
        ANALYZE_HEIGHT
      )

      normalizeInterval()
      normalizeThreshold()
      normalizeOpacities()
      timerId = setTimeout(tick, detectIntervalMs.value)
    }

    stopDetectionLoop()
    timerId = setTimeout(tick, detectIntervalMs.value)
  }

  const attachStream = async (stream: MediaStream) => {
    waitingForWindowShow = false
    currentStream = stream
    const video = videoRef.value
    if (!video) return

    video.srcObject = stream
    await video.play()
    startDetectionLoop()
  }

  const getStream = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: false
      })
      await attachStream(stream)
    } catch (error) {
      console.log(error)
    }
  }

  const getDisplayStream = async () => {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false
      })
      await attachStream(stream)
    } catch (error) {
      console.log(error)
    }
  }

  const stopStream = () => {
    stopDetectionLoop()
    waitingForWindowShow = false
    if (currentStream) {
      currentStream.getTracks().forEach((track) => track.stop())
      currentStream = null
    }

    const video = videoRef.value
    if (video) {
      video.srcObject = null
    }
  }

  const stopWindowShownListener = window.electron.ipcRenderer.on(WINDOW_SHOWN_CHANNEL, () => {
    if (!waitingForWindowShow) return
    waitingForWindowShow = false
    if (currentStream) {
      startDetectionLoop()
    }
  })

  watch([detectIntervalMs, motionRatioThreshold, overlayPanelOpacity, containerOpacity], () => {
    normalizeInterval()
    normalizeThreshold()
    normalizeOpacities()
    saveSettings({
      detectIntervalMs: detectIntervalMs.value,
      motionRatioThreshold: motionRatioThreshold.value,
      overlayPanelOpacity: overlayPanelOpacity.value,
      containerOpacity: containerOpacity.value
    })
  })

  onBeforeUnmount(() => {
    stopWindowShownListener()
    stopStream()
  })

  return {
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
  }
}
