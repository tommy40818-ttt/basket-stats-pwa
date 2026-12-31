import { describe, expect, it } from 'vitest'
import * as m from './model'
import { boxCsv, eventsCsv, makeBackup, parseBackup } from './io'

const team = (name: string, n: number): m.Team => ({
  id: name, name, starters: [], players: Array.from({ length: n }, (_, i) => ({ id: `${name}${i}`, number: String(i + 4), name: '' })),
})
const rules = { periods: 4, minutes: 10 }
const game = () => m.newGame(m.toGameTeam(team('A', 7)), m.toGameTeam(team('B', 5)), rules, 0)

describe('タイマー', () => {
  it('経過時間は時刻の差で決まり、0で止まる', () => {
    const g = m.startClock(game(), 1000)
    expect(m.remaining(g.clock, 61_000)).toBe(540_000)
    expect(m.remaining(g.clock, 9_999_999)).toBe(0)
    expect(m.stopClock(g, 61_000).clock).toEqual({ leftMs: 540_000, startedAt: null })
  })
  it('端末の時計が戻っても残り時間は増えない', () => {
    expect(m.remaining(m.startClock(game(), 5000).clock, 0)).toBe(600_000)
  })
  it('二重に開始しても開始時刻は変わらない', () => {
    expect(m.startClock(m.startClock(game(), 1000), 5000).clock.startedAt).toBe(1000)
  })
  it('動作中の調整と範囲の制限', () => {
    const g = m.adjustClock(m.startClock(game(), 0), -60_000, 10_000)
    expect(m.remaining(g.clock, 11_000)).toBe(529_000)
    expect(m.adjustClock(game(), 60_000).clock.leftMs).toBe(600_000)
  })
  it('最後のピリオドより先には進まない', () => {
    const g = m.goToPeriod(game(), 4)
    expect([g.period, m.hasNextPeriod(g)]).toEqual([4, false])
    expect(m.goToPeriod(g, 5)).toBe(g)
  })
  it('標準は6分の1ピリオド', () => {
    const g = m.newGame(m.toGameTeam(team('A', 5)), m.anonymousTeam(''), m.DEFAULT_RULES, 0)
    expect(g.clock.leftMs).toBe(360_000)
    expect(m.hasNextPeriod(g)).toBe(false)
    expect(m.periodLabel(g.rules, 1)).toBe('')
  })
  it('延長があった以前の試合も読める', () => {
    const old = { ...game(), rules: { ...rules, otMinutes: 5 }, period: 5 }
    expect(m.periodMs(old.rules, 5)).toBe(300_000)
    expect(m.periodLabel(old.rules, 5)).toBe('延長1')
    expect(parseBackup(makeBackup([], [old])).games).toEqual([old])
  })
  it('表示形式', () => {
    expect(m.formatClock(600_000)).toBe('10:00')
    expect(m.formatClock(59_001)).toBe('01:00')
    expect(m.formatClock(0)).toBe('00:00')
  })
})

