/**
 * Mensagens de incentivo ao registrar carga.
 * Olha o histórico do exercício + a carga que o aluno está digitando e escolhe
 * uma frase amigável. Cada situação tem várias variações; a escolha é fixa por
 * exercício + dia + situação (não fica trocando a cada tecla digitada).
 */
import { dateKey, parseKey } from '@/lib/dates'
import { TAXAS, arredondarCarga, resolverCategoria } from '@/lib/sobrecarga'

export interface RegistroCarga {
  carga: number | string
  series?: number | null
  reps?: string | null
  data_registro: string
}

export type TomIncentivo = 'subiu' | 'recorde' | 'manteve' | 'desceu' | 'primeira' | 'retorno' | 'plato' | 'lembrete'

export interface Incentivo { tom: TomIncentivo; texto: string }

/** Dias sem registrar o exercício para considerar "voltando". */
const DIAS_RETORNO = 21
/** Registros seguidos com a mesma carga para sugerir progredir. */
const REPETICOES_PLATO = 3

const nf = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })
const kg = (v: number) => `${nf.format(v)} kg`

export function hash(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}
function escolher(seed: string, opcoes: string[]) {
  return opcoes[hash(seed) % opcoes.length]
}

/** Último registro de cada dia, em ordem cronológica, só de dias anteriores a hoje. */
function sessoesPassadas(historico: RegistroCarga[], hoje: string) {
  const porDia = new Map<string, RegistroCarga>()
  for (const r of historico) {
    if (r.data_registro >= hoje) continue
    if (!Number.isFinite(Number(r.carga))) continue
    porDia.set(r.data_registro, r) // o histórico vem do mais antigo pro mais novo: fica o último do dia
  }
  return Array.from(porDia.values())
    .sort((a, b) => a.data_registro.localeCompare(b.data_registro))
    .map(r => ({ ...r, carga: Number(r.carga) }))
}

function diasDesde(data: string, hoje: string) {
  return Math.round((parseKey(hoje).getTime() - parseKey(data).getTime()) / 86_400_000)
}

/** "8 reps em todas as séries" · "3 séries de 10-12" · "" */
function descreverExecucao(series?: number | null, reps?: string | null) {
  const r = (reps ?? '').trim()
  if (!r) return ''
  const unico = /^\d+$/.test(r)
  if (unico) return series && series > 1 ? `${r} reps em todas as séries` : `${r} reps`
  return series ? `${series} séries de ${r}` : `${r} reps`
}

