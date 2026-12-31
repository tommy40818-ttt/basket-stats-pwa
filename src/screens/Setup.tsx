import { useState } from 'react'
import { MAX_ON_COURT, anonymousTeam, newGame, playerLabel, toGameTeam } from '../model'
import type { Game, Rules, Team } from '../model'
import { go } from '../App'

const KEY = 'basket-stats-rules'
/** 前回使った試合時間を読む */
function lastRules(): Rules {
  const base = { periods: 4, minutes: 10, otMinutes: 5 }
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '')
    const ok = (n: unknown, max: number) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= max
    return ok(v.periods, 4) && ok(v.minutes, 30) && ok(v.otMinutes, 30) ? v : base
  } catch { return base }
}

/** 先発の選択 */
function Starters({ team, picked, setPicked }: { team: Team; picked: string[]; setPicked: (ids: string[]) => void }) {
  return <fieldset><legend>{team.name}の先発（{picked.length}/{Math.min(MAX_ON_COURT, team.players.length)}人）</legend>
    <div className="chips">{team.players.map(p => {
      const on = picked.includes(p.id)
      return <button key={p.id} aria-pressed={on} onClick={() => {
        if (on) setPicked(picked.filter(x => x !== p.id))
        else if (picked.length < MAX_ON_COURT) setPicked([...picked, p.id])
      }}>{playerLabel(p)}</button>
    })}</div></fieldset>
}

/** 試合の準備。チーム、先発、試合時間を決める */
export function Setup({ teams, onCreate }: { teams: Team[]; onCreate: (g: Game) => void }) {
  const [home, setHome] = useState(teams[0]?.id ?? '')
  const [away, setAway] = useState('')
  const [awayName, setAwayName] = useState('')
  const [both, setBoth] = useState(false)
  const [picked, setPicked] = useState<Record<string, string[]>>({})
  const [rules, setRules] = useState(lastRules)
  const [error, setError] = useState('')
  const homeTeam = teams.find(t => t.id === home), awayTeam = both ? teams.find(t => t.id === away) : undefined
  const others = teams.filter(t => t.id !== home)
  const startersOf = (t: Team) => picked[t.id] ?? toGameTeam(t).onCourt

  /** 入力を確認して試合を始める */
  function start() {
    if (!homeTeam) return
    if (both && !awayTeam) return setError('相手チームを選んでください')
    for (const t of [homeTeam, awayTeam]) if (t && !startersOf(t).length) return setError(`${t.name}の先発を1人以上選んでください`)
    const build = (t: Team) => ({ ...toGameTeam(t), onCourt: startersOf(t) })
    const g = newGame(build(homeTeam), awayTeam ? build(awayTeam) : anonymousTeam(awayName), rules)
    try { localStorage.setItem(KEY, JSON.stringify(rules)) } catch { /* 次回の初期値に使うだけなので無視する */ }
    onCreate(g)
    go(`play/${g.id}`)
  }
  const num = (key: keyof Rules, options: number[], unit: string) =>
    <select value={rules[key]} onChange={e => setRules({ ...rules, [key]: Number(e.target.value) })}>
      {options.map(n => <option key={n} value={n}>{n}{unit}</option>)}
    </select>
  const minutes = Array.from({ length: 30 }, (_, i) => i + 1)

  if (!teams.length) return <>
    <header className="head"><h1>新しい試合</h1></header>
    <div className="empty"><p>先に自チームを登録してください。</p><a className="btn primary" href="#/team/new">チームを追加</a></div>
  </>
  return <>
    <header className="head"><a href="#/" className="btn">戻る</a><h1>新しい試合</h1><button className="primary" onClick={start}>試合へ</button></header>
    <p className="error" role="alert">{error}</p>
    <div className="cols">
      <div>
        <label className="field">自チーム<select value={home} onChange={e => { setHome(e.target.value); if (e.target.value === away) setAway('') }}>
          {teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
        {homeTeam && <Starters team={homeTeam} picked={startersOf(homeTeam)} setPicked={ids => { setPicked({ ...picked, [homeTeam.id]: ids }); setError('') }} />}
      </div>
      <div>
        {both ? (others.length ? <label className="field">相手チーム<select value={away} onChange={e => { setAway(e.target.value); setError('') }}>
          <option value="">選んでください</option>
          {others.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
          : <p className="muted">相手チームがまだ登録されていません。<a href="#/team/new">チームを追加</a></p>)
          : <label className="field">相手の名前（省略可）<input value={awayName} onChange={e => setAwayName(e.target.value)} placeholder="相手チーム" /></label>}
        <label className="check"><input type="checkbox" checked={both} onChange={e => { setBoth(e.target.checked); setError('') }} />相手の選手も記録する</label>
        {awayTeam && <Starters team={awayTeam} picked={startersOf(awayTeam)} setPicked={ids => { setPicked({ ...picked, [awayTeam.id]: ids }); setError('') }} />}
      </div>
    </div>
    <div className="cols three">
      <label className="field">ピリオド数{num('periods', [1, 2, 3, 4], '')}</label>
      <label className="field">1ピリオド{num('minutes', minutes, '分')}</label>
      <label className="field">延長{num('otMinutes', minutes, '分')}</label>
    </div>
  </>
}