describe('記録', () => {
  it('集計、取り消し、ピリオド別得点', () => {
    let g = game()
    g = m.addEvent(g, 0, 'A0', 'p3'); g = m.addEvent(g, 0, 'A0', 'reb'); g = m.addEvent(g, 1, 'B0', 'p2')
    g = m.goToPeriod(g, 2); g = m.addEvent(g, 0, 'A1', 'p1')
    expect(m.teamLine(g, 0).pts).toBe(4)
    expect(m.playerLine(g, 0, 'A0')).toMatchObject({ pts: 3, reb: 1 })
    expect(m.periodScores(g).map(x => x.score)).toEqual([[3, 2], [1, 0]])
    expect(m.teamLine(m.undoLast(g), 0).pts).toBe(3)
    expect(m.undoLast(game()).events).toEqual([])
  })
  it('アシストは得点と同じ時刻で残り、得点者本人には付かない', () => {
    let g = m.addEvent(m.startClock(game(), 0), 0, 'A0', 'p2', 10_000)
    const score = g.events[0]
    expect(m.assistCandidates(g, score)).toEqual(['A1', 'A2', 'A3', 'A4'])
    expect(m.addAssist(g, score.id, 'A0')).toBe(g)
    expect(m.addAssist(g, 'なし', 'A1')).toBe(g)
    g = m.addAssist(g, score.id, 'A1', 15_000)
    expect(g.events[1]).toMatchObject({ side: 0, playerId: 'A1', type: 'ast', period: 1, leftMs: 590_000 })
    expect(m.undoLast(g).events).toEqual([score])
  })
  it('交代しても以前の記録は残り、5人を超えない', () => {
    let g = m.addEvent(game(), 0, 'A0', 'p2')
    g = m.substitute(g, 0, 'A0', 'A5')
    expect(g.teams[0].onCourt).toEqual(['A5', 'A1', 'A2', 'A3', 'A4'])
    expect(m.playerLine(g, 0, 'A0').pts).toBe(2)
    expect(m.substitute(g, 0, null, 'A6').teams[0].onCourt).toHaveLength(5)
    expect(m.substitute(g, 0, 'A1', 'A5')).toEqual(g)
  })
  it('名簿の確認', () => {
    const p = (number: string, name: string) => ({ id: number + name, number, name })
    expect(m.rosterError([p('4', ''), p('', '佐藤')])).toBeNull()
    expect(m.rosterError([p('4', ''), p('4', '佐藤')])).toContain('重複')
    expect(m.rosterError([p(' ', '')])).toContain('空')
  })
})

describe('書き出し', () => {
  it('CSVは区切り文字と数式を安全にする', () => {
    const g = game()
    g.teams[0].players[0].name = 'a,"b'; g.teams[0].players[1].name = '=1+1'
    const csv = boxCsv(m.addEvent(g, 0, 'A0', 'p3'))
    expect(csv).toContain('A,4,"a,""b",3,0,0,0,0,0')
    expect(csv).toContain("'=1+1")
    expect(eventsCsv(m.addEvent(game(), 0, 'A0', 'p3'))).toContain('第1Q,10:00,A,#4,得点,3')
  })
  it('相手が得点だけのときは、選手別の行を出さない', () => {
    let g = m.newGame(m.toGameTeam(team('A', 5)), m.anonymousTeam(''), rules, 0)
    const id = g.teams[1].onCourt[0]
    g = m.addEvent(g, 1, id, 'p2')
    expect(m.isScoreOnly(g.teams[1])).toBe(true)
    expect(m.isScoreOnly(g.teams[0])).toBe(false)
    expect(m.assistCandidates(g, g.events[0])).toEqual([])
    expect(m.eventPlayer(g, g.events[0])).toBe('')
    expect(boxCsv(g)).toContain('相手チーム,,合計,2,,,,,\r\n')
    expect(boxCsv(g)).not.toContain('チーム全体')
    expect(eventsCsv(g)).toContain('第1Q,10:00,相手チーム,,得点,2')
    // 以前の版で得点以外も記録していた試合は、これまでどおり表に出す
    const old = m.addEvent(g, 1, id, 'reb')
    expect(m.hasOnlyScore(old, 1)).toBe(false)
    expect(boxCsv(old)).toContain('相手チーム,,合計,2,1,0,0,0,0')
  })
  it('バックアップを往復でき、壊れたものは拒否する', () => {
    const g = m.addEvent(game(), 0, 'A0', 'p3')
    expect(parseBackup(makeBackup([team('A', 2)], [g])).games).toEqual([g])
    expect(() => parseBackup('x')).toThrow()
    expect(() => parseBackup('{}')).toThrow()
    expect(() => parseBackup(JSON.stringify({ app: 'basket-stats', version: 1, teams: [], games: [{ ...g, clock: null }] }))).toThrow('壊れて')
  })
})
