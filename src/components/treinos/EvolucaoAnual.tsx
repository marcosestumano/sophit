'use client'

import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Loader2, TrendingUp, TrendingDown, Minus, Moon } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { evolucaoAnual, mesKey, MESES, MESES_CURTOS, type RegistroCarga, type TreinoMensal } from '@/lib/periodizacao'
import { cn } from '@/lib/utils'
import { HistoricoCargas } from '@/components/treinos/HistoricoCargas'

/** Registro com os campos extras usados na lista do dia (remoção pelo profissional) */
type RegistroDetalhado = RegistroCarga & {
  id: string
  series?: number | null
  reps?: string | null
  observacoes?: string | null
  created_at?: string
}

interface Props {
  userId: string
  treinos: TreinoMensal[]
  /** Controlado pelo pai (painel admin). Sem ele, o componente tem o próprio seletor de ano. */
  ano?: number
  /** 'aluno' usa o visual do app; 'admin' o do painel. */
  variante?: 'aluno' | 'admin'
}

const PAGINA = 1000

/** Busca todos os registros do ano (o Supabase devolve no máximo 1000 por vez). */
/** Dias com mobilidade/ativação marcada (tabela treino_checks; se não existir, ignora). */
async function buscarDiasPreparo(userId: string, ano: number): Promise<string[]> {
  const { data, error } = await createClient().from('treino_checks').select('data')
    .eq('user_id', userId).gte('data', `${ano}-01-01`).lte('data', `${ano}-12-31`).limit(5000)
  if (error) return []
  return Array.from(new Set((data ?? []).map(d => d.data as string)))
}

/** Dias marcados como descanso pelo aluno (tabela da migration 010; se não existir, ignora). */
async function buscarDiasDescanso(userId: string, ano: number): Promise<string[]> {
  const { data, error } = await createClient().from('dias_descanso').select('data')
    .eq('user_id', userId).gte('data', `${ano}-01-01`).lte('data', `${ano}-12-31`).limit(1000)
  if (error) return []
  return (data ?? []).map(d => String(d.data).slice(0, 10))
}

async function buscarRegistros(userId: string, ano: number): Promise<{ data: RegistroDetalhado[]; erro: string | null }> {
  const supabase = createClient()
  const todos: RegistroDetalhado[] = []
  for (let de = 0; de < 50_000; de += PAGINA) {
    const { data, error } = await supabase
      .from('progressao_exercicios')
      .select('id, treino_id, exercicio_nome, carga, series, reps, observacoes, data_registro, created_at')
      .eq('user_id', userId)
      .gte('data_registro', `${ano}-01-01`)
      .lte('data_registro', `${ano}-12-31`)
      .order('data_registro', { ascending: true })
      .order('created_at', { ascending: true })
      .range(de, de + PAGINA - 1)
    if (error) return { data: todos, erro: error.message }
    todos.push(...((data ?? []) as RegistroDetalhado[]))
    if (!data || data.length < PAGINA) break
  }
  return { data: todos, erro: null }
}

