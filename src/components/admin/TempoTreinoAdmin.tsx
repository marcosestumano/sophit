'use client'

import { useEffect, useMemo, useState } from 'react'
import { format, subDays } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { Loader2, Timer, PenLine } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { dateKey } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { duracaoTexto, faltaMigration, segundosDesde, LIMITE_SESSAO_SEG } from '@/lib/sessao'

interface Sessao {
  id: string; treino_id: string; data: string
  iniciado_em: string; finalizado_em: string | null
  duracao_segundos: number | null; duracao_ajustada: boolean
  treinos: { titulo: string } | null
}

const PERIODOS = [
  { id: 30, label: '30 dias' },
  { id: 90, label: '90 dias' },
  { id: 180, label: '6 meses' },
] as const

const COR = '#e8799f'
const hora = (iso: string) => format(new Date(iso), 'HH:mm')

function Kpi({ titulo, valor, detalhe }: { titulo: string; valor: string; detalhe?: string }) {
  return (
    <div className="rounded-xl border border-border p-4">
      <p className="text-xs text-muted-foreground">{titulo}</p>
      <p className="text-2xl font-normal tracking-[-0.02em] text-foreground mt-1 tabular-nums">{valor}</p>
      {detalhe && <p className="text-xs text-muted-foreground mt-1">{detalhe}</p>}
    </div>
  )
}

