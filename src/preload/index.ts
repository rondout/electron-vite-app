/*
 * @Author: shufei.han
 * @Date: 2025-01-15 17:24:24
 * @LastEditors: shufei.han
 * @LastEditTime: 2025-04-08 16:00:43
 * @FilePath: \electron-vite-app\src\preload\index.ts
 * @Description: 
 */
import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import { desktopCapturer } from 'electron/main'
// Custom APIs for renderer
const api = {
  minimum() {
    // const allWins = BrowserWindow.getAllWindows()
    console.log('minimum')
    ipcRenderer.invoke('MINUMUM')
  }
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
    contextBridge.exposeInMainWorld('electronAPI', {
      getDesktopCapturerSources: () => desktopCapturer.getSources({ types: ['screen', 'window'] })
    });
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
