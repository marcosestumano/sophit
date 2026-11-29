'use client'

import { useEffect, useMemo, useState } from 'react'
import { subDays } from 'date-fns'
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine,
} from 'recharts'
import {
  TrendingUp, TrendingDown, Minus, PauseCircle, Sparkles, AlertTriangle,
  ChevronDown, ChevronUp, Loader2, Info,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { dateKey } from '@/lib/dates'
import { cn } from '@/lib/utils'
import {
  resumoSobrecarga, situacao, mapaCategorias, NOME_CATEGORIA, SESSOES_PLATO,
  type RegistroSobrecarga, type ResumoExercicio, type StatusSessao,
} from '@/lib/sobrecarga'

interface TreinoRef {
  id: string; titulo: string
  mes_referencia?: string | null; data_atribuicao?: string | null
  lista_exercicios?: any[] | null
}

interface Props {
  userId: string
  treinos: TreinoRef[]
}

const PERIODOS = [
  { id: '8s', label: '8 semanas', dias: 56, semanas: 8 },
  { id: '12s', label: '12 semanas', dias: 84, semanas: 12 },
  { id: '6m', label: '6 meses', dias: 182, semanas: 26 },
  { id: '12m', label: '12 meses', dias: 364, semanas: 52 },
] as const

const PAGINA = 1000
const COR = '#e8799f'

// ── Formatação ──────────────────────────────────────────────
const nf0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 })
const nf1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })
const kg = (v: number | null | undefined) => (v == null ? '—' : `${nf1.format(v)} kg`)
const kgVol = (v: number | null | undefined) => (v == null ? '—' : `${nf0.format(v)} kg`)
const pct = (v: number | null | undefined, sinal = true) =>
  v == null ? '—' : `${sinal && v > 0 ? '+' : ''}${nf1.format(v * 100)}%`
