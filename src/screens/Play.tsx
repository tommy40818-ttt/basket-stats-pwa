import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import * as m from '../model'
import type { Game, Side, StatType } from '../model'
import { go } from '../App'
import { showFreeThrow } from '../prefs'

type Update = (fn: (g: Game) => Game) => void

/** 条件に合う画面幅かどうかを監視する */
function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const q = matchMedia(query), f = () => setOn(q.matches)
    f(); q.addEventListener('change', f)
    return () => q.removeEventListener('change', f)
  }, [query])
  return on
}

/** 試合画面を開いている間、端末の画面が消えないようにする */
function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null, closed = false
    const get = async () => {
      if (document.visibilityState !== 'visible' || (lock && !lock.released)) return
      try {
        const got = await navigator.wakeLock?.request('screen')
        if (closed) void got?.release(); else lock = got ?? null
      } catch { /* 低電力モードなどで拒否されても記録は続けられる */ }
    }
    void get()
    // 拒否された場合に備え、画面を触ったときにも取り直す
    document.addEventListener('visibilitychange', get)
    document.addEventListener('pointerup', get)
    return () => {
      closed = true
      document.removeEventListener('visibilitychange', get)
      document.removeEventListener('pointerup', get)
      void lock?.release()
    }
  }, [])
}

/** 残り時間の表示。0になったらタイマーを止める */
function ClockText({ game, update }: { game: Game; update: Update }) {
  const [, tick] = useState(0)
  const { clock } = game
  useEffect(() => {
    if (clock.startedAt === null) return
    const check = () => {
      tick(n => n + 1)
      if (m.remaining(clock) <= 0) update(g => (m.remaining(g.clock) <= 0 ? m.stopClock(g) : g))
    }
    check()
    const id = setInterval(check, 200)
    return () => clearInterval(id)
  }, [clock, update])
  return <span className="clock">{m.formatClock(m.remaining(clock))}</span>
}

/** 画面の上に重ねるパネル */
function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return <dialog ref={ref} aria-label={title} onClose={onClose} onClick={e => { if (e.target === e.currentTarget) onClose() }}>
    <div className="sheet"><header className="head"><h2>{title}</h2><button onClick={onClose}>閉じる</button></header>{children}</div>
  </dialog>
}

/** 選手交代と、登録漏れの選手の追加 */
function SubSheet({ game, side, update, onSwap, onClose }: {
  game: Game; side: Side; update: Update; onSwap: (outId: string | null, inId: string) => void; onClose: () => void
}) {
  const t = game.teams[side]
  const [out, setOut] = useState<string | null>(null)
  const [number, setNumber] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const bench = t.players.filter(p => !t.onCourt.includes(p.id))
  const room = t.onCourt.length < m.MAX_ON_COURT

  function swap(inId: string) {
    if (!out && !room) return setError('先に、下がる選手を選んでください')
    onSwap(out, inId); setOut(null); setError('')
  }
  function add() {
    const p = { id: m.newId(), number: number.trim(), name: name.trim() }
    const bad = m.rosterError([...t.players, p])
    if (bad) return setError(!p.number && !p.name ? '番号か名前を入力してください' : bad)
    update(g => m.addGamePlayer(g, side, p)); setNumber(''); setName(''); setError('')
  }
  return <Sheet title={`${t.name}の選手交代`} onClose={onClose}>
    <p className="muted">下がる選手を選んでから、入る選手を押します。</p>
    <p className="error" role="alert">{error}</p>
    <h3>コート</h3>
    <div className="chips">{t.players.filter(p => t.onCourt.includes(p.id)).map(p =>
      <button key={p.id} aria-pressed={out === p.id} onClick={() => { setOut(out === p.id ? null : p.id); setError('') }}>{m.playerLabel(p)}</button>)}</div>
    <h3>ベンチ</h3>
    {bench.length ? <div className="chips">{bench.map(p => <button key={p.id} onClick={() => swap(p.id)}>{m.playerLabel(p)}</button>)}</div>
      : <p className="muted">控えの選手はいません。</p>}
    <h3>この試合に選手を追加</h3>
    <div className="addrow">
      <input aria-label="番号" placeholder="番号" inputMode="numeric" maxLength={3} value={number} onChange={e => setNumber(e.target.value)} />
      <input aria-label="名前" placeholder="名前" value={name} onChange={e => setName(e.target.value)} />
      <button onClick={add}>追加</button>
    </div>
  </Sheet>
}