export function mensagemCarga(opts: {
  nome: string
  historico: RegistroCarga[]        // do mais antigo para o mais novo (pode incluir hoje)
  cargaDigitada: string | number | null | undefined
  categoria?: string | null         // tipo definido no treino (composto_inferior...)
  hoje?: string
}): Incentivo | null {
  const hoje = opts.hoje ?? dateKey()
  const passadas = sessoesPassadas(opts.historico, hoje)
  const digitada = opts.cargaDigitada === '' || opts.cargaDigitada == null ? null : Number(opts.cargaDigitada)
  const temDigitada = digitada != null && Number.isFinite(digitada) && digitada > 0
  const seed = (s: string) => `${opts.nome}|${hoje}|${s}`
  const ex = opts.nome

  // ── Primeiro registro do exercício ─────────────────────────
  if (passadas.length === 0) {
    return {
      tom: 'primeira',
      texto: escolher(seed('primeira'), [
        `Primeira vez registrando ${ex}. Escolha uma carga em que a técnica fique firme: ela vira seu ponto de partida.`,
        `Começando a contar a história do ${ex}! Capriche na execução hoje e o resto a gente acompanha.`,
        `Ainda não há registros de ${ex}. Comece com uma carga confortável e anote como foi: na próxima já dá pra comparar.`,
      ]),
    }
  }

  const ultima = passadas[passadas.length - 1]
  const cargaUltima = ultima.carga as number
  const maxAnterior = Math.max(...passadas.map(p => p.carga as number))
  const execucao = descreverExecucao(ultima.series, ultima.reps)
  const comExec = execucao ? `${execucao} com ${kg(cargaUltima)}` : `${kg(cargaUltima)}`
  const dias = diasDesde(ultima.data_registro, hoje)

  // Sugestão de próxima carga pela regra de sobrecarga (2% ou 5%)
  const { categoria } = resolverCategoria(ex, opts.categoria)
  const sugestao = categoria ? arredondarCarga(cargaUltima * (1 + TAXAS[categoria])) : null
  const sugestaoTxt = sugestao && sugestao > cargaUltima ? ` Que tal ${kg(sugestao)}?` : ''

  // Mesma carga nas últimas N sessões
  const ultimasN = passadas.slice(-REPETICOES_PLATO)
  const emPlato = ultimasN.length === REPETICOES_PLATO && ultimasN.every(p => p.carga === cargaUltima)

  // Evolução desde o começo (para variar as mensagens quando há bastante histórico)
  const primeira = passadas[0]
  const ganhoTotal = cargaUltima - (primeira.carga as number)
  const desdeQuando = parseKey(primeira.data_registro).toLocaleDateString('pt-BR', { month: 'long' })

  // ── Ainda não digitou (ou apagou): lembra o último treino ──
  if (!temDigitada) {
    if (dias >= DIAS_RETORNO) {
      return {
        tom: 'retorno',
        texto: escolher(seed('retorno'), [
          `Que bom te ver de volta no ${ex}! Faz ${dias} dias desde a última vez (${comExec}). Comece um pouco mais leve e vá sentindo.`,
          `Faz ${dias} dias sem ${ex}. Da última vez foram ${comExec}. Sem pressa: reencontre o ritmo antes de subir.`,
        ]),
      }
    }
    if (emPlato) {
      return {
        tom: 'plato',
        texto: escolher(seed('plato'), [
          `Você fez ${kg(cargaUltima)} nos últimos ${REPETICOES_PLATO} treinos com consistência. Hora de um novo desafio?${sugestaoTxt || ' Tente subir um pouco ou fazer 1 ou 2 reps a mais.'}`,
          `${kg(cargaUltima)} já está dominado: foram ${REPETICOES_PLATO} treinos seguidos. Se a técnica estiver redonda, dá pra arriscar mais.${sugestaoTxt}`,
        ]),
      }
    }
    const opcoes = [
      `Da última vez você fez ${comExec}. Se a técnica estiver boa, pode subir um pouco a carga.`,
      `No último treino foram ${comExec}. Sentiu que sobrou energia? Hoje pode ser dia de subir.${sugestaoTxt}`,
      `Última marca: ${comExec}. Bora pelo menos igualar e, se der, superar!`,
    ]
    if (passadas.length >= 4 && ganhoTotal > 0) {
      opcoes.push(`Desde ${desdeQuando} você saiu de ${kg(primeira.carga as number)} para ${kg(cargaUltima)} no ${ex}. Que evolução! Da última vez foram ${comExec}.`)
    }
    return { tom: 'lembrete', texto: escolher(seed('lembrete'), opcoes) }
  }

  // ── Reagindo à carga digitada ──────────────────────────────
  const d = Math.round((digitada! - cargaUltima) * 10) / 10

  if (d > 0 && digitada! > maxAnterior) {
    return {
      tom: 'recorde',
      texto: escolher(seed('recorde'), [
        `Novo recorde no ${ex}! Seu máximo era ${kg(maxAnterior)}. Mantém o controle na descida e manda ver.`,
        `${kg(digitada!)} é a maior carga que você já registrou aqui. Isso é evolução de verdade!`,
        `Recorde pessoal à vista: ${kg(d)} a mais que da última vez. Foco na técnica que o resto vem.`,
      ]),
    }
  }
  if (d > 0) {
    return {
      tom: 'subiu',
      texto: escolher(seed('subiu'), [
        `Boa! ${kg(d)} a mais que da última vez (${kg(cargaUltima)}). É assim que se progride.`,
        `Subindo de ${kg(cargaUltima)} para ${kg(digitada!)}. Mantém a execução limpa e você vai longe.`,
        `+${kg(d)} em relação ao último treino. Constância e coragem, gostei!`,
      ]),
    }
  }
  if (d === 0) {
    return {
      tom: 'manteve',
      texto: emPlato
        ? escolher(seed('manteve-plato'), [
            `Mesma carga dos últimos treinos. Se as reps estiverem saindo fácil, tente 1 ou 2 a mais hoje.${sugestaoTxt}`,
            `${kg(cargaUltima)} de novo: você já domina essa carga. Que tal buscar mais reps ou um pouco mais de peso?`,
          ])
        : escolher(seed('manteve'), [
            `Mesma carga da última vez (${comExec}). Tente caprichar na execução ou fazer uma rep a mais.`,
            `Repetindo ${kg(cargaUltima)}. Consolidar também é progredir: sinta o músculo trabalhando.`,
          ]),
    }
  }
  return {
    tom: 'desceu',
    texto: escolher(seed('desceu'), [
      `${kg(digitada!)} é um pouco menos que da última vez (${kg(cargaUltima)}). Tudo bem: dia de ajustar técnica também conta.`,
      `Carga mais leve hoje? Sem problema. Escutar o corpo faz parte. Da última vez foram ${kg(cargaUltima)}.`,
      `Baixou ${kg(Math.abs(d))} em relação ao último treino. Aproveita pra caprichar na amplitude e no controle.`,
    ]),
  }
}
