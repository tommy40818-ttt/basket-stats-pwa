import { useState } from 'react'
import { MAX_ON_COURT, newId, rosterError } from '../model'
import type { Player, Team } from '../model'
import { go } from '../App'

/** 登録チームの一覧 */
export function Teams({ teams }: { teams: Team[] }) {
  return <>
    <header className="head"><h1>チーム</h1><a className="btn primary" href="#/team/new">チームを追加</a></header>
    {!teams.length && <div className="empty"><p>自チームも相手チームも、ここで登録します。</p></div>}
    <ul className="list">{teams.map(t => <li key={t.id}>
      <a className="item" href={`#/team/${t.id}`}><b className="grow">{t.name}</b><span className="muted">{t.players.length}人</span></a>
    </li>)}</ul>
  </>
}

const blank = (): Player => ({ id: newId(), number: '', name: '' })

/** チームの登録と編集。保存を押すまで元のデータは変えない */
export function TeamEdit({ team, onSave, onDelete }: { team?: Team; onSave: (t: Team) => void; onDelete: (id: string) => void }) {
  const [draft, setDraft] = useState<Team>(() => team ?? { id: newId(), name: '', players: Array.from({ length: 5 }, blank), starters: [] })
  const [error, setError] = useState('')
  const edit = (patch: Partial<Team>) => { setDraft(d => ({ ...d, ...patch })); setError('') }
  const setPlayer = (id: string, patch: Partial<Player>) => edit({ players: draft.players.map(p => (p.id === id ? { ...p, ...patch } : p)) })

  /** 先発の選択を切り替える。5人まで */
  function toggleStarter(id: string) {
    if (draft.starters.includes(id)) edit({ starters: draft.starters.filter(x => x !== id) })
    else if (draft.starters.length < MAX_ON_COURT) edit({ starters: [...draft.starters, id] })
    else setError('先発は5人までです')
  }
  /** 空行を除いて確認し、問題がなければ保存する */
  function save() {
    const players = draft.players.map(p => ({ ...p, number: p.number.trim(), name: p.name.trim() })).filter(p => p.number || p.name)
    if (!draft.name.trim()) return setError('チーム名を入力してください')
    if (!players.length) return setError('選手を1人以上入力してください')
    const bad = rosterError(players)
    if (bad) return setError(bad)
    onSave({ ...draft, name: draft.name.trim(), players, starters: draft.starters.filter(id => players.some(p => p.id === id)) })
    go('teams')
  }
  return <>
    <header className="head"><a href="#/teams" className="btn">戻る</a><h1>{team ? 'チームの編集' : 'チームの追加'}</h1><button className="primary" onClick={save}>保存</button></header>
    <p className="error" role="alert">{error}</p>
    <label className="field">チーム名<input value={draft.name} onChange={e => edit({ name: e.target.value })} /></label>
    <p className="muted">番号と名前は、どちらか片方だけでも登録できます。先発は試合ごとに変更できます。</p>
    <div className="roster">
      <span>番号</span><span>名前</span><span>先発</span><span />
      {draft.players.map((p, i) => <div className="rrow" key={p.id}>
        <input aria-label={`${i + 1}人目の番号`} inputMode="numeric" maxLength={3} value={p.number} onChange={e => setPlayer(p.id, { number: e.target.value })} />
        <input aria-label={`${i + 1}人目の名前`} value={p.name} onChange={e => setPlayer(p.id, { name: e.target.value })} />
        <input aria-label={`${i + 1}人目を先発にする`} type="checkbox" checked={draft.starters.includes(p.id)} onChange={() => toggleStarter(p.id)} />
        <button aria-label={`${i + 1}人目を外す`} onClick={() => edit({ players: draft.players.filter(x => x.id !== p.id), starters: draft.starters.filter(x => x !== p.id) })}>×</button>
      </div>)}
    </div>
    <button onClick={() => edit({ players: [...draft.players, blank()] })}>選手を追加</button>
    {team && <p className="danger-zone"><button className="danger" onClick={() => {
      if (confirm(`「${team.name}」を削除しますか？\n過去の試合の記録は残ります。`)) { onDelete(team.id); go('teams') }
    }}>チームを削除</button></p>}
  </>
}