/** Tempo de treino do aluno: quanto durou cada sessão cronometrada (Iniciar → Finalizar). */
export function TempoTreinoAdmin({ userId }: { userId: string }) {
  const [dias, setDias] = useState<number>(30)
  const [sessoes, setSessoes] = useState<Sessao[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [verTodas, setVerTodas] = useState(false)

  useEffect(() => {
    let vivo = true
    setCarregando(true)
    setErro(null)
    createClient().from('treino_sessoes')
      .select('id, treino_id, data, iniciado_em, finalizado_em, duracao_segundos, duracao_ajustada, treinos(titulo)')
      .eq('user_id', userId)
      .gte('data', dateKey(subDays(new Date(), dias)))
      .order('iniciado_em', { ascending: false })
      .limit(500)
      .then(({ data, error }) => {
        if (!vivo) return
        if (error) setErro(faltaMigration(error.message) ? 'Falta rodar a migration 009 (treino_sessoes) no Supabase.' : error.message)
        setSessoes((data ?? []) as any)
        setCarregando(false)
      })
    return () => { vivo = false }
  }, [userId, dias])

  // Em andamento agora (só se não parecer esquecida)
  const aberta = sessoes.find(s => !s.finalizado_em && segundosDesde(s.iniciado_em) <= LIMITE_SESSAO_SEG)
  const finalizadas = useMemo(() => sessoes.filter(s => s.finalizado_em && s.duracao_segundos != null), [sessoes])
  const esquecidas = sessoes.filter(s => !s.finalizado_em && s !== aberta).length

  const resumo = useMemo(() => {
    const durs = finalizadas.map(s => s.duracao_segundos!)
    const total = durs.reduce((a, b) => a + b, 0)
    const media = durs.length ? total / durs.length : null
    // Por treino
    const porTreino = new Map<string, { titulo: string; n: number; total: number; min: number; max: number }>()
    for (const s of finalizadas) {
      const t = porTreino.get(s.treino_id) ?? { titulo: s.treinos?.titulo ?? 'Treino removido', n: 0, total: 0, min: Infinity, max: 0 }
      t.n++; t.total += s.duracao_segundos!
      t.min = Math.min(t.min, s.duracao_segundos!); t.max = Math.max(t.max, s.duracao_segundos!)
      porTreino.set(s.treino_id, t)
    }
    return {
      total, media, n: durs.length,
      porTreino: Array.from(porTreino.values()).sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR')),
    }
  }, [finalizadas])

  const grafico = useMemo(() => [...finalizadas].reverse().slice(-30).map(s => ({
    rotulo: `${s.data.slice(8, 10)}/${s.data.slice(5, 7)}`,
    minutos: Math.round(s.duracao_segundos! / 60),
    treino: s.treinos?.titulo ?? '',
  })), [finalizadas])

  const lista = verTodas ? sessoes : sessoes.slice(0, 10)

  return (
    <div className="card p-5 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h2 className="text-xl tracking-[-0.02em] font-normal text-foreground">Tempo de treino</h2>
          <p className="text-sm text-muted-foreground">Do toque em “Iniciar treino” até “Finalizar”, cronometrado pelo aluno.</p>
        </div>
        <select value={dias} onChange={e => setDias(Number(e.target.value))} className="input-base h-10 w-auto text-sm" aria-label="Período">
          {PERIODOS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </div>

      {aberta && (
        <div className="rounded-xl border-2 border-primary p-4 flex items-center gap-3">
          <span className="relative flex h-2.5 w-2.5 flex-shrink-0" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full rounded-full bg-primary opacity-75 animate-ping motion-reduce:animate-none" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-primary" />
          </span>
          <p className="text-sm text-foreground">
            Treinando agora: <b className="font-medium">{aberta.treinos?.titulo ?? 'Treino'}</b>
            {' '}· começou às {hora(aberta.iniciado_em)} ({duracaoTexto(segundosDesde(aberta.iniciado_em))})
          </p>
        </div>
      )}

      {carregando ? (
        <div className="flex items-center justify-center h-40"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      ) : erro ? (
        <p role="alert" className="text-sm text-destructive">Não foi possível carregar os tempos: {erro}</p>
      ) : sessoes.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 h-32 rounded-xl bg-muted/30 border border-dashed border-border">
          <Timer className="h-6 w-6 text-muted-foreground opacity-60" strokeWidth={1.5} />
          <p className="text-sm text-muted-foreground text-center px-4">Nenhum treino cronometrado no período. Os tempos aparecem quando o aluno inicia e finaliza o treino no app.</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Kpi titulo="Treinos cronometrados" valor={String(resumo.n)} detalhe={`nos últimos ${PERIODOS.find(p => p.id === dias)?.label}`} />
            <Kpi titulo="Duração média" valor={duracaoTexto(resumo.media)} />
            <Kpi titulo="Tempo total" valor={duracaoTexto(resumo.total || null)} />
            <Kpi titulo="Sem finalizar" valor={String(esquecidas)} detalhe="iniciados e não encerrados" />
          </div>

          {grafico.length > 1 && (
            <div>
              <p className="text-sm font-medium text-foreground mb-2">Duração por sessão (min)</p>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={grafico} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                    <XAxis dataKey="rotulo" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                    <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} allowDecimals={false} />
                    <Tooltip
                      cursor={{ fill: 'hsl(var(--muted))' }}
                      formatter={(v: any) => [`${v} min`, 'Duração']}
                      labelFormatter={(l: any, p: any) => `${l} · ${p?.[0]?.payload?.treino ?? ''}`}
                      contentStyle={{ borderRadius: 12, fontSize: 12 }}
                    />
                    <Bar dataKey="minutos" fill={COR} radius={[6, 6, 0, 0]} maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {resumo.porTreino.length > 0 && (
            <div>
              <p className="text-sm font-medium text-foreground mb-2">Por treino</p>
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-xs text-muted-foreground">
                    <tr>
                      <th className="text-left font-medium px-4 py-2.5">Treino</th>
                      <th className="text-right font-medium px-4 py-2.5">Vezes</th>
                      <th className="text-right font-medium px-4 py-2.5">Média</th>
                      <th className="text-right font-medium px-4 py-2.5 whitespace-nowrap">Mais curto</th>
                      <th className="text-right font-medium px-4 py-2.5 whitespace-nowrap">Mais longo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resumo.porTreino.map(t => (
                      <tr key={t.titulo} className="border-t border-border">
                        <td className="px-4 py-2.5 text-foreground">{t.titulo}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{t.n}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums font-medium">{duracaoTexto(t.total / t.n)}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-muted-foreground">{duracaoTexto(t.min)}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-muted-foreground">{duracaoTexto(t.max)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div>
            <p className="text-sm font-medium text-foreground mb-2">Sessões</p>
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs text-muted-foreground">
                  <tr>
                    <th className="text-left font-medium px-4 py-2.5">Dia</th>
                    <th className="text-left font-medium px-4 py-2.5">Treino</th>
                    <th className="text-left font-medium px-4 py-2.5">Horário</th>
                    <th className="text-right font-medium px-4 py-2.5">Duração</th>
                  </tr>
                </thead>
                <tbody>
                  {lista.map(s => {
                    const emAndamento = s === aberta
                    return (
                      <tr key={s.id} className="border-t border-border">
                        <td className="px-4 py-2.5 whitespace-nowrap capitalize">
                          {format(new Date(s.iniciado_em), "EEE, d 'de' MMM", { locale: ptBR })}
                        </td>
                        <td className="px-4 py-2.5 text-foreground">{s.treinos?.titulo ?? 'Treino removido'}</td>
                        <td className="px-4 py-2.5 whitespace-nowrap tabular-nums text-muted-foreground">
                          {hora(s.iniciado_em)} – {s.finalizado_em && !s.duracao_ajustada ? hora(s.finalizado_em) : '…'}
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          {s.finalizado_em ? (
                            <span className="inline-flex items-center gap-1.5 tabular-nums font-medium">
                              {s.duracao_ajustada && (
                                <span title="O aluno esqueceu de finalizar e informou a duração" className="inline-flex items-center gap-1 text-xs font-normal text-muted-foreground">
                                  <PenLine className="h-3 w-3" aria-hidden /> informado
                                </span>
                              )}
                              {duracaoTexto(s.duracao_segundos)}
                            </span>
                          ) : (
                            <span className={cn('text-xs font-medium px-2 py-0.5 rounded-full',
                              emAndamento ? 'bg-[rgba(232,121,159,0.15)] text-foreground' : 'bg-muted text-muted-foreground')}>
                              {emAndamento ? 'Em andamento' : 'Não finalizado'}
                            </span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {sessoes.length > 10 && (
              <button onClick={() => setVerTodas(v => !v)} className="link-rose mt-2 min-h-[44px] text-sm">
                {verTodas ? 'Mostrar menos' : `Ver todas (${sessoes.length})`}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )
}
