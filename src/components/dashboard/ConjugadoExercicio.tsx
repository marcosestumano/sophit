'use client'

import { useEffect, useState } from 'react'
import { ChevronDown, ChevronUp, Link2, Loader2, Save, CheckCircle2, Check, Timer, TrendingUp, TrendingDown, Minus, RotateCcw } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useDescanso } from '@/components/treinos/Descanso'
import { IncentivoFlutuante } from '@/components/treinos/MensagemCarga'
import { AnimacaoExercicio } from '@/components/treinos/AnimacaoExercicio'
import { HistoricoCargas, type RegistroHistorico } from '@/components/treinos/HistoricoCargas'
import { animacaoDoExercicio } from '@/lib/animacoes/catalogo'
import { mensagemCarga, type RegistroCarga } from '@/lib/incentivo'
import { dateKey } from '@/lib/dates'
import { nomeConjugado } from '@/lib/secoes'
import { cn } from '@/lib/utils'

interface Exercicio {
  nome: string
  series: number
  reps: string
  carga?: string
  observacoes?: string
  categoria?: string | null
  animacao?: string | null
}

interface Props {
  id: string
  letra: string
  exercicios: Exercicio[]
  treinoId: string
  userId: string
  /** Número do primeiro exercício do conjugado dentro do bloco (1, 2, 3...) */
  numeroInicial: number
}

interface Ultimas { ultima: number | null; anterior: number | null }

/** Rodadas concluídas hoje ficam no aparelho, para não perder se a tela recarregar. */
function chaveRodadas(treinoId: string, id: string) {
  return `conjugado:${treinoId}:${id}:${dateKey()}`
}
function lerRodadas(chave: string): number {
  try { return Number(sessionStorage.getItem(chave)) || 0 } catch { return 0 }
}
function gravarRodadas(chave: string, n: number) {
  try { sessionStorage.setItem(chave, String(n)) } catch { /* sem storage: fica só na memória */ }
}

/**
 * Conjugado (bi-set, tri-set...): os exercícios são feitos em sequência dentro de cada rodada,
 * com descanso no fim da rodada. As cargas de todos são salvas num toque só
 * (cada exercício continua com o próprio registro em progressao_exercicios).
 */
