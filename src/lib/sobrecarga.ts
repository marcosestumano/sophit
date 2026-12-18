// ============================================================
// Sobrecarga progressiva — cálculos puros (sem Supabase, sem React)
//
// Volume de carga (VL) = séries × reps × carga
//   ex.: 3 × 8 × 50 kg = 1200 kg
//
// Meta da próxima sessão = carga atual × (1 + p)
//   p = 5% compostos de membros inferiores
//   p = 2% isoladores e membros superiores
//   A categoria escolhida no treino vence; senão, sai do nome. Se nem o nome
//   deixar claro, fica "indefinida": não chuta 2%, só não calcula meta.
//
// A análise é por EXERCÍCIO, sessão a sessão (cada dia em que o aluno
// registrou a execução). O mesmo exercício em treinos de meses diferentes
// é tratado como um só, para enxergar a progressão de longo prazo.
// ============================================================

export type Categoria = 'composto_inferior' | 'composto_superior' | 'isolado'

/** Taxa de progressão p por categoria (ajuste aqui se quiser mudar a regra). */
export const TAXAS: Record<Categoria, number> = {
  composto_inferior: 0.05,
  composto_superior: 0.02,
  isolado: 0.02,
}

export const CATEGORIAS: Categoria[] = ['composto_inferior', 'composto_superior', 'isolado']

/** De onde veio a categoria: escolhida no treino, reconhecida pelo nome, ou ninguém sabe. */
export type OrigemCategoria = 'definida' | 'nome' | 'indefinida'

export const NOME_CATEGORIA: Record<Categoria, string> = {
  composto_inferior: 'Composto inferior',
  composto_superior: 'Composto superior',
  isolado: 'Isolador',
}

/** Um aumento de até 2 kg é o menor salto possível na prática (par de anilhas de 1 kg). */
export const INCREMENTO_MINIMO_KG = 2

/** Abaixo de ±0,5% consideramos que a sessão "manteve". */
const TOLERANCIA = 0.005

/** Sessões seguidas sem sobrecarga para considerar platô. */
export const SESSOES_PLATO = 3

export interface RegistroSobrecarga {
  id?: string
  /** null quando o treino foi excluído (o histórico de cargas é mantido) */
  treino_id: string | null
  exercicio_nome: string
  carga: number | string
  series: number | null
  reps: string | null
  data_registro: string // yyyy-MM-dd
  created_at?: string
}

export type StatusSessao =
  | 'primeira'  // sem sessão anterior para comparar
  | 'regrediu'
  | 'manteve'
  | 'progrediu' // progrediu, mas sem categoria não dá para comparar com p
  | 'abaixo'    // progrediu, mas menos que p
  | 'na_meta'   // progrediu entre p e 2p (ou o menor salto possível)
  | 'acima'     // progrediu mais que 2p — conferir técnica / recuperação

export interface Sessao {
  data: string
  carga: number
  series: number | null
  reps: number | null
  repsTexto: string | null
  repsEstimadas: boolean   // veio de uma faixa tipo "8-12" (usamos a média)
  volume: number | null    // séries × reps × carga
  e1rm: number | null      // 1RM estimado (Epley): carga × (1 + reps/30)
  deltaCarga: number | null   // fração vs sessão anterior (0.05 = +5%)
  deltaVolume: number | null
  /** Sobrecarga usada no status: pela carga se ela subiu; senão pelo volume (reps/séries). */
  progresso: number | null
  via: 'carga' | 'volume' | null
  status: StatusSessao
  metaProxima: number | null // carga × (1 + p) — null sem categoria
}

export interface ResumoExercicio {
  chave: string
  nome: string
  categoria: Categoria | null
  origem: OrigemCategoria
  p: number | null
  sessoes: Sessao[]
  ultima: Sessao
  /** Taxa real média por sessão da carga (composta) — compare direto com p. */
  taxaPorSessao: number | null
  /** Taxa real média por semana da carga (composta), do 1º ao último registro. */
  taxaSemanal: number | null
  /** Taxa de 1RM estimado por semana — compara mesmo quando as reps mudam. */
  taxaSemanalE1rm: number | null
  sessoesSemProgresso: number // seguidas, a partir da última
  emPlato: boolean
  /** % de sessões (após a 1ª) em que houve sobrecarga. */
  aderencia: number | null
  metaProxima: number | null
  metaArredondada: number | null
  melhorVolume: number | null
}

export interface SemanaVolume {
  inicio: string // segunda-feira yyyy-MM-dd
  volume: number
  sessoes: number
}