/** タイマーの修正とピリオドの移動 */
function ClockSheet({ game, update, onClose }: { game: Game; update: Update; onClose: () => void }) {
  const move = (p: number) => {
    if (m.remaining(game.clock) > 0 && !confirm(`${m.periodLabel(game.rules, p)}に移りますか？\nタイマーは最初に戻ります。記録は残ります。`)) return
    update(g => m.goToPeriod(g, p))
  }
  return <Sheet title="時計の調整" onClose={onClose}>
    <div className="bigclock"><ClockText game={game} update={update} /></div>
    <div className="adjust">{([[-60, '-1分'], [-10, '-10秒'], [-1, '-1秒'], [1, '+1秒'], [10, '+10秒'], [60, '+1分']] as const).map(([s, label]) =>
      <button key={s} onClick={() => update(g => m.adjustClock(g, s * 1000))}>{label}</button>)}</div>
    {(game.period > 1 || m.hasNextPeriod(game)) && <h3>ピリオド: {m.periodLabel(game.rules, game.period)}</h3>}
    <div className="chips">
      {game.period > 1 && game.period <= game.rules.periods && <button onClick={() => move(game.period - 1)}>{m.periodLabel(game.rules, game.period - 1)}に戻る</button>}
      {m.hasNextPeriod(game) && <button onClick={() => move(game.period + 1)}>{m.periodLabel(game.rules, game.period + 1)}へ進む</button>}
    </div>
  </Sheet>
}

/** スタッツのボタン。得点だけ色を変える */
function StatButton({ s, onPress, name }: { s: (typeof m.STATS)[number]; onPress: () => void; name?: string }) {
  return <button className={`stat ${s.points ? 'point' : ''}`} aria-label={`${name ? `${name} ` : ''}${s.label} ${s.short}`} onClick={onPress}>
    <b>{s.short}</b>{!name && <small>{s.label}</small>}
  </button>
}

/** 得点の直後に、アシストした選手を選ぶ欄。ボタンの位置がずれないよう、常に同じ高さを取る */
function AssistBar({ game, score, onPick, onSkip }: {
  game: Game; score: m.StatEvent | undefined; onPick: (id: string) => void; onSkip: () => void
}) {
  if (!score) return <div className="assist"><p>+2・+3のあと、ここでアシストを選べます</p></div>
  const { players } = game.teams[score.side]
  const label = (id: string) => { const p = players.find(x => x.id === id); return p ? m.playerLabel(p) : '' }
  return <div className="assist hot" role="group" aria-label="アシストの選択">
    <p>{label(score.playerId)}の{m.statOf(score.type).short}。アシストは？</p>
    <div>{m.assistCandidates(game, score).map(id => <button key={id} onClick={() => onPick(id)}><span>{label(id)}</span></button>)}
      <button onClick={onSkip}>なし</button></div>
  </div>
}

