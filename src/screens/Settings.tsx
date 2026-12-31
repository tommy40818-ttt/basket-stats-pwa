import { useState } from 'react'
import type { Game, Team } from '../model'
import { dateStamp, makeBackup, parseBackup, shareFile } from '../io'
import { putAll } from '../db'
import { setShowFreeThrow, showFreeThrow } from '../prefs'

/** バックアップと復元 */
export function Settings({ data, reload }: { data: { teams: Team[]; games: Game[] }; reload: () => Promise<void> }) {
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  const [freeThrow, setFreeThrow] = useState(showFreeThrow)
  const show = (text: string, bad = false) => { setMessage(text); setFailed(bad) }

  /** ファイルを読み、確認のうえで今のデータに合流させる */
  async function restore(file: File) {
    try {
      const b = parseBackup(await file.text())
      if (!confirm(`チーム${b.teams.length}件、試合${b.games.length}件を復元しますか？\n同じデータはバックアップの内容で上書きされます。それ以外は残ります。`)) return
      await putAll(b.teams, b.games)
      await reload()
      show('復元しました')
    } catch (e) { show(e instanceof Error ? e.message : '復元できませんでした', true) }
  }
  return <>
    <header className="head"><h1>設定</h1></header>
    <h2>試合画面</h2>
    <label className="check"><input type="checkbox" checked={freeThrow} onChange={e => { setFreeThrow(e.target.checked); setShowFreeThrow(e.target.checked) }} />フリースロー（+1）のボタンを表示する</label>
    <h2>バックアップ</h2>
    <p>記録はこの端末の中だけに保存されます。アプリやSafariのデータを消すと記録も消えるため、試合のあとにバックアップしてください。別の端末へ移すときにも使えます。</p>
    <div className="chips">
      <button className="primary" onClick={() => void shareFile(`basket-backup-${dateStamp(Date.now())}.json`, makeBackup(data.teams, data.games), 'application/json')}>バックアップを書き出す</button>
      <label className="btn">バックアップから復元<input type="file" accept=".json,application/json" className="sr" onChange={e => {
        const f = e.target.files?.[0]; e.target.value = ''
        if (f) void restore(f)
      }} /></label>
    </div>
    <p role="status" className={failed ? 'error' : 'muted'}>{message}</p>
    <h2>iPhone・iPadへの追加</h2>
    <p>Safariの共有ボタンから「ホーム画面に追加」を選びます。追加したアイコンから一度開いておくと、電波のない場所でも使えます。</p>
    <p className="muted">チーム{data.teams.length}件、試合{data.games.length}件を保存しています。</p>
  </>
}