export interface ResumoGeral {
  exercicios: ResumoExercicio[]
  semanas: SemanaVolume[]
  volumeSemanaAtual: number
  volumeSemanaAnterior: number
  deltaVolumeSemana: number | null
  sessoesComparaveis: number
  sessoesComSobrecarga: number
  progredindo: number
  mantendo: number
  regredindo: number
  emPlato: number
  semCategoria: number
}

// ── Utilidades ───────────────────────────────────────────────

export function normalizar(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

const ISOLADOS = [
  'cadeira', 'extensora', 'flexora', 'panturrilha', 'gemeos', 'abdutor', 'adutor',
  'rosca', 'bicep', 'tricep', 'elevacao lateral', 'elevacao frontal', 'crucifixo',
  'voador', 'peck deck', 'fly', 'kickback', 'coice', 'encolhimento', 'abdominal',
  'prancha', 'face pull', 'pullover', 'pull over', 'gluteo no cabo', 'gluteo 4 apoios',
]
const COMPOSTOS_INFERIORES = [
  'agachamento', 'agacho', 'squat', 'leg press', 'legpress', 'leg 45', 'terra', 'deadlift',
  'stiff', 'rdl', 'hack', 'bulgaro', 'afundo', 'avanco', 'passada', 'lunge',
  'hip thrust', 'elevacao pelvica', 'step up', 'subida no banco', 'sumo', 'good morning',
  'pistol', 'sissy',
]
const COMPOSTOS_SUPERIORES = [
  'supino', 'remada', 'puxada', 'pulldown', 'barra fixa', 'desenvolvimento', 'paralela',
  'mergulho', 'flexao de braco', 'push press', 'arremesso', 'chin up', 'pull up', 'militar',
]

/**
 * Reconhece a categoria pelo nome. Ordem: compostos inferiores > isoladores > compostos superiores.
 * Devolve null quando o nome não deixa claro — aí o profissional precisa escolher no treino.
 */
export function classificarExercicio(nome: string): Categoria | null {
  const n = normalizar(nome)
  // "elevação pélvica" e "stiff" vêm antes para não cair em "elevação lateral" etc.
  if (COMPOSTOS_INFERIORES.some(k => n.includes(k))) return 'composto_inferior'
  if (ISOLADOS.some(k => n.includes(k))) return 'isolado'
  if (COMPOSTOS_SUPERIORES.some(k => n.includes(k))) return 'composto_superior'
  return null
}

export function ehCategoria(v: unknown): v is Categoria {
  return typeof v === 'string' && (CATEGORIAS as string[]).includes(v)
}

/** Categoria escolhida no treino vence; senão, pelo nome; senão, indefinida. */
export function resolverCategoria(nome: string, definida?: string | null): { categoria: Categoria | null; origem: OrigemCategoria } {
  if (ehCategoria(definida)) return { categoria: definida, origem: 'definida' }
  const pelo = classificarExercicio(nome)
  return pelo ? { categoria: pelo, origem: 'nome' } : { categoria: null, origem: 'indefinida' }
}

/**
 * Lê as categorias escolhidas nos treinos (lista_exercicios[].categoria), por nome normalizado.
 * Se o mesmo exercício aparece em vários treinos, vale o mais recente.
 */
export function mapaCategorias(
  treinos: { mes_referencia?: string | null; data_atribuicao?: string | null; lista_exercicios?: any[] | null }[],
): Record<string, Categoria> {
  const ordenados = [...treinos].sort((a, b) =>
    (a.mes_referencia ?? '').localeCompare(b.mes_referencia ?? '') ||
    (a.data_atribuicao ?? '').localeCompare(b.data_atribuicao ?? ''))
  const mapa: Record<string, Categoria> = {}
  for (const t of ordenados) {
    for (const ex of t.lista_exercicios ?? []) {
      if (ex?.nome && ehCategoria(ex.categoria)) mapa[normalizar(ex.nome)] = ex.categoria
    }
  }
  return mapa
}

/** "10" → 10 · "8-12" → 10 (estimado) · "12/10/8" → 10 (estimado) · "falha" → null */
export function parseReps(reps: string | null | undefined): { valor: number | null; estimado: boolean } {
  if (!reps) return { valor: null, estimado: false }
  const nums = (String(reps).match(/\d+(?:[.,]\d+)?/g) ?? []).map(x => Number(x.replace(',', '.'))).filter(x => x > 0)
  if (nums.length === 0) return { valor: null, estimado: false }
  const media = nums.reduce((a, b) => a + b, 0) / nums.length
  return { valor: Math.round(media * 10) / 10, estimado: nums.length > 1 }
}

export function volumeCarga(series: number | null, reps: number | null, carga: number): number | null {
  if (!series || !reps || !carga) return null
  return series * reps * carga
}

export function e1rmEpley(carga: number, reps: number | null): number | null {
  if (!carga || !reps) return null
  return carga * (1 + reps / 30)
}

/** Arredonda para cima ao próximo 0,5 kg (o que dá para montar na barra/máquina). */
export function arredondarCarga(kg: number, passo = 0.5): number {
  return Math.ceil(kg / passo - 1e-9) * passo
}

function rel(atual: number | null, anterior: number | null): number | null {
  if (atual == null || anterior == null || anterior === 0) return null
  return atual / anterior - 1
}

function diasEntre(a: string, b: string): number {
  const [y1, m1, d1] = a.split('-').map(Number)
  const [y2, m2, d2] = b.split('-').map(Number)
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000)
}

