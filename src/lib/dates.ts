import { addDays, format, startOfWeek, subDays } from 'date-fns'

/** yyyy-MM-dd no fuso local do aparelho (não usar toISOString, que é UTC). */
export function dateKey(d: Date = new Date()): string {
  return format(d, 'yyyy-MM-dd')
}

/** Converte 'yyyy-MM-dd' em Date local (meio-dia, evita bugs de fuso). */
export function parseKey(key: string): Date {
  const [y, m, d] = key.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}

/** 7 dias (seg → dom) da semana que contém `d`. */
export function weekDays(d: Date = new Date()): Date[] {
  const start = startOfWeek(d, { weekStartsOn: 1 })
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

export const DIAS_CURTOS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']

/**
 * Máximo de dias de descanso seguidos que a sequência aguenta.
 * Passou disso, o descanso deixa de pausar e a sequência zera.
 */
export const MAX_DESCANSOS_SEGUIDOS = 3

/**
 * Sequência atual de dias consecutivos que satisfazem `done`.
 * Se hoje ainda não foi feito, conta a partir de ontem (o dia não acabou).
 * Dias de descanso (`rest`) pausam a sequência: não somam, mas também não a zeram
 * (até MAX_DESCANSOS_SEGUIDOS descansos seguidos).
 */
export function currentStreak(
  done: (key: string) => boolean,
  today: Date = new Date(),
  rest?: (key: string) => boolean,
): number {
  let day = done(dateKey(today)) ? today : subDays(today, 1)
  let n = 0, descansos = 0
  for (let guarda = 0; guarda < 3650; guarda++) {
    const k = dateKey(day)
    if (done(k)) { n++; descansos = 0 }
    else if (rest?.(k) && descansos < MAX_DESCANSOS_SEGUIDOS) descansos++
    else break
    day = subDays(day, 1)
  }
  return n
}

/** Maior sequência dentro de um conjunto de datas (descansos pausam, como em currentStreak). */
export function bestStreak(keys: Iterable<string>, restKeys: Iterable<string> = []): number {
  const done = new Set(keys)
  const rest = new Set(restKeys)
  const sorted = Array.from(done).sort()
  if (!sorted.length) return 0
  const ultimo = sorted[sorted.length - 1]
  let best = 0, run = 0, descansos = 0
  for (let d = parseKey(sorted[0]); dateKey(d) <= ultimo; d = addDays(d, 1)) {
    const k = dateKey(d)
    if (done.has(k)) { run++; descansos = 0; best = Math.max(best, run) }
    else if (rest.has(k) && descansos < MAX_DESCANSOS_SEGUIDOS) descansos++
    else { run = 0; descansos = 0 }
  }
  return best
}

export function letraTreino(i: number): string {
  return String.fromCharCode(65 + (i % 26))
}
