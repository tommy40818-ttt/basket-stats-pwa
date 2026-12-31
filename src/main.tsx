import { createRoot } from 'react-dom/client'
import { App } from './App'
import './style.css'

createRoot(document.getElementById('root')!).render(<App />)

// 公開版だけオフライン対応を有効にする
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(e => console.error('オフライン対応を開始できませんでした', e))
}

// 容量不足のときに記録が自動で消されにくくなるよう、ブラウザに申請する
navigator.storage?.persist?.().catch(() => false)
