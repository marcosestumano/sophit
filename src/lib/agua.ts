/** Regras da ingestão hídrica, compartilhadas entre a tela de água e a Home. */

/** Meta quando nem o profissional nem o aluno definiram uma */
export const META_PADRAO_ML = 2000

/** Sugestão comum: 35 ml por kg de peso corporal, arredondada para 50 ml */
export function sugestaoPorPeso(pesoKg: number | null | undefined): number | null {
  if (!pesoKg || pesoKg <= 0) return null
  return Math.round((pesoKg * 35) / 50) * 50
}

/** A meta do profissional (litros no plano de dieta) vale sobre a do aluno. */
export function metaAgua(aguaLitrosPlano: number | null | undefined, metaPropriaMl: number | null | undefined) {
  if (aguaLitrosPlano && aguaLitrosPlano > 0) return { ml: Math.round(Number(aguaLitrosPlano) * 1000), origem: 'profissional' as const }
  if (metaPropriaMl && metaPropriaMl > 0) return { ml: metaPropriaMl, origem: 'aluno' as const }
  return { ml: META_PADRAO_ML, origem: 'padrao' as const }
}

/** 1500 → "1.500" */
export const fmtMl = (ml: number) => Math.round(ml).toLocaleString('pt-BR')

/** 1500 → "1,5" (litros, sem zeros sobrando) */
export const fmtL = (ml: number) => (Math.round(ml / 100) / 10).toLocaleString('pt-BR')
