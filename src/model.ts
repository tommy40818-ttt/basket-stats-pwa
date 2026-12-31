// アプリのデータ型と、画面に依存しない計算処理

export type Side = 0 | 1
export type StatType = 'p1' | 'p2' | 'p3' | 'reb' | 'ast' | 'stl' | 'blk' | 'to'

export interface Player { id: string; number: string; name: string }
export interface Team { id: string; name: string; players: Player[]; starters: string[] }
export interface GameTeam { teamId: string | null; name: string; players: Player[]; onCourt: string[] }
export interface StatEvent {
  id: string; side: Side; playerId: string; type: StatType
  period: number; leftMs: number; at: number
}
/** otMinutesは延長があった以前の版の試合にだけ入っている */
export interface Rules { periods: number; minutes: number; otMinutes?: number }
export const DEFAULT_RULES: Rules = { periods: 1, minutes: 6 }
export interface Clock { leftMs: number; startedAt: number | null }
export interface Game {
  id: string; createdAt: number; finished: boolean; rules: Rules
  teams: [GameTeam, GameTeam]; period: number; clock: Clock; events: StatEvent[]
}

export const STATS: { type: StatType; short: string; label: string; points: number }[] = [
  { type: 'p1', short: '+1', label: '得点', points: 1 },
  { type: 'p2', short: '+2', label: '得点', points: 2 },
  { type: 'p3', short: '+3', label: '得点', points: 3 },
  { type: 'reb', short: 'REB', label: 'リバウンド', points: 0 },
  { type: 'ast', short: 'AST', label: 'アシスト', points: 0 },
  { type: 'stl', short: 'STL', label: 'スティール', points: 0 },
  { type: 'blk', short: 'BLK', label: 'ブロック', points: 0 },
  { type: 'to', short: 'TO', label: 'ターンオーバー', points: 0 },
]
export const statOf = (type: StatType) => STATS.find(s => s.type === type)!

export const MAX_ON_COURT = 5

/** 重複しないIDを作る(http接続でも動くようrandomUUIDは使わない) */
export function newId(): string {
  const b = crypto.getRandomValues(new Uint8Array(12))
  return Array.from(b, x => x.toString(16).padStart(2, '0')).join('')
}

/** 「#4 佐藤」のような表示名を作る。番号か名前の片方だけでもよい */
export function playerLabel(p: Player): string {
  return [p.number && `#${p.number}`, p.name].filter(Boolean).join(' ')
}

/** 選手一覧の入力ミスを調べ、問題があれば文言を返す */
export function rosterError(players: Player[]): string | null {
  const seen = new Set<string>()
  for (const p of players) {
    if (!p.number.trim() && !p.name.trim()) return '番号も名前も空の選手がいます'
    const n = p.number.trim()
    if (n && seen.has(n)) return `背番号 ${n} が重複しています`
    if (n) seen.add(n)
  }
  return null
}

/** 登録チームを、試合用のコピーに変換する。後で名簿を変えても過去の試合は変わらない */
export function toGameTeam(team: Team): GameTeam {
  const valid = team.starters.filter(id => team.players.some(p => p.id === id))
  const onCourt = valid.length ? valid : team.players.map(p => p.id)
  return { teamId: team.id, name: team.name, players: team.players.map(p => ({ ...p })), onCourt: onCourt.slice(0, MAX_ON_COURT) }
}

/** 選手を登録しない相手チーム。チーム全体で1人として記録する */
export function anonymousTeam(name: string): GameTeam {
  const id = newId()
  return { teamId: null, name: name.trim() || '相手チーム', players: [{ id, number: '', name: 'チーム全体' }], onCourt: [id] }
}

/** 選手を登録せず、得点だけを記録するチームかどうか */
export const isScoreOnly = (t: GameTeam) => t.teamId === null && t.players.length === 1

/** 結果に選手別の表が要らないチームかどうか。得点以外の記録があれば表を出す */
export function hasOnlyScore(g: Game, side: Side): boolean {
  return isScoreOnly(g.teams[side]) && g.events.every(e => e.side !== side || statOf(e.type).points > 0)
}

/** 記録した選手の表示名。得点だけのチームでは空にする */
export function eventPlayer(g: Game, e: StatEvent): string {
  const t = g.teams[e.side], p = t.players.find(x => x.id === e.playerId)
  return p && !isScoreOnly(t) ? playerLabel(p) : ''
}

/** そのピリオドの試合時間(ミリ秒) */
export function periodMs(rules: Rules, period: number): number {
  return (period > rules.periods ? rules.otMinutes ?? rules.minutes : rules.minutes) * 60_000
}

/** ピリオドの表示名。1ピリオドだけの試合では区別が要らないので空にする */
export function periodLabel(rules: Rules, period: number): string {
  if (period > rules.periods) return `延長${period - rules.periods}`
  if (rules.periods === 1) return ''
  if (rules.periods === 2) return period === 1 ? '前半' : '後半'
  return `第${period}Q`
}

/** 新しい試合を作る */
export function newGame(home: GameTeam, away: GameTeam, rules: Rules, now = Date.now()): Game {
  return {
    id: newId(), createdAt: now, finished: false, rules, teams: [home, away],
    period: 1, clock: { leftMs: periodMs(rules, 1), startedAt: null }, events: [],
  }
}

