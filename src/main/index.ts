/*
 * @Author: shufei.han
 * @Date: 2025-01-15 17:24:24
 * @LastEditors: shufei.han
 * @LastEditTime: 2025-04-08 15:59:18
 * @FilePath: \electron-vite-app\src\main\index.ts
 * @Description:
 */
import { app, shell, BrowserWindow, ipcMain, Tray, Menu } from 'electron'
import { execFile } from 'child_process'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import Store from 'electron-store'
import icon from '../../resources/icon.png?asset'

export let mainWindow: BrowserWindow
let tray: Tray | null = null
let isQuitting = false

const MOTION_DETECTED_CHANNEL = 'MOTION_DETECTED'
const WINDOW_SHOWN_CHANNEL = 'WINDOW_SHOWN'
const APP_DISPLAY_NAME = 'Motion Watcher'
const APP_ID = 'com.motion.watcher.app'

interface WindowBounds {
  x: number
  y: number
  width: number
  height: number
}

interface MainStoreSchema {
  windowBounds?: WindowBounds
}

const DEFAULT_WINDOW_BOUNDS: WindowBounds = {
  x: 350,
  y: 685,
  width: 520,
  height: 355
}

const mainStore = new Store<MainStoreSchema>({
  name: 'main-window-state'
})

const getInitialWindowBounds = (): WindowBounds => {
  const saved = mainStore.get('windowBounds')

  if (!saved) {
    return DEFAULT_WINDOW_BOUNDS
  }

  const isValid =
    Number.isFinite(saved.x) &&
    Number.isFinite(saved.y) &&
    Number.isFinite(saved.width) &&
    Number.isFinite(saved.height) &&
    saved.width > 0 &&
    saved.height > 0

  return isValid ? saved : DEFAULT_WINDOW_BOUNDS
}

const saveWindowBounds = (window: BrowserWindow): void => {
  const { x, y, width, height } = window.getBounds()
  mainStore.set('windowBounds', { x, y, width, height })
}

const handleMotionDetectedTask = (): void => {
  if (process.platform !== 'win32') {
    return
  }

  const typeDefinition =
    'using System; using System.Runtime.InteropServices; public static class Win32 { [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow); }'
  const script = `Add-Type -TypeDefinition '${typeDefinition}'; Get-Process chrome -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | ForEach-Object { [Win32]::ShowWindowAsync($_.MainWindowHandle, 2) | Out-Null }`

  execFile(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', script],
    (error) => {
      if (error) {
        console.error('Failed to minimize Chrome windows:', error)
      }
    }
  )
}

const showMainWindow = (): void => {
  if (!mainWindow || mainWindow.isDestroyed()) return

  if (mainWindow.isMinimized()) {
    mainWindow.restore()
  }

  mainWindow.show()
  mainWindow.focus()
}

const createTray = (): void => {
  tray = new Tray(icon)
  tray.setToolTip(APP_DISPLAY_NAME)
  tray.on('double-click', () => {
    showMainWindow()
  })

  const contextMenu = Menu.buildFromTemplate([
    {
      label: '退出',
      click: () => {
        isQuitting = true
        app.quit()
      }
    }
  ])

  tray.setContextMenu(contextMenu)
}

function createWindow(): void {
  const initialBounds = getInitialWindowBounds()

  // Create the browser window.
  mainWindow = new BrowserWindow({
    title: APP_DISPLAY_NAME,
    icon,
    width: initialBounds.width,
    height: initialBounds.height,
    show: false,
    x: initialBounds.x,
    y: initialBounds.y,
    alwaysOnTop: true,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      enableBlinkFeatures: 'GetDisplayMedia',
      nodeIntegration: true,
      allowRunningInsecureContent: true,
      experimentalFeatures: true,
      webSecurity: false,
      webviewTag: true,
      contextIsolation: false
    }
  })

  mainWindow.webContents.session.setPermissionRequestHandler(
    (webContents, permission, callback) => {
      void webContents
      const allowedPermissions = ['camera', 'microphone']
      console.log('permission', permission)
      if (allowedPermissions.includes(permission)) {
        callback(true) // 允许
      } else {
        callback(true) // 拒绝
      }
    }
  )

  mainWindow.webContents.session.setCertificateVerifyProc((req, cb) => {
    void req
    cb(0)
  })

  mainWindow.webContents.session.webRequest.onHeadersReceived((details, callback) => {
    if (details.responseHeaders?.['set-cookie']) {
      details.responseHeaders['set-cookie'] = details.responseHeaders['set-cookie'].map(
        (cookie) => {
          return cookie.replace('SameSite=Strict', 'SameSite=None; Secure').replace('HttpOnly', '')
        }
      )
    }
    callback({
      responseHeaders: details.responseHeaders
    })
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.on('show', () => {
    mainWindow.webContents.send(WINDOW_SHOWN_CHANNEL)
  })

  mainWindow.on('close', (event) => {
    if (isQuitting) return
    event.preventDefault()
    mainWindow.hide()
  })

  mainWindow.on('resize', () => {
    saveWindowBounds(mainWindow)
    console.log('resize', mainWindow.getBounds())
  })

  mainWindow.on('move', () => {
    saveWindowBounds(mainWindow)
    console.log('move', mainWindow.getBounds())
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  ipcMain.handle('MINUMUM', () => {
    mainWindow.minimize()
  })

  ipcMain.on(MOTION_DETECTED_CHANNEL, () => {
    handleMotionDetectedTask()
    if (!mainWindow.isDestroyed()) {
      mainWindow.hide()
    }
  })
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  app.setName(APP_DISPLAY_NAME)

  app.on('before-quit', () => {
    isQuitting = true
  })

  // Set app user model id for windows
  electronApp.setAppUserModelId(APP_ID)

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // IPC test
  ipcMain.on('ping', () => console.log('pong'))

  createWindow()
  createTray()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
      return
    }

    if (!mainWindow.isVisible()) {
      mainWindow.show()
    }
  })
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// In this file you can include the rest of your app"s specific main process
// code. You can also put them in separate files and require them here.