export function ConjugadoExercicio({ id, letra, exercicios, treinoId, userId, numeroInicial }: Props) {
  const descanso = useDescanso()
  const rodadas = Math.max(...exercicios.map(e => Number(e.series) || 1))
  const nome = nomeConjugado(exercicios.length)
  const chave = chaveRodadas(treinoId, id)

  const [expanded, setExpanded] = useState(false)
  const [feitas, setFeitas] = useState(0)
  const [ultimas, setUltimas] = useState<Record<string, Ultimas>>({})
  // Histórico de cada exercício (mais antigo → mais novo), para as mensagens de incentivo
  const [historicos, setHistoricos] = useState<Record<string, RegistroCarga[]>>({})
  // Registros de cada exercício (mais novo → mais antigo), para listar e permitir remover
  const [registros, setRegistros] = useState<Record<string, RegistroHistorico[]>>({})
  // Muda quando um registro é removido, para recarregar últimas cargas e incentivos
  const [versao, setVersao] = useState(0)
  // Exercício em foco: só ele mostra o card de incentivo (evita 3 mensagens de uma vez)
  const [focado, setFocado] = useState(0)
  const [carregando, setCarregando] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [form, setForm] = useState(() => exercicios.map(e => ({
    carga: e.carga?.replace(/[^0-9.]/g, '') ?? '',
    reps: e.reps,
  })))

  useEffect(() => { setFeitas(lerRodadas(chave)) }, [chave])

  useEffect(() => {
    let vivo = true
    setCarregando(true)
    createClient().from('progressao_exercicios').select('id, exercicio_nome, carga, series, reps, observacoes, data_registro')
      // Sem filtrar pelo treino: inclui o mesmo exercício nos treinos de meses anteriores
      .eq('user_id', userId)
      .in('exercicio_nome', exercicios.map(e => e.nome))
      .order('data_registro', { ascending: false }).order('created_at', { ascending: false }).limit(60)
      .then(({ data }) => {
        if (!vivo) return
        const m: Record<string, Ultimas> = {}
        const h: Record<string, RegistroCarga[]> = {}
        const r: Record<string, RegistroHistorico[]> = {}
        for (const e of exercicios) {
          const regs = (data ?? []).filter(x => x.exercicio_nome === e.nome)
          m[e.nome] = { ultima: regs[0] ? Number(regs[0].carga) : null, anterior: regs[1] ? Number(regs[1].carga) : null }
          h[e.nome] = [...regs].reverse()
          r[e.nome] = regs.slice(0, 10)
        }
        setUltimas(m)
        setHistoricos(h)
        setRegistros(r)
        setCarregando(false)
      })
    return () => { vivo = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, treinoId, saved, versao])

  function concluirRodada() {
    const n = Math.min(feitas + 1, rodadas)
    setFeitas(n)
    gravarRodadas(chave, n)
    if (n < rodadas) descanso.abrir(`${nome} ${letra} · rodada ${n} de ${rodadas}`)
  }

  function reiniciar() {
    setFeitas(0)
    gravarRodadas(chave, 0)
  }

  const preenchidos = form.filter(f => f.carga !== '' && !Number.isNaN(parseFloat(f.carga)))

  async function salvar() {
    if (!preenchidos.length) return
    setSaving(true)
    setErro(null)
    const linhas = exercicios.flatMap((e, i) => {
      const carga = parseFloat(form[i].carga)
      if (form[i].carga === '' || Number.isNaN(carga)) return []
      return [{
        user_id: userId,
        treino_id: treinoId,
        exercicio_nome: e.nome,
        carga,
        series: feitas || Number(e.series) || 1,
        reps: form[i].reps,
        observacoes: `${nome} ${letra}`,
        data_registro: dateKey(),
      }]
    })
    const { error } = await createClient().from('progressao_exercicios').insert(linhas)
    setSaving(false)
    if (error) {
      console.error('Erro ao salvar conjugado:', error)
      setErro('Não foi possível salvar. Confira a conexão e tente de novo.')
      return
    }
    setSaved(true)
    setTimeout(() => setSaved(false), 2500)
  }

  const completo = feitas >= rodadas

  return (
    <div className="rounded-xl overflow-hidden border border-[#e8799f]/60 border-l-[3px]">
      <button onClick={() => setExpanded(!expanded)} aria-expanded={expanded}
        className="w-full flex items-start gap-3 p-4 hover:bg-muted/40 transition-colors text-left">
        <div className="h-7 w-7 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5"
          style={{ background: 'rgba(232,121,159,0.15)', color: 'var(--rose-text)' }}>
          {completo ? <Check className="h-4 w-4" strokeWidth={2.25} /> : <Link2 className="h-3.5 w-3.5" />}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium" style={{ color: 'var(--rose-text)' }}>
            {nome} {letra} · {rodadas} rodada{rodadas !== 1 ? 's' : ''}{feitas > 0 ? ` · ${Math.min(feitas, rodadas)}/${rodadas} feitas` : ''}
          </p>
          {exercicios.map((e, i) => (
            <p key={e.nome + i} className="text-sm font-medium text-foreground leading-snug">
              <span className="text-muted-foreground tabular-nums mr-1.5">{numeroInicial + i}</span>{e.nome}
              <span className="ml-1.5 text-xs font-normal text-muted-foreground">{e.reps} reps{e.carga ? ` · ${e.carga}` : ''}</span>
            </p>
          ))}
        </div>
        {expanded ? <ChevronUp className="h-4 w-4 text-muted-foreground mt-1" /> : <ChevronDown className="h-4 w-4 text-muted-foreground mt-1" />}
      </button>

      {expanded && (
        <div className="border-t border-border p-4 space-y-5 animate-slide-up">
          {/* Execução animada do exercício em foco (troca pelos números) */}
          {exercicios.some(e => animacaoDoExercicio(e)) && (
            <div className="space-y-2">
              <div className="flex gap-1.5 overflow-x-auto" role="tablist" aria-label="Ver execução de">
                {exercicios.map((e, i) => (
                  <button key={e.nome + i} type="button" role="tab" aria-selected={focado === i} onClick={() => setFocado(i)}
                    className={cn('press h-9 flex-shrink-0 rounded-full border px-3 text-xs font-medium max-w-[200px] truncate transition-colors',
                      focado === i ? 'bg-foreground text-background border-foreground' : 'border-border text-foreground hover:bg-muted')}>
                    <span className="tabular-nums">{numeroInicial + i}</span> · {e.nome}
                  </button>
                ))}
              </div>
              {animacaoDoExercicio(exercicios[focado] ?? {})
                ? <AnimacaoExercicio key={focado} nome={exercicios[focado].nome} animacao={exercicios[focado].animacao} />
                : <p className="rounded-xl bg-muted/50 px-3 py-2.5 text-sm text-muted-foreground">Este exercício ainda não tem animação.</p>}
            </div>
          )}

          {/* Rodadas */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-medium text-muted-foreground">
                Faça {exercicios.map((_, i) => numeroInicial + i).join(' → ')} sem pausa e descanse no fim da rodada
              </p>
              {feitas > 0 && (
                <button type="button" onClick={reiniciar} aria-label="Zerar rodadas"
                  className="p-1.5 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted">
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <div className="flex gap-1.5 mb-3" aria-label={`${feitas} de ${rodadas} rodadas feitas`}>
              {Array.from({ length: rodadas }, (_, i) => (
                <span key={i} className={cn('h-2 flex-1 rounded-full transition-colors', i < feitas ? 'bg-[#e8799f]' : 'bg-muted')} />
              ))}
            </div>
            <button type="button" onClick={concluirRodada} disabled={completo}
              className={cn('w-full h-12 text-sm', completo ? 'btn-secondary' : 'btn-primary')}>
              {completo
                ? <><CheckCircle2 className="h-4 w-4" /> Todas as rodadas feitas</>
                : <><Timer className="h-4 w-4" strokeWidth={1.75} /> Concluí a rodada {feitas + 1}{feitas + 1 < rodadas ? ' · descansar' : ''}</>}
            </button>
          </div>

          {/* Cargas */}
          <div>
            <p className="text-xs font-medium text-muted-foreground mb-3">Cargas de hoje</p>
            <div className="space-y-3">
              {exercicios.map((e, i) => {
                const u = ultimas[e.nome]
                const diff = u?.ultima != null && u?.anterior != null ? Math.round((u.ultima - u.anterior) * 10) / 10 : null
                return (
                  <div key={e.nome + i} className="rounded-lg bg-muted/30 p-3">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-xs text-muted-foreground tabular-nums">{numeroInicial + i}</span>
                      <p className="flex-1 min-w-0 text-sm font-medium text-foreground truncate">{e.nome}</p>
                      {carregando ? <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" /> : u?.ultima != null && (
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                          último {u.ultima} kg
                          {diff !== null && (diff > 0
                            ? <TrendingUp className="h-3 w-3 text-green-600" aria-label="subiu" />
                            : diff < 0 ? <TrendingDown className="h-3 w-3 text-red-600" aria-label="caiu" />
                            : <Minus className="h-3 w-3" aria-label="igual" />)}
                        </span>
                      )}
                    </div>
                    <IncentivoFlutuante ativo={expanded && !carregando && focado === i} exercicio={e.nome}
                      incentivo={carregando ? null : mensagemCarga({ nome: e.nome, historico: historicos[e.nome] ?? [], cargaDigitada: form[i].carga, categoria: e.categoria })} />
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="form-label text-xs" htmlFor={`conj-${id}-${i}-carga`}>Carga (kg)</label>
                        <input id={`conj-${id}-${i}-carga`} type="number" step="0.5" inputMode="decimal"
                          value={form[i].carga} placeholder="Ex: 40"
                          onFocus={() => setFocado(i)}
                          onChange={ev => setForm(f => f.map((x, k) => k === i ? { ...x, carga: ev.target.value } : x))}
                          className="input-base" />
                      </div>
                      <div>
                        <label className="form-label text-xs" htmlFor={`conj-${id}-${i}-reps`}>Repetições</label>
                        <input id={`conj-${id}-${i}-reps`} type="text"
                          value={form[i].reps}
                          onChange={ev => setForm(f => f.map((x, k) => k === i ? { ...x, reps: ev.target.value } : x))}
                          className="input-base" />
                      </div>
                    </div>
                    {e.observacoes && <p className="text-xs text-muted-foreground mt-2">{e.observacoes}</p>}
                  </div>
                )
              })}
            </div>

            <button onClick={salvar} disabled={saving || !preenchidos.length} className="btn-primary h-12 text-sm w-full mt-3">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : saved ? <CheckCircle2 className="h-4 w-4" /> : <Save className="h-4 w-4" />}
              {saved
                ? 'Salvo!'
                : preenchidos.length === exercicios.length || !preenchidos.length
                  ? `Salvar ${nome.toLowerCase()}`
                  : `Salvar ${preenchidos.length} de ${exercicios.length} (sem carga fica de fora)`}
            </button>
            {erro && <p role="alert" className="form-error">{erro}</p>}
            <p className="text-[11px] text-muted-foreground mt-2">
              Cada exercício entra na sua própria progressão de carga, como se fosse feito separado.
            </p>
          </div>

          {/* Histórico de cada exercício — permite remover carga salva no exercício errado */}
          {exercicios.some(e => registros[e.nome]?.length) && (
            <div className="space-y-4">
              {exercicios.map((e, i) => (
                <HistoricoCargas
                  key={e.nome + i}
                  titulo={`Histórico · ${numeroInicial + i} ${e.nome}`}
                  registros={registros[e.nome] ?? []}
                  userId={userId}
                  onRemovido={rid => {
                    setRegistros(r => ({ ...r, [e.nome]: (r[e.nome] ?? []).filter(x => x.id !== rid) }))
                    setVersao(v => v + 1)
                  }}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
