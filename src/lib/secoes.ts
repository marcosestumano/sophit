/**
 * Blocos do treino (livres): o profissional cria quantos quiser, dá o título e escolhe o tipo.
 *  - 'carga'   → o aluno registra carga em cada exercício (entra na progressão/evolução)
 *  - 'preparo' → o aluno só marca como feito (mobilidade, ativação, alongamento...)
 *
 * No banco, treinos.lista_exercicios continua uma lista simples; cada exercício leva
 * bloco_id, bloco (título) e bloco_tipo. A ordem dos blocos é a ordem em que aparecem.
 * Exercícios antigos usam `secao` (mobilidade/ativacao/treino) e são convertidos aqui.
 */

import type { Categoria } from '@/lib/sobrecarga'

export type TipoBloco = 'preparo' | 'carga'

export interface ExercicioForm {
  /**
   * Id fixo do exercício dentro do treino. Não muda quando o profissional renomeia,
   * e é o que permite levar o histórico de cargas junto (ver renomeacoesExercicios).
   */
  ex_id?: string
  nome: string
  series: number
  reps: string
  carga?: string
  observacoes?: string
  /** Tipo para a sobrecarga progressiva ('' = automático pelo nome). Só em blocos com carga. */
  categoria?: Categoria | ''
  /**
   * Id do conjugado (bi-set, tri-set...). Exercícios do mesmo bloco com o mesmo id
   * são executados juntos, em rodadas, e salvos num registro só. '' = exercício solto.
   */
  conjugado?: string
  /** Animação de execução: '' automático pelo nome, 'nenhuma', ou id do catálogo. Só em blocos com carga. */
  animacao?: string
}

export interface ExercicioSalvo extends ExercicioForm {
  bloco_id?: string
  bloco?: string
  bloco_tipo?: TipoBloco
  /** legado (antes dos blocos livres) */
  secao?: string
}

export interface BlocoForm {
  id: string
  titulo: string
  tipo: TipoBloco
  exercicios: ExercicioForm[]
}

export interface InfoBloco { id: string; titulo: string; tipo: TipoBloco }

const LEGADO: Record<string, InfoBloco> = {
  mobilidade: { id: 'mobilidade', titulo: 'Mobilidade', tipo: 'preparo' },
  ativacao: { id: 'ativacao', titulo: 'Ativação', tipo: 'preparo' },
  treino: { id: 'treino', titulo: 'Treino', tipo: 'carga' },
}

/** Sugestões rápidas ao criar um bloco. */
export const SUGESTOES_BLOCO: { titulo: string; tipo: TipoBloco }[] = [
  { titulo: 'Mobilidade', tipo: 'preparo' },
  { titulo: 'Ativação', tipo: 'preparo' },
  { titulo: 'Aquecimento', tipo: 'preparo' },
  { titulo: 'Treino', tipo: 'carga' },
  { titulo: 'Core', tipo: 'carga' },
  { titulo: 'Alongamento', tipo: 'preparo' },
]

export function novoId(): string {
  return 'b' + Math.random().toString(36).slice(2, 10)
}

export function novoExId(): string {
  return 'e' + Math.random().toString(36).slice(2, 10)
}

export function infoBloco(ex: Partial<ExercicioSalvo>): InfoBloco {
  if (ex.bloco_id) {
    return { id: ex.bloco_id, titulo: ex.bloco?.trim() || 'Bloco', tipo: ex.bloco_tipo === 'preparo' ? 'preparo' : 'carga' }
  }
  return LEGADO[ex.secao === 'mobilidade' || ex.secao === 'ativacao' ? ex.secao : 'treino']
}

export function registraCarga(ex: Partial<ExercicioSalvo>): boolean {
  return infoBloco(ex).tipo === 'carga'
}

/** Agrupa por bloco na ordem em que aparecem, guardando o índice original de cada exercício. */
export function agruparBlocos<T extends Partial<ExercicioSalvo>>(lista: T[]) {
  const grupos: (InfoBloco & { itens: { item: T; index: number }[] })[] = []
  lista.forEach((item, index) => {
    const info = infoBloco(item)
    let g = grupos.find(x => x.id === info.id)
    if (!g) { g = { ...info, itens: [] }; grupos.push(g) }
    g.itens.push({ item, index })
  })
  return grupos
}