const dataCurta = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`

async function buscar(userId: string, desde: string): Promise<{ data: RegistroSobrecarga[]; erro: string | null }> {
  const supabase = createClient()
  const todos: RegistroSobrecarga[] = []
  for (let de = 0; de < 50_000; de += PAGINA) {
    const { data, error } = await supabase
      .from('progressao_exercicios')
      .select('id, treino_id, exercicio_nome, carga, series, reps, data_registro, created_at')
      .eq('user_id', userId)
      .gte('data_registro', desde)
      .order('data_registro', { ascending: true })
      .range(de, de + PAGINA - 1)
    if (error) return { data: todos, erro: error.message }
    todos.push(...((data ?? []) as RegistroSobrecarga[]))
    if (!data || data.length < PAGINA) break
  }
  return { data: todos, erro: null }
}

// ── Chips de status (sempre ícone + texto, nunca só cor) ─────
const SIT = {
  progredindo: { label: 'Progredindo', icon: TrendingUp, cls: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300' },
  mantendo: { label: 'Mantendo', icon: Minus, cls: 'bg-muted text-muted-foreground' },
  regredindo: { label: 'Regredindo', icon: TrendingDown, cls: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300' },
  plato: { label: 'Platô', icon: PauseCircle, cls: 'bg-amber-100 text-amber-900 dark:bg-amber-900/30 dark:text-amber-300' },
  novo: { label: '1º registro', icon: Sparkles, cls: 'bg-muted text-muted-foreground' },
} as const

const SESSAO: Record<StatusSessao, { label: string; icon: any; cls: string }> = {
  primeira: { label: 'Base', icon: Sparkles, cls: 'text-muted-foreground' },
  regrediu: { label: 'Regrediu', icon: TrendingDown, cls: 'text-red-700 dark:text-red-400' },
  manteve: { label: 'Manteve', icon: Minus, cls: 'text-muted-foreground' },
  progrediu: { label: 'Progrediu', icon: TrendingUp, cls: 'text-foreground' },
  abaixo: { label: 'Abaixo da meta', icon: TrendingUp, cls: 'text-foreground' },
  na_meta: { label: 'Na meta', icon: TrendingUp, cls: 'text-green-700 dark:text-green-400' },
  acima: { label: 'Acima — conferir', icon: AlertTriangle, cls: 'text-amber-700 dark:text-amber-400' },
}

function Chip({ s }: { s: keyof typeof SIT }) {
  const c = SIT[s]
  const Icon = c.icon
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full whitespace-nowrap', c.cls)}>
      <Icon className="h-3 w-3" aria-hidden /> {c.label}
    </span>
  )
}

function Kpi({ titulo, valor, detalhe }: { titulo: string; valor: string; detalhe?: string }) {
  return (
    <div className="rounded-xl border border-border p-4">
      <p className="text-xs text-muted-foreground">{titulo}</p>
      <p className="text-2xl font-normal tracking-[-0.02em] text-foreground mt-1 tabular-nums">{valor}</p>
      {detalhe && <p className="text-xs text-muted-foreground mt-1">{detalhe}</p>}
    </div>
  )
}

const ORDEM_SIT = { regredindo: 0, plato: 1, mantendo: 2, progredindo: 3, novo: 4 }

// ── Componente ──────────────────────────────────────────────
export function SobrecargaAdmin({ userId, treinos }: Props) {
  const [periodo, setPeriodo] = useState<(typeof PERIODOS)[number]['id']>('12s')
  const [treinoId, setTreinoId] = useState<string>('todos')
  const [registros, setRegistros] = useState<RegistroSobrecarga[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [aberto, setAberto] = useState<string | null>(null)
  const [verRegra, setVerRegra] = useState(false)

  const per = PERIODOS.find(p => p.id === periodo)!
  const hoje = dateKey()

  useEffect(() => {
    let vivo = true
    setCarregando(true)
    setErro(null)
    buscar(userId, dateKey(subDays(new Date(), per.dias))).then(({ data, erro }) => {
      if (!vivo) return
      setRegistros(data)
      setErro(erro)
      setCarregando(false)
    })
    return () => { vivo = false }
  }, [userId, per.dias])

  const filtrados = useMemo(
    () => (treinoId === 'todos' ? registros : registros.filter(r => r.treino_id === treinoId)),
    [registros, treinoId],
  )
  const categorias = useMemo(() => mapaCategorias(treinos), [treinos])
  const resumo = useMemo(
    () => resumoSobrecarga(filtrados, { hoje, semanas: per.semanas, categorias }),
    [filtrados, hoje, per.semanas, categorias],
  )

  const exercicios = useMemo(
    () => [...resumo.exercicios].sort((a, b) =>
      ORDEM_SIT[situacao(a)] - ORDEM_SIT[situacao(b)] || a.nome.localeCompare(b.nome, 'pt-BR')),
    [resumo.exercicios],
  )

  // Só treinos que têm registros no período, para o filtro não ficar enorme
  const treinosComDados = useMemo(() => {
    const ids = new Set(registros.map(r => r.treino_id))
    return treinos.filter(t => ids.has(t.id))
  }, [registros, treinos])

  const chartSemanas = resumo.semanas.map(s => ({ ...s, rotulo: dataCurta(s.inicio) }))
  const aderencia = resumo.sessoesComparaveis ? resumo.sessoesComSobrecarga / resumo.sessoesComparaveis : null

  return (
    <div className="card p-5 sm:p-6 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div>
          <h2 className="text-xl tracking-[-0.02em] font-normal text-foreground">Sobrecarga progressiva</h2>
          <p className="text-sm text-muted-foreground">
            Volume = séries × reps × carga. Meta da próxima sessão = carga × (1 + p).
            <button onClick={() => setVerRegra(v => !v)} className="ml-1 inline-flex items-center gap-1 underline underline-offset-2" style={{ color: 'var(--rose-text)' }}>
              <Info className="h-3.5 w-3.5" aria-hidden /> Como é calculado
            </button>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select value={periodo} onChange={e => setPeriodo(e.target.value as any)} className="input-base h-10 w-auto text-sm" aria-label="Período">
            {PERIODOS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
          <select value={treinoId} onChange={e => setTreinoId(e.target.value)} className="input-base h-10 w-auto max-w-[220px] text-sm" aria-label="Treino">
            <option value="todos">Todos os treinos</option>
            {treinosComDados.map(t => <option key={t.id} value={t.id}>{t.titulo}</option>)}
          </select>
        </div>
      </div>

      {verRegra && (
        <div className="rounded-xl bg-muted/40 p-4 text-sm text-muted-foreground space-y-1.5">
          <p><b className="text-foreground font-medium">Por exercício, sessão a sessão.</b> Cada dia em que o aluno salvou a execução é uma sessão (se salvou duas vezes no dia, vale a última). O mesmo exercício em treinos de meses diferentes conta como um só.</p>
          <p><b className="text-foreground font-medium">Taxa p:</b> 5% para compostos de membros inferiores, 2% para isoladores e membros superiores. Vale o tipo escolhido no treino; se não foi escolhido, o sistema tenta reconhecer pelo nome (agachamento, leg press, terra, supino, rosca…). Se o nome não deixar claro, o exercício fica sem tipo e a meta não é calculada até você definir.</p>
          <p><b className="text-foreground font-medium">Houve sobrecarga?</b> Se a carga subiu, compara a carga. Se não, compara o volume (mais reps ou séries também é sobrecarga). Até 90% da meta já conta como "na meta"; acima de 2× p com salto maior que 2 kg aparece como "acima — conferir".</p>
          <p><b className="text-foreground font-medium">Platô:</b> {SESSOES_PLATO} sessões seguidas sem sobrecarga. Reps em faixa ("8-12") usam a média.</p>
        </div>
      )}

      {carregando ? (
        <div className="flex items-center justify-center h-40"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      ) : erro ? (
        <p role="alert" className="text-sm text-destructive">Não foi possível carregar as cargas: {erro}</p>
      ) : exercicios.length === 0 ? (
        <div className="flex items-center justify-center h-28 rounded-xl bg-muted/30 border border-dashed border-border">
          <p className="text-sm text-muted-foreground text-center px-4">Nenhuma execução registrada no período. Os dados aparecem quando o aluno salva as cargas no treino.</p>
        </div>
      ) : (
        <>
          {resumo.semCategoria > 0 && (
            <div role="status" className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-900/20 p-3 text-sm text-amber-900 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 mt-0.5 flex-shrink-0" aria-hidden />
              <p>
                {resumo.semCategoria === 1 ? '1 exercício está' : `${resumo.semCategoria} exercícios estão`} sem tipo definido, então a meta de carga não é calculada.
                Edite o treino e escolha o <b className="font-medium">tipo para progressão</b> do exercício.
              </p>
            </div>
          )}

          {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Kpi titulo="Volume nesta semana" valor={kgVol(resumo.volumeSemanaAtual)}
              detalhe={resumo.deltaVolumeSemana == null ? 'Sem semana anterior para comparar' : `${pct(resumo.deltaVolumeSemana)} vs semana passada`} />
            <Kpi titulo="Sessões com sobrecarga" valor={aderencia == null ? '—' : pct(aderencia, false)}
              detalhe={`${resumo.sessoesComSobrecarga} de ${resumo.sessoesComparaveis} sessões comparáveis`} />
            <Kpi titulo="Exercícios progredindo" valor={`${resumo.progredindo} de ${exercicios.length}`}
              detalhe={`${resumo.mantendo} mantendo · ${resumo.regredindo} regredindo`} />
            <Kpi titulo="Em platô" valor={String(resumo.emPlato)}
              detalhe={`${SESSOES_PLATO}+ sessões seguidas sem progredir`} />
          </div>

          {/* Volume semanal */}
          <div>
            <h3 className="text-sm font-medium text-foreground mb-3">Volume total por semana</h3>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={chartSemanas} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="rotulo" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false}
                  interval={per.semanas > 12 ? Math.ceil(per.semanas / 8) - 1 : 0} />
                <YAxis tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} width={48}
                  tickFormatter={(v: number) => (v >= 1000 ? `${nf1.format(v / 1000)}t` : nf0.format(v))} />
                <Tooltip cursor={{ fill: 'hsl(var(--muted))', opacity: 0.5 }}
                  content={({ active, payload }) => active && payload?.length ? (
                    <div className="card p-3 text-xs shadow-lg">
                      <p className="text-muted-foreground mb-1">Semana de {(payload[0].payload as any).rotulo}</p>
                      <p className="font-medium text-foreground">{kgVol(payload[0].value as number)}</p>
                      <p className="text-muted-foreground">{(payload[0].payload as any).sessoes} execuções</p>
                    </div>
                  ) : null} />
                <Bar dataKey="volume" fill={COR} radius={[4, 4, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Por exercício */}
          <div>
            <h3 className="text-sm font-medium text-foreground mb-3">Por exercício</h3>
            <div className="space-y-2">
              {exercicios.map(ex => (
                <LinhaExercicio key={ex.chave} ex={ex} aberto={aberto === ex.chave}
                  onToggle={() => setAberto(a => (a === ex.chave ? null : ex.chave))} />
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

function LinhaExercicio({ ex, aberto, onToggle }: { ex: ResumoExercicio; aberto: boolean; onToggle: () => void }) {
  const u = ex.ultima
  const sit = situacao(ex)
  const chart = ex.sessoes.map(s => ({ rotulo: dataCurta(s.data), carga: s.carga }))

  return (
    <div className="rounded-xl border border-border overflow-hidden">
      <button onClick={onToggle} aria-expanded={aberto}
        className="w-full p-4 hover:bg-muted/40 transition-colors text-left">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">{ex.nome}</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {ex.categoria
                ? <>{NOME_CATEGORIA[ex.categoria]} · p {pct(ex.p, false)}{ex.origem === 'nome' ? ' · pelo nome' : ''}</>
                : <span className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-300"><AlertTriangle className="h-3 w-3" aria-hidden /> Definir tipo no treino</span>}
              {' · '}{ex.sessoes.length} {ex.sessoes.length === 1 ? 'sessão' : 'sessões'}
            </p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <Chip s={sit} />
            {aberto ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
          </div>
        </div>

        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2 mt-3 text-xs">
          <div>
            <dt className="text-muted-foreground">Última</dt>
            <dd className="text-foreground tabular-nums">{kg(u.carga)} · {u.series ?? '—'}×{u.repsTexto ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Volume</dt>
            <dd className="text-foreground tabular-nums">{kgVol(u.volume)}{u.repsEstimadas ? '*' : ''} <span className="text-muted-foreground">{u.deltaVolume != null ? `(${pct(u.deltaVolume)})` : ''}</span></dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Média por sessão</dt>
            <dd className="text-foreground tabular-nums">{pct(ex.taxaPorSessao)} {ex.p != null && <span className="text-muted-foreground">meta {pct(ex.p, false)}</span>}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Próxima carga</dt>
            {ex.metaArredondada != null && ex.metaProxima != null ? (
              <dd className="font-medium tabular-nums" style={{ color: 'var(--rose-text)' }}>{kg(ex.metaArredondada)} <span className="font-normal text-muted-foreground">({nf1.format(ex.metaProxima)})</span></dd>
            ) : (
              <dd className="text-muted-foreground">Defina o tipo</dd>
            )}
          </div>
        </dl>
      </button>

      {aberto && (
        <div className="border-t border-border p-4 space-y-4 animate-slide-up">
          {chart.length >= 2 ? (
            <div>
              <p className="text-xs text-muted-foreground mb-2">Carga por sessão{ex.metaArredondada != null ? ' · linha tracejada = próxima carga' : ''}</p>
              <ResponsiveContainer width="100%" height={160}>
                <LineChart data={chart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="rotulo" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                  <YAxis domain={['auto', 'auto']} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} width={36} />
                  <Tooltip formatter={(v: any) => [kg(Number(v)), 'Carga']} contentStyle={{ fontSize: 12 }} />
                  {ex.metaArredondada != null && (
                    <ReferenceLine y={ex.metaArredondada} stroke="hsl(var(--muted-foreground))" strokeDasharray="4 4" />
                  )}
                  <Line type="monotone" dataKey="carga" stroke={COR} strokeWidth={2}
                    dot={{ r: 4, fill: COR, stroke: 'hsl(var(--card))', strokeWidth: 2 }} activeDot={{ r: 6 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground p-3 bg-muted/30 rounded-lg">Só 1 sessão — a comparação começa na próxima execução.</p>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-lg bg-muted/30 p-3">
              <p className="text-muted-foreground">Taxa real por semana</p>
              <p className="text-foreground tabular-nums mt-0.5">{pct(ex.taxaSemanal)} carga · {pct(ex.taxaSemanalE1rm)} 1RM est.</p>
            </div>
            <div className="rounded-lg bg-muted/30 p-3">
              <p className="text-muted-foreground">Sessões com sobrecarga</p>
              <p className="text-foreground tabular-nums mt-0.5">{ex.aderencia == null ? '—' : pct(ex.aderencia, false)}</p>
            </div>
            <div className="rounded-lg bg-muted/30 p-3">
              <p className="text-muted-foreground">Melhor volume</p>
              <p className="text-foreground tabular-nums mt-0.5">{kgVol(ex.melhorVolume)}</p>
            </div>
          </div>

          {/* Histórico — tabela para leitura exata */}
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-muted-foreground text-left">
                  <th className="font-normal py-1.5 pr-3">Data</th>
                  <th className="font-normal py-1.5 pr-3">Carga</th>
                  <th className="font-normal py-1.5 pr-3">Séries×reps</th>
                  <th className="font-normal py-1.5 pr-3 text-right">Volume</th>
                  <th className="font-normal py-1.5 pr-3 text-right">Δ</th>
                  <th className="font-normal py-1.5">Sobrecarga</th>
                </tr>
              </thead>
              <tbody>
                {[...ex.sessoes].reverse().map(s => {
                  const st = SESSAO[s.status]
                  const Icon = st.icon
                  return (
                    <tr key={s.data} className="border-t border-border">
                      <td className="py-1.5 pr-3 text-muted-foreground tabular-nums">{dataCurta(s.data)}</td>
                      <td className="py-1.5 pr-3 text-foreground tabular-nums">{kg(s.carga)}</td>
                      <td className="py-1.5 pr-3 text-muted-foreground tabular-nums">{s.series ?? '—'}×{s.repsTexto ?? '—'}</td>
                      <td className="py-1.5 pr-3 text-right text-foreground tabular-nums">{kgVol(s.volume)}{s.repsEstimadas ? '*' : ''}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums text-muted-foreground">
                        {s.progresso == null ? '—' : `${pct(s.progresso)} ${s.via === 'carga' ? 'carga' : 'vol.'}`}
                      </td>
                      <td className={cn('py-1.5 whitespace-nowrap', st.cls)}>
                        <span className="inline-flex items-center gap-1"><Icon className="h-3 w-3" aria-hidden /> {st.label}</span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {ex.sessoes.some(s => s.repsEstimadas) && (
              <p className="text-[11px] text-muted-foreground mt-2">* reps em faixa — volume calculado pela média da faixa.</p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