export function EvolucaoAnual({ userId, treinos, ano: anoControlado, variante = 'aluno' }: Props) {
  const hoje = mesKey()
  const anoAtual = Number(hoje.slice(0, 4))
  const [anoInterno, setAnoInterno] = useState(anoAtual)
  const ano = anoControlado ?? anoInterno

  const [registros, setRegistros] = useState<RegistroDetalhado[]>([])
  const [diasPreparo, setDiasPreparo] = useState<string[]>([])
  const [diasDescanso, setDiasDescanso] = useState<string[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    let vivo = true
    setCarregando(true)
    setErro(null)
    Promise.all([buscarRegistros(userId, ano), buscarDiasPreparo(userId, ano), buscarDiasDescanso(userId, ano)]).then(([{ data, erro }, preparo, descanso]) => {
      if (!vivo) return
      setRegistros(data)
      setDiasPreparo(preparo)
      setDiasDescanso(descanso)
      setErro(erro)
      setCarregando(false)
    })
    return () => { vivo = false }
  }, [userId, ano])

  const ev = useMemo(() => evolucaoAnual(registros, treinos, ano, diasPreparo), [registros, treinos, ano, diasPreparo])
  const card = variante === 'aluno' ? 'app-card' : 'rounded-xl border border-border'
  const temDados = registros.length > 0

  return (
    <section className="space-y-4">
      {anoControlado === undefined && (
        <div className="flex items-center justify-between">
          <button onClick={() => setAnoInterno(a => a - 1)} aria-label="Ano anterior"
            className="press h-11 w-11 rounded-full flex items-center justify-center hover:bg-muted">
            <ChevronLeft className="h-5 w-5" strokeWidth={1.75} />
          </button>
          <p className="text-xl tracking-[-0.01em] text-foreground">{ano}</p>
          <button onClick={() => setAnoInterno(a => a + 1)} disabled={ano >= anoAtual} aria-label="Próximo ano"
            className="press h-11 w-11 rounded-full flex items-center justify-center hover:bg-muted disabled:opacity-30">
            <ChevronRight className="h-5 w-5" strokeWidth={1.75} />
          </button>
        </div>
      )}

      {erro && (
        <p role="alert" className="text-sm text-destructive">Não foi possível carregar as cargas de {ano}: {erro}</p>
      )}

      {/* Resumo do ano */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Stat card={card} valor={ev.resumo.diasTreinados} rotulo="dias treinados" />
        <Stat card={card} valor={`${ev.resumo.mesesComPlano}/12`} rotulo="meses com plano" />
        <Stat card={card}
          valor={ev.resumo.exerciciosComparaveis ? `${ev.resumo.exerciciosEvoluindo}/${ev.resumo.exerciciosComparaveis}` : '–'}
          rotulo="exercícios com carga maior" />
      </div>

      {/* Calendário de dias treinados */}
      <div className={cn(card, 'p-4')}>
        <p className="text-sm font-medium text-foreground">Dias treinados</p>
        <p className="text-xs text-muted-foreground mb-3">Dias com carga registrada ou bloco marcado como feito</p>
        {carregando ? (
          <div className="h-[280px] flex items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : (
          <CalendarioTreinos ano={ano} anoAtual={anoAtual} registros={registros} diasPreparo={diasPreparo} diasDescanso={diasDescanso} meses={ev.meses}
            remocao={variante === 'admin' ? { userId, onRemovido: id => setRegistros(r => r.filter(x => x.id !== id)) } : undefined} />
        )}
      </div>

      {/* Carga máxima por mês, por exercício */}
      <div className={cn(card, 'p-4')}>
        <p className="text-sm font-medium text-foreground">Carga máxima por mês</p>
        <p className="text-xs text-muted-foreground mb-3">Maior carga registrada em cada mês e a diferença entre o primeiro e o último mês</p>
        {carregando ? (
          <div className="h-24 flex items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : !temDados ? (
          <div className="rounded-lg bg-muted/30 border border-dashed border-border p-5 text-center">
            <p className="text-sm text-muted-foreground">Nenhuma carga registrada em {ano}. Conforme os treinos forem registrados, a evolução aparece aqui.</p>
          </div>
        ) : (
          <div className="overflow-x-auto -mx-4 px-4">
            <table className="w-full text-xs border-separate border-spacing-0 min-w-[720px]">
              <thead>
                <tr className="text-muted-foreground">
                  <th scope="col" className="text-left font-medium py-2 pr-3 sticky left-0 bg-card z-10">Exercício</th>
                  {MESES_CURTOS.map((m, i) => (
                    <th key={m} scope="col" className={cn('font-medium py-2 px-1 text-right tabular-nums',
                      ev.meses[i].key === hoje && 'text-foreground')}>{m}</th>
                  ))}
                  <th scope="col" className="font-medium py-2 pl-3 text-right">Evolução</th>
                </tr>
              </thead>
              <tbody>
                {ev.exercicios.map(e => (
                  <tr key={e.nome} className="border-t border-border">
                    <th scope="row" className="text-left font-medium text-foreground py-2 pr-3 border-t border-border sticky left-0 bg-card z-10 max-w-[180px] truncate">
                      {e.nome}
                    </th>
                    {e.porMes.map((v, i) => (
                      <td key={i} className={cn('py-2 px-1 text-right tabular-nums border-t border-border',
                        v === null ? 'text-muted-foreground/50' : 'text-foreground')}>
                        {v === null ? '–' : v}
                      </td>
                    ))}
                    <td className="py-2 pl-3 text-right border-t border-border whitespace-nowrap">
                      <Ganho e={e} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-[11px] text-muted-foreground mt-2">Valores em kg.</p>
          </div>
        )}
      </div>
    </section>
  )
}

function Stat({ card, valor, rotulo }: { card: string; valor: number | string; rotulo: string }) {
  return (
    <div className={cn(card, 'p-3 sm:p-4')}>
      <p className="text-[26px] leading-none tracking-[-0.03em] text-foreground tabular-nums">{valor}</p>
      <p className="text-xs text-muted-foreground mt-1.5 leading-snug">{rotulo}</p>
    </div>
  )
}

function Ganho({ e }: { e: { ganho: number; ganhoPct: number | null; mesesComRegistro: number } }) {
  if (e.mesesComRegistro < 2) return <span className="text-muted-foreground">1 mês</span>
  const Icone = e.ganho > 0 ? TrendingUp : e.ganho < 0 ? TrendingDown : Minus
  return (
    <span className={cn('inline-flex items-center gap-1 font-medium',
      e.ganho > 0 ? 'text-dieta' : e.ganho < 0 ? 'text-destructive' : 'text-muted-foreground')}>
      <Icone className="h-3.5 w-3.5" aria-hidden="true" />
      {e.ganho > 0 ? '+' : ''}{e.ganho} kg
      {e.ganhoPct !== null && e.ganho !== 0 && <span className="font-normal text-muted-foreground">({e.ganhoPct > 0 ? '+' : ''}{e.ganhoPct}%)</span>}
    </span>
  )
}

const DIAS_SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
const ROSA = '#e8799f'

interface DiaInfo { exercicios: string[]; preparo: boolean }

function hojeISO() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function CalendarioTreinos({ ano, anoAtual, registros, diasPreparo, diasDescanso, meses, remocao }: {
  ano: number
  anoAtual: number
  registros: RegistroDetalhado[]
  diasPreparo: string[]
  diasDescanso: string[]
  meses: { mes: number; diasTreinados: number; treinosNoPlano: number; herdadoDe: string | null }[]
  /** Painel do profissional: lista as cargas do dia com opção de remover */
  remocao?: { userId: string; onRemovido: (id: string) => void }
}) {
  const hoje = hojeISO()
  const mesAtual = new Date().getMonth()
  const ultimoMes = ano === anoAtual ? mesAtual : 11
  const [mes, setMes] = useState(ultimoMes)
  const [diaSel, setDiaSel] = useState<string | null>(null)

  // Ao trocar de ano, volta para o mês atual (ou dezembro em anos passados)
  useEffect(() => { setMes(ultimoMes); setDiaSel(null) }, [ano, ultimoMes])

  // Mapa 'yyyy-MM-dd' → o que foi feito no dia
  const dias = useMemo(() => {
    const m = new Map<string, { exercicios: Set<string>; preparo: boolean }>()
    const pegar = (k: string) => {
      let item = m.get(k)
      if (!item) { item = { exercicios: new Set(), preparo: false }; m.set(k, item) }
      return item
    }
    for (const r of registros) {
      if (!r.data_registro) continue
      const item = pegar(r.data_registro.slice(0, 10))
      if (r.exercicio_nome?.trim()) item.exercicios.add(r.exercicio_nome.trim())
    }
    for (const d of diasPreparo) pegar(d.slice(0, 10)).preparo = true
    const out = new Map<string, DiaInfo>()
    m.forEach((v, k) => out.set(k, { exercicios: Array.from(v.exercicios), preparo: v.preparo }))
    return out
  }, [registros, diasPreparo])

  const prefixo = `${ano}-${String(mes + 1).padStart(2, '0')}`
  const inicio = new Date(ano, mes, 1).getDay()
  const totalDias = new Date(ano, mes + 1, 0).getDate()
  const celulas: (number | null)[] = [...Array(inicio).fill(null), ...Array.from({ length: totalDias }, (_, i) => i + 1)]
  const resumoMes = meses[mes]
  const infoSel = diaSel ? dias.get(diaSel) : undefined
  const descansos = useMemo(() => new Set(diasDescanso), [diasDescanso])
  const descansoSel = !!diaSel && descansos.has(diaSel)
  const descansosNoMes = Array.from(descansos).filter(d => d.startsWith(`${prefixo}-`)).length
  const registrosDoDia = useMemo(
    () => (remocao && diaSel ? registros.filter(r => r.data_registro?.slice(0, 10) === diaSel) : [])
      .map(r => ({ ...r, carga: r.carga ?? 0, rotulo: r.exercicio_nome })),
    [remocao, diaSel, registros],
  )

  function irPara(novo: number) {
    setMes(novo)
    setDiaSel(null)
  }

  return (
    <div className="grid gap-5 sm:grid-cols-[minmax(0,340px)_1fr] sm:gap-8">
      {/* Calendário do mês */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <button onClick={() => irPara(mes - 1)} disabled={mes === 0} aria-label="Mês anterior"
            className="press h-9 w-9 rounded-full flex items-center justify-center hover:bg-muted disabled:opacity-30">
            <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
          </button>
          <p className="text-sm font-medium text-foreground">{MESES[mes]} {ano}</p>
          <button onClick={() => irPara(mes + 1)} disabled={mes >= ultimoMes} aria-label="Próximo mês"
            className="press h-9 w-9 rounded-full flex items-center justify-center hover:bg-muted disabled:opacity-30">
            <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center" role="grid" aria-label={`Dias treinados em ${MESES[mes]} de ${ano}`}>
          {DIAS_SEMANA.map((d, i) => (
            <span key={i} className="text-[11px] font-medium text-muted-foreground py-1">{d}</span>
          ))}
          {celulas.map((dia, i) => {
            if (dia === null) return <span key={`v${i}`} />
            const iso = `${prefixo}-${String(dia).padStart(2, '0')}`
            const info = dias.get(iso)
            const comCarga = !!info && info.exercicios.length > 0
            const soPreparo = !!info && !comCarga && info.preparo
            // Descanso só aparece quando o dia não teve atividade (se treinou, vale o treino)
            const descanso = !info && descansos.has(iso)
            const futuro = iso > hoje
            const ehHoje = iso === hoje
            const selecionado = iso === diaSel
            return (
              <button key={iso} type="button" disabled={futuro}
                onClick={() => setDiaSel(selecionado ? null : iso)}
                aria-pressed={selecionado}
                aria-label={`${dia} de ${MESES[mes]}${comCarga ? ', treinou' : soPreparo ? ', mobilidade ou ativação' : descanso ? ', descanso' : ''}`}
                style={comCarga ? { backgroundColor: ROSA } : soPreparo ? { backgroundColor: 'rgba(232,121,159,0.2)' } : undefined}
                className={cn(
                  'aspect-square rounded-lg text-xs tabular-nums flex items-center justify-center transition-colors',
                  comCarga ? 'text-white font-medium' : soPreparo ? 'text-foreground font-medium'
                    : descanso ? 'text-muted-foreground border border-dashed border-[#e8799f] hover:bg-muted' : 'text-foreground hover:bg-muted',
                  futuro && 'text-muted-foreground/40 hover:bg-transparent cursor-default',
                  ehHoje && !selecionado && 'ring-1 ring-inset ring-foreground/40',
                  selecionado && 'ring-2 ring-offset-1 ring-offset-background ring-[#d45f88]',
                )}>
                {dia}
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: ROSA }} />Carga registrada</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: 'rgba(232,121,159,0.2)' }} />Só mobilidade/ativação</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-dashed border-[#e8799f]" />Descanso</span>
        </div>
      </div>

      {/* Resumo do mês, detalhe do dia e atalho para os meses */}
      <div className="space-y-4">
        <div className="flex gap-6">
          <div>
            <p className="text-[22px] leading-none tracking-[-0.02em] text-foreground tabular-nums">{resumoMes.diasTreinados}</p>
            <p className="text-xs text-muted-foreground mt-1">dia{resumoMes.diasTreinados !== 1 ? 's' : ''} treinado{resumoMes.diasTreinados !== 1 ? 's' : ''} em {MESES[mes].toLowerCase()}</p>
          </div>
          <div>
            <p className="text-[22px] leading-none tracking-[-0.02em] text-foreground tabular-nums">{resumoMes.treinosNoPlano || '–'}</p>
            <p className="text-xs text-muted-foreground mt-1">{resumoMes.treinosNoPlano
              ? `treino${resumoMes.treinosNoPlano !== 1 ? 's' : ''} no plano${resumoMes.herdadoDe ? ` (de ${MESES[Number(resumoMes.herdadoDe.slice(5, 7)) - 1].toLowerCase()})` : ''}`
              : 'sem plano montado'}</p>
          </div>
          {descansosNoMes > 0 && (
            <div>
              <p className="text-[22px] leading-none tracking-[-0.02em] text-foreground tabular-nums">{descansosNoMes}</p>
              <p className="text-xs text-muted-foreground mt-1">descanso{descansosNoMes !== 1 ? 's' : ''} marcado{descansosNoMes !== 1 ? 's' : ''}</p>
            </div>
          )}
        </div>

        <div className="rounded-lg bg-muted/30 border border-border p-3 min-h-[72px]">
          {!diaSel ? (
            <p className="text-xs text-muted-foreground">Toque em um dia para ver o que foi registrado.</p>
          ) : (
            <>
              <p className="text-xs font-medium text-foreground">
                {Number(diaSel.slice(8, 10))} de {MESES[Number(diaSel.slice(5, 7)) - 1].toLowerCase()}
              </p>
              {descansoSel && (
                <p className="text-xs text-muted-foreground mt-1 inline-flex items-center gap-1.5">
                  <Moon className="h-3.5 w-3.5" strokeWidth={1.75} /> Marcado como dia de descanso{infoSel ? ', mas teve atividade' : ''}
                </p>
              )}
              {!infoSel ? (
                !descansoSel && <p className="text-xs text-muted-foreground mt-1">Nenhum treino registrado neste dia.</p>
              ) : (
                <div className="mt-1 space-y-1">
                  {infoSel.preparo && <p className="text-xs text-muted-foreground">Mobilidade/ativação marcada como feita</p>}
                  {remocao && registrosDoDia.length > 0 ? (
                    <HistoricoCargas
                      className="pt-1"
                      titulo={`${registrosDoDia.length} carga${registrosDoDia.length !== 1 ? 's' : ''} registrada${registrosDoDia.length !== 1 ? 's' : ''}`}
                      registros={registrosDoDia}
                      userId={remocao.userId}
                      mostrarData={false}
                      onRemovido={remocao.onRemovido}
                    />
                  ) : infoSel.exercicios.length > 0 && (
                    <p className="text-xs text-foreground leading-relaxed">
                      <span className="text-muted-foreground">{infoSel.exercicios.length} exercício{infoSel.exercicios.length !== 1 ? 's' : ''}: </span>
                      {infoSel.exercicios.join(', ')}
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <div>
          <p className="text-xs text-muted-foreground mb-2">Dias treinados por mês</p>
          <div className="grid grid-cols-6 gap-1.5">
            {meses.map((m, i) => {
              const futuro = i > ultimoMes
              return (
                <button key={m.mes} type="button" disabled={futuro} onClick={() => irPara(i)}
                  aria-label={`${MESES[i]}: ${m.diasTreinados} dias treinados`}
                  className={cn('press rounded-lg border py-1.5 text-center transition-colors',
                    i === mes ? 'border-[#d45f88] bg-[rgba(232,121,159,0.08)]' : 'border-border hover:bg-muted',
                    futuro && 'opacity-40 cursor-default hover:bg-transparent')}>
                  <span className="block text-[10px] text-muted-foreground">{MESES_CURTOS[i]}</span>
                  <span className={cn('block text-sm tabular-nums', m.diasTreinados ? 'text-foreground font-medium' : 'text-muted-foreground/60')}>
                    {m.diasTreinados}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