const limparExercicio = ({ ex_id, nome, series, reps, carga, observacoes, categoria, conjugado, animacao }: ExercicioSalvo): ExercicioForm =>
  ({ ex_id: ex_id || novoExId(), nome, series: Number(series) || 1, reps: reps ?? '', carga: carga ?? '', observacoes: observacoes ?? '', categoria: categoria ?? '', conjugado: conjugado ?? '', animacao: animacao ?? '' })

/** Lista salva → blocos do formulário. */
export function listaParaBlocos(lista: ExercicioSalvo[] | null | undefined): BlocoForm[] {
  return agruparBlocos(lista ?? []).map(g => ({
    id: g.id, titulo: g.titulo, tipo: g.tipo,
    exercicios: g.itens.map(({ item }) => limparExercicio(item)),
  }))
}

/** Blocos do formulário → lista salva (blocos vazios são descartados). */
export function blocosParaLista(blocos: BlocoForm[]): ExercicioSalvo[] {
  return blocos.filter(b => b.exercicios.length > 0).flatMap(b => {
    // conjugado só vale em bloco com carga e com pelo menos 2 exercícios no grupo
    const tamanho = contarConjugados(b.exercicios)
    return b.exercicios.map(e => {
      // categoria vazia (automático) ou em bloco de preparo não vai para o banco
      const { categoria, conjugado, animacao, ...resto } = limparExercicio(e)
      return {
        ...resto,
        // espaço sobrando no nome vira "outro exercício" na busca do histórico
        nome: resto.nome.trim(),
        ...(b.tipo === 'carga' && categoria ? { categoria } : {}),
        // animação vazia (automática) não vai para o banco
        ...(b.tipo === 'carga' && animacao ? { animacao } : {}),
        ...(b.tipo === 'carga' && conjugado && (tamanho.get(conjugado) ?? 0) >= 2 ? { conjugado } : {}),
        bloco_id: b.id, bloco: b.titulo.trim(), bloco_tipo: b.tipo,
      }
    })
  })
}

export function novoExercicio(tipo: TipoBloco): ExercicioForm {
  return tipo === 'carga'
    ? { ex_id: novoExId(), nome: '', series: 3, reps: '10-12', carga: '', observacoes: '', categoria: '', animacao: '' }
    : { ex_id: novoExId(), nome: '', series: 2, reps: '30s', carga: '', observacoes: '', categoria: '', animacao: '' }
}

export function novoBloco(titulo: string, tipo: TipoBloco, comExercicio = true): BlocoForm {
  return { id: novoId(), titulo, tipo, exercicios: comExercicio ? [novoExercicio(tipo)] : [] }
}

export function blocosPadrao(): BlocoForm[] {
  return [novoBloco('Mobilidade', 'preparo'), novoBloco('Treino', 'carga')]
}

/**
 * Compara o treino antes e depois da edição (pelo ex_id) e devolve os exercícios renomeados.
 * `de` é o nome exatamente como estava salvo (é o que está em progressao_exercicios / treino_checks).
 * Fica de fora quando um exercício novo (ou que já tinha esse nome) passa a usar o nome antigo,
 * porque aí não dá para saber de quem é cada registro.
 */
export function renomeacoesExercicios(antes: BlocoForm[], depois: BlocoForm[]): { de: string; para: string }[] {
  const nomeAntigo = new Map<string, string>()
  for (const b of antes) for (const e of b.exercicios) if (e.ex_id && e.nome) nomeAntigo.set(e.ex_id, e.nome)
  const novos = depois.flatMap(b => b.exercicios)
  const out: { de: string; para: string }[] = []
  const usados = new Set<string>()
  for (const e of novos) {
    const de = e.ex_id ? nomeAntigo.get(e.ex_id) : undefined
    const para = e.nome.trim()
    if (!de || !para || de === para || usados.has(de)) continue
    // Outro exercício passou a usar o nome antigo: se ele é novo (ou já tinha esse nome),
    // não dá para saber de quem são os registros → não mexe. Troca A↔B entre existentes é ok.
    const disputa = novos.some(o => o !== e && o.nome.trim() === de.trim() &&
      (!o.ex_id || !nomeAntigo.has(o.ex_id) || nomeAntigo.get(o.ex_id) === de))
    if (disputa) continue
    usados.add(de)
    out.push({ de, para })
  }
  return out
}

/** Chave do check diário de um exercício de preparo (treino_checks.secao guarda o id do bloco). */
export function chaveCheck(ex: Partial<ExercicioSalvo>): string {
  return `${infoBloco(ex).id}|${ex.nome}`
}