/** 残り時間。開始時刻との差で計算するため、画面を離れてもずれない */
export function remaining(clock: Clock, now = Date.now()): number {
  if (clock.startedAt === null) return clock.leftMs
  return Math.min(clock.leftMs, Math.max(0, clock.leftMs - (now - clock.startedAt)))
}

/** 残り時間を「06:42」の形にする */
export function formatClock(ms: number): string {
  const s = Math.ceil(ms / 1000)
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

/** タイマーを開始する */
export function startClock(g: Game, now = Date.now()): Game {
  if (g.clock.startedAt !== null || g.clock.leftMs <= 0) return g
  return { ...g, clock: { ...g.clock, startedAt: now } }
}

/** タイマーを止め、その時点の残り時間を確定する */
export function stopClock(g: Game, now = Date.now()): Game {
  if (g.clock.startedAt === null) return g
  return { ...g, clock: { leftMs: remaining(g.clock, now), startedAt: null } }
}

/** タイマーを手動で増減する。範囲は0からピリオドの長さまで */
export function adjustClock(g: Game, deltaMs: number, now = Date.now()): Game {
  const left = Math.min(periodMs(g.rules, g.period), Math.max(0, remaining(g.clock, now) + deltaMs))
  return { ...g, clock: { leftMs: left, startedAt: g.clock.startedAt !== null && left > 0 ? now : null } }
}

/** 次のピリオドがあるかどうか */
export const hasNextPeriod = (g: Game) => g.period < g.rules.periods

/** ピリオドを移動し、タイマーをそのピリオドの最初に戻す */
export function goToPeriod(g: Game, period: number): Game {
  if (period < 1 || period > g.rules.periods) return g
  return { ...g, period, clock: { leftMs: periodMs(g.rules, period), startedAt: null } }
}

/** スタッツを1件記録する */
export function addEvent(g: Game, side: Side, playerId: string, type: StatType, now = Date.now()): Game {
  const e: StatEvent = { id: newId(), side, playerId, type, period: g.period, leftMs: remaining(g.clock, now), at: now }
  return { ...g, events: [...g.events, e] }
}

/** 得点にアシストを付ける。時計が進んでいても、得点と同じ時刻で残す */
export function addAssist(g: Game, scoreId: string, playerId: string, now = Date.now()): Game {
  const score = g.events.find(e => e.id === scoreId)
  if (!score || score.playerId === playerId) return g
  return { ...g, events: [...g.events, { ...score, id: newId(), playerId, type: 'ast', at: now }] }
}

/** アシストを選べる選手。コート上の、得点者以外の味方 */
export function assistCandidates(g: Game, score: StatEvent): string[] {
  return g.teams[score.side].onCourt.filter(id => id !== score.playerId)
}

/** 直前の記録を取り消す */
export function undoLast(g: Game): Game {
  return g.events.length ? { ...g, events: g.events.slice(0, -1) } : g
}

/** 指定した記録を削除する */
export function removeEvent(g: Game, id: string): Game {
  return { ...g, events: g.events.filter(e => e.id !== id) }
}

/** 片方のチームだけを書き換える */
function withTeam(g: Game, side: Side, fn: (t: GameTeam) => GameTeam): Game {
  const teams: [GameTeam, GameTeam] = [g.teams[0], g.teams[1]]
  teams[side] = fn(teams[side])
  return { ...g, teams }
}

/** 選手交代。outが無ければ空き枠に入れる */
export function substitute(g: Game, side: Side, outId: string | null, inId: string): Game {
  return withTeam(g, side, t => {
    if (t.onCourt.includes(inId) || !t.players.some(p => p.id === inId)) return t
    if (outId) return { ...t, onCourt: t.onCourt.map(id => (id === outId ? inId : id)) }
    return t.onCourt.length < MAX_ON_COURT ? { ...t, onCourt: [...t.onCourt, inId] } : t
  })
}

/** 試合中に登録漏れの選手を追加する */
export function addGamePlayer(g: Game, side: Side, player: Player): Game {
  return withTeam(g, side, t => ({
    ...t, players: [...t.players, player],
    onCourt: t.onCourt.length < MAX_ON_COURT ? [...t.onCourt, player.id] : t.onCourt,
  }))
}

export interface Line { pts: number; reb: number; ast: number; stl: number; blk: number; to: number }

/** 記録の一覧から、得点と各スタッツの合計を出す */
export function totals(events: StatEvent[]): Line {
  const line: Line = { pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, to: 0 }
  for (const e of events) {
    if (e.type === 'p1' || e.type === 'p2' || e.type === 'p3') line.pts += statOf(e.type).points
    else line[e.type]++
  }
  return line
}
export const teamLine = (g: Game, side: Side) => totals(g.events.filter(e => e.side === side))
export const playerLine = (g: Game, side: Side, id: string) =>
  totals(g.events.filter(e => e.side === side && e.playerId === id))

/** ピリオドごとの得点。まだ始まっていないピリオドは含めない */
export function periodScores(g: Game): { period: number; score: [number, number] }[] {
  const last = Math.max(g.period, ...g.events.map(e => e.period))
  return Array.from({ length: last }, (_, i) => {
    const ev = g.events.filter(e => e.period === i + 1)
    return { period: i + 1, score: [totals(ev.filter(e => e.side === 0)).pts, totals(ev.filter(e => e.side === 1)).pts] }
  })
}
