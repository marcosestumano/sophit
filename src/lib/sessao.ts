/** Sessões de treino (cronômetro "Iniciar treino" → "Finalizar"). */

/** Sessão aberta há mais que isso provavelmente foi esquecida: o aluno informa a duração. */
export const LIMITE_SESSAO_SEG = 4 * 60 * 60

/** Segundos desde um ISO até agora. */
export function segundosDesde(iso: string, agora = Date.now()) {
  return Math.max(0, Math.floor((agora - new Date(iso).getTime()) / 1000))
}

/** 3125 → "52 min" · 4500 → "1h 15min" · 20 → "menos de 1 min" */
export function duracaoTexto(seg: number | null | undefined) {
  if (seg == null) return '—'
  if (seg < 60) return 'menos de 1 min'
  const h = Math.floor(seg / 3600)
  const m = Math.round((seg % 3600) / 60)
  if (h === 0) return `${m} min`
  return m === 0 ? `${h}h` : `${h}h ${String(m).padStart(2, '0')}min`
}

/** Erro do Supabase quando a tabela ainda não existe no banco. */
export function faltaMigration(msg?: string | null) {
  return !!msg && /treino_sessoes|does not exist|schema cache/i.test(msg)
}