/** Segunda-feira da semana de uma data yyyy-MM-dd. */
export function inicioSemana(data: string): string {
  const [y, m, d] = data.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  const dow = (dt.getUTCDay() + 6) % 7 // seg = 0
  dt.setUTCDate(dt.getUTCDate() - dow)
  return dt.toISOString().slice(0, 10)
}

function addDias(data: string, n: number): string {
  const [y, m, d] = data.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + n))
  return dt.toISOString().slice(0, 10)
}

export function classificarProgresso(
  progresso: number | null, p: number | null, aumentoKg: number,
): StatusSessao {
  if (progresso == null) return 'primeira'
  if (progresso < -TOLERANCIA) return 'regrediu'
  if (progresso <= TOLERANCIA) return 'manteve'
  if (p == null) return 'progrediu'
  // 90% da meta já conta: 52,5 → 55 kg é +4,8%, o salto real de anilha para "5%".
  if (progresso < p * 0.9) return 'abaixo'
  // Em cargas leves, o menor salto possível já passa de 2p (10 → 12 kg = 20%).
  if (progresso > 2 * p && aumentoKg > INCREMENTO_MINIMO_KG) return 'acima'
  return 'na_meta'
}

// ── Análise por exercício ────────────────────────────────────

/** Um registro por dia: se o aluno salvou duas vezes, vale o último. */
function umPorDia(regs: RegistroSobrecarga[]): RegistroSobrecarga[] {
  const porDia = new Map<string, RegistroSobrecarga>()
  const ordenados = [...regs].sort((a, b) =>
    a.data_registro.localeCompare(b.data_registro) || (a.created_at ?? '').localeCompare(b.created_at ?? ''))
  for (const r of ordenados) porDia.set(r.data_registro, r)
  return Array.from(porDia.values()).sort((a, b) => a.data_registro.localeCompare(b.data_registro))
}

export function analisarExercicio(
  nome: string, regs: RegistroSobrecarga[], categoriaDefinida?: string | null,
): ResumoExercicio | null {
  const dias = umPorDia(regs).filter(r => Number(r.carga) > 0)
  if (dias.length === 0) return null

  const { categoria, origem } = resolverCategoria(nome, categoriaDefinida)
  const p = categoria ? TAXAS[categoria] : null
  const sessoes: Sessao[] = []

  for (const r of dias) {
    const carga = Number(r.carga)
    const { valor: reps, estimado } = parseReps(r.reps)
    const series = r.series ?? null
    const volume = volumeCarga(series, reps, carga)
    const ant = sessoes[sessoes.length - 1]
    const deltaCarga = ant ? rel(carga, ant.carga) : null
    const deltaVolume = ant ? rel(volume, ant.volume) : null

    let progresso: number | null = null
    let via: Sessao['via'] = null
    if (ant) {
      if (deltaCarga != null && deltaCarga > TOLERANCIA) { progresso = deltaCarga; via = 'carga' }
      else if (deltaVolume != null) { progresso = deltaVolume; via = 'volume' }
      else { progresso = deltaCarga; via = 'carga' }
    }
    const aumentoKg = ant ? carga - ant.carga : 0

    sessoes.push({
      data: r.data_registro, carga, series, reps, repsTexto: r.reps, repsEstimadas: estimado,
      volume, e1rm: e1rmEpley(carga, reps), deltaCarga, deltaVolume, progresso, via,
      status: ant ? classificarProgresso(progresso, p, via === 'carga' ? aumentoKg : 0) : 'primeira',
      metaProxima: p == null ? null : carga * (1 + p),
    })
  }

  const primeira = sessoes[0]
  const ultima = sessoes[sessoes.length - 1]
  const dias_ = diasEntre(primeira.data, ultima.data)
  const taxaComposta = (ini: number | null, fim: number | null) =>
    ini && fim && dias_ >= 7 ? Math.pow(fim / ini, 7 / dias_) - 1 : null

  let semProgresso = 0
  for (let i = sessoes.length - 1; i > 0; i--) {
    const s = sessoes[i]
    if (s.progresso != null && s.progresso > TOLERANCIA) break
    semProgresso++
  }

  const comparaveis = sessoes.filter(s => s.progresso != null)
  const comSobrecarga = comparaveis.filter(s => (s.progresso ?? 0) > TOLERANCIA).length
  const volumes = sessoes.map(s => s.volume).filter((v): v is number => v != null)

  return {
    chave: normalizar(nome),
    nome,
    categoria,
    origem,
    p,
    sessoes,
    ultima,
    taxaPorSessao: sessoes.length > 1 ? Math.pow(ultima.carga / primeira.carga, 1 / (sessoes.length - 1)) - 1 : null,
    taxaSemanal: taxaComposta(primeira.carga, ultima.carga),
    taxaSemanalE1rm: taxaComposta(primeira.e1rm, ultima.e1rm),
    sessoesSemProgresso: semProgresso,
    emPlato: semProgresso >= SESSOES_PLATO,
    aderencia: comparaveis.length ? comSobrecarga / comparaveis.length : null,
    metaProxima: ultima.metaProxima,
    metaArredondada: ultima.metaProxima == null ? null : arredondarCarga(ultima.metaProxima),
    melhorVolume: volumes.length ? Math.max(...volumes) : null,
  }
}

