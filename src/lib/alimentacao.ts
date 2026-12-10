/** Regras do registro de alimentação, compartilhadas entre a tela e a Home. */

export type RefeicaoId = 'cafe' | 'almoco' | 'jantar' | 'lanches'

export const REFEICOES: { id: RefeicaoId; nome: string }[] = [
  { id: 'cafe', nome: 'Café da manhã' },
  { id: 'almoco', nome: 'Almoço' },
  { id: 'jantar', nome: 'Jantar' },
  { id: 'lanches', nome: 'Lanches e outros' },
]
export const nomeRefeicao = (id: RefeicaoId) => REFEICOES.find(r => r.id === id)?.nome ?? 'Refeição'

/** Refeição sugerida pelo horário, para abrir o "Adicionar" já no lugar certo */
export function refeicaoDoHorario(d = new Date()): RefeicaoId {
  const h = d.getHours() + d.getMinutes() / 60
  if (h >= 4 && h < 10.5) return 'cafe'
  if (h >= 10.5 && h < 15) return 'almoco'
  if (h >= 18.5 && h < 22.5) return 'jantar'
  return 'lanches'
}

export interface Macros { kcal: number; proteina: number; carbo: number; gordura: number }
export const ZERO: Macros = { kcal: 0, proteina: 0, carbo: 0, gordura: 0 }

export function somar(itens: Partial<Macros>[]): Macros {
  return itens.reduce<Macros>((s, i) => ({
    kcal: s.kcal + Number(i.kcal ?? 0),
    proteina: s.proteina + Number(i.proteina ?? 0),
    carbo: s.carbo + Number(i.carbo ?? 0),
    gordura: s.gordura + Number(i.gordura ?? 0),
  }), { ...ZERO })
}

export const META_KCAL_PADRAO = 2000

/** A meta do profissional (plano de dieta) vale sobre a do aluno. */
export function metaKcal(planoKcal: number | null | undefined, propria: number | null | undefined) {
  if (planoKcal && planoKcal > 0) return { kcal: planoKcal, origem: 'profissional' as const }
  if (propria && propria > 0) return { kcal: propria, origem: 'aluno' as const }
  return { kcal: META_KCAL_PADRAO, origem: 'padrao' as const }
}

/** 1234.6 → "1.235" */
export const fmtKcal = (n: number) => Math.round(n).toLocaleString('pt-BR')
/** 12.34 → "12,3" · 12 → "12" */
export const fmtG = (n: number) => (Math.round(n * 10) / 10).toLocaleString('pt-BR', { maximumFractionDigits: 1 })
/** "1,5" → 1.5 */
export const lerNumero = (s: string) => Number(String(s).replace(/\s/g, '').replace(',', '.'))
