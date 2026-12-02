/// <reference types="vite/client" />

import type { tauriApi } from './lib/tauri-api'

declare global {
  interface Window {
    api: typeof tauriApi
  }
}
