/*
 * @Author: shufei.han
 * @Date: 2025-01-15 17:24:24
 * @LastEditors: shufei.han
 * @LastEditTime: 2025-04-08 15:59:18
 * @FilePath: \electron-vite-app\src\main\index.ts
 * @Description:
 */
import { app, shell, BrowserWindow, ipcMain } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'

export let mainWindow: BrowserWindow

function createWindow(): void {
  // Create the browser window.
  mainWindow = new BrowserWindow({
    width: 520,
    height: 355,
    show: false,
    x: 350,
    y: 685,
    alwaysOnTop: true,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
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

  mainWindow.on('resize', () => {
    console.log('resize', mainWindow.getBounds())
  })

  mainWindow.on('move', () => {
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
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.electron')

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // IPC test
  ipcMain.on('ping', () => console.log('pong'))

  createWindow()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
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