// ── Resumo do aluno ─────────────────────────────────────────

/** Situação do exercício pela última sessão (e platô por cima de tudo). */
export function situacao(ex: ResumoExercicio): 'plato' | 'regredindo' | 'mantendo' | 'progredindo' | 'novo' {
  if (ex.emPlato) return 'plato'
  const s = ex.ultima.status
  if (s === 'primeira') return 'novo'
  if (s === 'regrediu') return 'regredindo'
  if (s === 'manteve') return 'mantendo'
  return 'progredindo'
}

export function resumoSobrecarga(
  registros: RegistroSobrecarga[],
  opts: { hoje: string; semanas?: number; categorias?: Record<string, Categoria> },
): ResumoGeral {
  const grupos = new Map<string, { nome: string; regs: RegistroSobrecarga[] }>()
  for (const r of registros) {
    const k = normalizar(r.exercicio_nome)
    const g = grupos.get(k) ?? { nome: r.exercicio_nome.trim(), regs: [] }
    g.regs.push(r)
    grupos.set(k, g)
  }

  const exercicios: ResumoExercicio[] = []
  for (const { nome, regs } of Array.from(grupos.values())) {
    const ex = analisarExercicio(nome, regs, opts.categorias?.[normalizar(nome)])
    if (ex) exercicios.push(ex)
  }

  // Volume semanal: soma do VL de cada sessão (um registro por exercício/dia)
  const nSemanas = opts.semanas ?? 12
  const semanaAtual = inicioSemana(opts.hoje)
  const porSemana = new Map<string, SemanaVolume>()
  for (let i = nSemanas - 1; i >= 0; i--) {
    const k = addDias(semanaAtual, -7 * i)
    porSemana.set(k, { inicio: k, volume: 0, sessoes: 0 })
  }
  for (const ex of exercicios) {
    for (const s of ex.sessoes) {
      const w = porSemana.get(inicioSemana(s.data))
      if (w && s.volume != null) { w.volume += s.volume; w.sessoes++ }
    }
  }
  const semanas = Array.from(porSemana.values())
  const volumeSemanaAtual = porSemana.get(semanaAtual)?.volume ?? 0
  const volumeSemanaAnterior = porSemana.get(addDias(semanaAtual, -7))?.volume ?? 0

  const sit = exercicios.map(situacao)
  const comparaveis = exercicios.flatMap(e => e.sessoes.filter(s => s.progresso != null))

  return {
    exercicios,
    semanas,
    volumeSemanaAtual,
    volumeSemanaAnterior,
    deltaVolumeSemana: volumeSemanaAnterior > 0 ? volumeSemanaAtual / volumeSemanaAnterior - 1 : null,
    sessoesComparaveis: comparaveis.length,
    sessoesComSobrecarga: comparaveis.filter(s => (s.progresso ?? 0) > TOLERANCIA).length,
    progredindo: sit.filter(s => s === 'progredindo').length,
    mantendo: sit.filter(s => s === 'mantendo').length,
    regredindo: sit.filter(s => s === 'regredindo').length,
    emPlato: sit.filter(s => s === 'plato').length,
    semCategoria: exercicios.filter(e => e.origem === 'indefinida').length,
  }
}