/**
 * Junta registros de carga e checks de preparo numa lista única
 * { treino_id, data_registro }, mais recente primeiro (formato usado na Home e em Meus treinos).
 */
export function juntarAtividade(
  progressoes: { treino_id: string; data_registro: string }[],
  checks: { treino_id: string; data: string }[],
) {
  return [...progressoes, ...checks.map(c => ({ treino_id: c.treino_id, data_registro: c.data }))]
    .sort((a, b) => b.data_registro.localeCompare(a.data_registro))
}

/** Número do bloco no estilo "#01", "#02"... (índice começando em 0). */
export function numeroBloco(i: number): string {
  return `#${String(i + 1).padStart(2, '0')}`
}


// ── Conjugados (bi-set, tri-set, circuito) ─────────────────

/** Quantos exercícios há em cada conjugado (por id). */
export function contarConjugados(lista: { conjugado?: string }[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const e of lista) if (e.conjugado) m.set(e.conjugado, (m.get(e.conjugado) ?? 0) + 1)
  return m
}

/** Nome do conjugado pelo número de exercícios. */
export function nomeConjugado(qtd: number): string {
  return qtd === 2 ? 'Bi-set' : qtd === 3 ? 'Tri-set' : 'Circuito'
}

/** Letra de cada conjugado na ordem em que aparece (A, B, C...). Só grupos com 2+ exercícios. */
export function letrasConjugados(lista: { conjugado?: string }[]): Map<string, string> {
  const tamanho = contarConjugados(lista)
  const letras = new Map<string, string>()
  for (const e of lista) {
    if (e.conjugado && (tamanho.get(e.conjugado) ?? 0) >= 2 && !letras.has(e.conjugado)) {
      letras.set(e.conjugado, String.fromCharCode(65 + letras.size))
    }
  }
  return letras
}

export type Unidade<T> =
  | { tipo: 'simples'; item: T; index: number }
  | { tipo: 'conjugado'; id: string; letra: string; itens: { item: T; index: number }[] }

/**
 * Agrupa os exercícios de um bloco em unidades de execução: exercício solto ou conjugado.
 * O conjugado aparece na posição do primeiro exercício dele, com todos os membros juntos.
 */
export function agruparConjugados<T extends { conjugado?: string }>(itens: { item: T; index: number }[]): Unidade<T>[] {
  const tamanho = contarConjugados(itens.map(i => i.item))
  const letras = letrasConjugados(itens.map(i => i.item))
  const out: Unidade<T>[] = []
  const vistos = new Map<string, Extract<Unidade<T>, { tipo: 'conjugado' }>>()
  for (const it of itens) {
    const id = it.item.conjugado
    if (!id || (tamanho.get(id) ?? 0) < 2) { out.push({ tipo: 'simples', ...it }); continue }
    let u = vistos.get(id)
    if (!u) { u = { tipo: 'conjugado', id, letra: letras.get(id) ?? '', itens: [] }; vistos.set(id, u); out.push(u) }
    u.itens.push(it)
  }
  return out
}

/**
 * Liga (ou desliga) o exercício `i` ao seguinte. Devolve os novos ids de conjugado de todo o bloco.
 *  - Se já estão no mesmo conjugado, separa o grupo nesse ponto.
 *  - Senão, junta os dois grupos (ou cria um novo).
 * Grupos que ficam com 1 exercício só voltam a ser exercício solto.
 */
export function alternarConjugado(ids: (string | undefined)[], i: number): string[] {
  const novo = ids.map(x => x ?? '')
  const a = novo[i], b = novo[i + 1]
  if (b === undefined) return novo
  if (a && a === b) {
    const outro = 'c' + Math.random().toString(36).slice(2, 10)
    for (let k = i + 1; k < novo.length; k++) if (novo[k] === a) novo[k] = outro
  } else {
    const id = a || b || 'c' + Math.random().toString(36).slice(2, 10)
    for (let k = 0; k < novo.length; k++) if ((b && novo[k] === b) || (a && novo[k] === a)) novo[k] = id
    novo[i] = id
    novo[i + 1] = id
  }
  const tamanho = contarConjugados(novo.map(c => ({ conjugado: c })))
  return novo.map(c => (c && (tamanho.get(c) ?? 0) >= 2 ? c : ''))
}