/** 試合の記録画面 */
export function Play({ game, update: rawUpdate }: { game: Game; update: Update }) {
  // タイマーが描画のたびに作り直されないよう、更新関数を固定する
  const raw = useRef(rawUpdate)
  raw.current = rawUpdate
  const update = useRef<Update>(fn => raw.current(fn)).current

  // iPhone横は高さが足りないため、一覧での記録は使わず専用の配置にする
  const short = useMedia('(max-height: 500px) and (min-width: 560px)')
  const wide = useMedia('(min-width: 740px)') || short
  const [grid, setGrid] = useState(() => localStorage.getItem('basket-stats-mode') === 'grid')
  const [side, setSide] = useState<Side>(0)
  const [selected, setSelected] = useState<[string | null, string | null]>([null, null])
  const [sheet, setSheet] = useState<'sub' | 'clock' | null>(null)
  const [subSide, setSubSide] = useState<Side>(0)
  const [message, setMessage] = useState('')
  const [askId, setAskId] = useState<string | null>(null)
  const [stats] = useState(() => (showFreeThrow() ? m.STATS : m.STATS.filter(s => s.type !== 'p1')))
  useWakeLock()

  // 相手が得点だけのときは、自チームの記録に画面を広く使う
  const solo = m.isScoreOnly(game.teams[1])
  const running = game.clock.startedAt !== null
  const over = !running && game.clock.leftMs <= 0
  const useGrid = wide && !short && grid
  const pid = selected[side]
  const name = (s: Side, id: string) => {
    const p = game.teams[s].players.find(x => x.id === id)
    return p ? m.playerLabel(p) : ''
  }
  const describe = (e: m.StatEvent) => {
    const s = m.statOf(e.type)
    return [m.formatClock(e.leftMs), game.teams[e.side].name, m.eventPlayer(game, e), s.points ? s.short : s.label].filter(Boolean).join(' ')
  }
  const pick = (s: Side, id: string) => {
    setSide(s)
    setSelected(cur => (s === 0 ? [id, cur[1]] : [cur[0], id]))
    setMessage(''); setAskId(null)
  }
  const record = (s: Side, id: string | null, type: StatType) => {
    if (!id || !game.teams[s].onCourt.includes(id)) return setMessage('先に選手を選んでください')
    let ask: string | null = null
    update(g => {
      const next = m.addEvent(g, s, id, type), e = next.events[next.events.length - 1]
      if ((type === 'p2' || type === 'p3') && m.assistCandidates(next, e).length) ask = e.id
      return next
    })
    setAskId(ask); setMessage('')
  }
  const assist = (id: string) => { if (askId) update(g => m.addAssist(g, askId, id)); setAskId(null) }
  const swap = (outId: string | null, inId: string) => {
    update(g => m.substitute(g, subSide, outId, inId)); setAskId(null)
    // 選択中の選手が下がったら、入った選手を選択する
    if (outId && selected[subSide] === outId) setSelected(cur => (subSide === 0 ? [inId, cur[1]] : [cur[0], inId]))
  }
  const openSub = (s: Side) => { setSubSide(s); setSheet('sub') }
  const setMode = (g: boolean) => {
    setGrid(g)
    try { localStorage.setItem('basket-stats-mode', g ? 'grid' : 'select') } catch { /* 次回の初期値に使うだけなので無視する */ }
  }
  const finish = () => {
    if (!confirm('試合を終了しますか？\n後から結果画面で記録を再開できます。')) return
    update(g => ({ ...m.stopClock(g), finished: true })); go(`result/${game.id}`)
  }

  const last = game.events.at(-1)
  const players = (s: Side) => <div className="players">
    {game.teams[s].onCourt.map(id => <button key={id} className="player" aria-pressed={side === s && selected[s] === id} onClick={() => pick(s, id)}>
      <span>{name(s, id)}</span><b>{m.playerLine(game, s, id).pts}</b></button>)}
    {wide && <button className="quiet" onClick={() => openSub(s)}>選手交代</button>}
  </div>
  const pad = <div className={stats.length === 7 ? 'pad seven' : 'pad'}>{stats.map(s => <StatButton key={s.type} s={s} onPress={() => record(side, pid, s.type)} />)}</div>
  const sideTabs = !solo && <div className="seg">{([0, 1] as Side[]).map(s =>
    <button key={s} aria-pressed={side === s} onClick={() => { setSide(s); setMessage(''); setAskId(null) }}><span>{game.teams[s].name}</span></button>)}
    {!wide && <button className="sub" onClick={() => openSub(side)}>交代</button>}</div>
  const bar = <AssistBar game={game} score={game.events.find(e => e.id === askId)} onPick={assist} onSkip={() => setAskId(null)} />

  return <div className="play">
    <div className="topbar">
      <a className="btn" href="#/">一覧</a>
      {wide && !short && <div className="seg">
        <button aria-pressed={!grid} onClick={() => setMode(false)}>選手を選んで記録</button>
        <button aria-pressed={grid} onClick={() => setMode(true)}>一覧で記録</button>
      </div>}
      {solo && !wide && <button onClick={() => openSub(0)}>選手交代</button>}
      <button onClick={finish}>試合終了</button>
    </div>
    <div className={solo ? 'board solo' : 'board'}>
      <div><span className="tname">{game.teams[0].name}</span><b>{m.teamLine(game, 0).pts}</b></div>
      <div className="timer">
        <button className="quiet" onClick={() => setSheet('clock')} aria-label="時計とピリオドを調整">{[m.periodLabel(game.rules, game.period), '調整'].filter(Boolean).join('・')}</button>
        <ClockText game={game} update={update} />
        {over && !m.hasNextPeriod(game) ? <button className="primary" onClick={finish}>試合終了</button> : over ? <button className="primary" onClick={() => update(g => m.goToPeriod(g, g.period + 1))}>{m.periodLabel(game.rules, game.period + 1)}へ</button>
          : <button className={running ? 'stop' : 'primary'} onClick={() => update(g => (g.clock.startedAt === null ? m.startClock(g) : m.stopClock(g)))}>{running ? '停止' : '開始'}</button>}
      </div>
      <div><span className="tname">{game.teams[1].name}</span><b>{m.teamLine(game, 1).pts}</b>
        {solo && <div className="opp">{stats.filter(s => s.points).map(s =>
          <button key={s.type} aria-label={`${game.teams[1].name}の得点 ${s.short}`} onClick={() => record(1, game.teams[1].onCourt[0], s.type)}>{s.short}</button>)}</div>}</div>
    </div>
    {useGrid ? <div className="gridmode">{sideTabs}{bar}
      {game.teams[side].onCourt.map(id => <div className="grow-row" key={id} style={{ '--n': stats.length } as CSSProperties}>
        <span>{name(side, id)}</span>{stats.map(s => <StatButton key={s.type} s={s} name={name(side, id)} onPress={() => record(side, id, s.type)} />)}
      </div>)}
      <button className="quiet" onClick={() => openSub(side)}>選手交代</button>
    </div> : wide ? <>{short && bar}<div className={solo ? 'wide solo' : 'wide'}>{players(0)}<div className="mid">{!short && bar}{pad}</div>{!solo && players(1)}</div></>
      : <div className="narrow">{sideTabs}{players(side)}{bar}{pad}</div>}
    <div className="logbar">
      <span aria-live="polite" className={message ? 'warn' : ''}>{message || (last ? describe(last) : '選手を選び、スタッツを押すと記録されます')}</span>
      <button onClick={() => { update(m.undoLast); setMessage(''); setAskId(null) }} disabled={!last}>取り消し</button>
    </div>
    {sheet === 'sub' && <SubSheet game={game} side={subSide} update={update} onSwap={swap} onClose={() => setSheet(null)} />}
    {sheet === 'clock' && <ClockSheet game={game} update={update} onClose={() => setSheet(null)} />}
  </div>
}
