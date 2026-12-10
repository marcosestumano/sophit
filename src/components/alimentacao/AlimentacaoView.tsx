'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { format, subDays } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { Sunrise, Sun, Sunset, Cookie, Plus, Settings, Trash2, Loader2, Utensils, ChevronDown, Check } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { AppScreen, ScreenHeader, IconChip, ProgressBar, CORES } from '@/components/app/AppShell'
import { Sheet, Field } from '@/components/app/Sheet'
import { dateKey, parseKey, DIAS_CURTOS } from '@/lib/dates'
import { REFEICOES, somar, metaKcal, fmtKcal, fmtG, refeicaoDoHorario, type RefeicaoId } from '@/lib/alimentacao'
import { AdicionarAlimentoSheet, type RegistroAlimento } from '@/components/alimentacao/AdicionarAlimentoSheet'
import { cn } from '@/lib/utils'

interface Props {
  userId: string
  metasPlano: { kcal: number | null; proteina: number | null; carbo: number | null; gordura: number | null }
  metaPropriaKcal: number | null
  buscaAtiva: boolean
  baseEmIngles: boolean
}

const ICONES: Record<RefeicaoId, any> = { cafe: Sunrise, almoco: Sun, jantar: Sunset, lanches: Cookie }

const pct = (v: number, meta: number) => (meta > 0 ? Math.round((v / meta) * 100) : 0)

export function AlimentacaoView({ userId, metasPlano, metaPropriaKcal, buscaAtiva, baseEmIngles }: Props) {
  const supabase = useMemo(() => createClient(), [])
  const todayKey = dateKey()
  const dias = useMemo(() => Array.from({ length: 7 }, (_, i) => dateKey(subDays(parseKey(todayKey), 6 - i))), [todayKey])

  const [metaPropria, setMetaPropria] = useState(metaPropriaKcal)
  const meta = metaKcal(metasPlano.kcal, metaPropria)
  const [registros, setRegistros] = useState<RegistroAlimento[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [removendo, setRemovendo] = useState<string | null>(null)
  const [selected, setSelected] = useState(todayKey)
  const [fechadas, setFechadas] = useState<Set<RefeicaoId>>(new Set())
  const [adicionarEm, setAdicionarEm] = useState<RefeicaoId | null>(null)
  const [sheetMeta, setSheetMeta] = useState(false)

  const carregar = useCallback(async () => {
    setCarregando(true)
    const { data, error } = await supabase.from('alimentacao_registros').select('*')
      .eq('user_id', userId).gte('data', dias[0]).lte('data', todayKey)
      .order('created_at', { ascending: true })
    if (error) {
      setErro(error.message.includes('alimentacao_registros')
        ? 'O registro de alimentação ainda não está ativo. Rode a migration 012_alimentacao.sql no Supabase.'
        : 'Não foi possível carregar seus registros. Confira a conexão.')
    } else setErro(null)
    setRegistros(((data ?? []) as any[]).map(r => ({ ...r, data: String(r.data).slice(0, 10),
      kcal: Number(r.kcal), proteina: Number(r.proteina), carbo: Number(r.carbo), gordura: Number(r.gordura), quantidade: Number(r.quantidade) })))
    setCarregando(false)
  }, [supabase, userId, dias, todayKey])

  useEffect(() => { carregar() }, [carregar])

  const doDia = registros.filter(r => r.data === selected)
  const totalDia = somar(doDia)
  const kcalDo = (k: string) => somar(registros.filter(r => r.data === k)).kcal
  const falta = meta.kcal - totalDia.kcal
  const ehHoje = selected === todayKey

  async function remover(id: string) {
    setRemovendo(id)
    const { data, error } = await supabase.from('alimentacao_registros').delete()
      .eq('id', id).eq('user_id', userId).select('id')
    setRemovendo(null)
    if (error || !data?.length) { setErro('Não foi possível remover. Confira a conexão e tente de novo.'); return }
    setRegistros(rs => rs.filter(r => r.id !== id))
  }

  const alternar = (id: RefeicaoId) => setFechadas(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const rotuloDia = (k: string) => k === todayKey ? 'Hoje' : k === dias[5] ? 'Ontem' : format(parseKey(k), "EEEE, d 'de' MMMM", { locale: ptBR })

  return (
    <AppScreen>
      <ScreenHeader
        title="Alimentação"
        sub={meta.origem === 'profissional' ? `Meta do seu profissional: ${fmtKcal(meta.kcal)} kcal por dia` : `Meta de ${fmtKcal(meta.kcal)} kcal por dia`}
        right={
          <button onClick={() => setSheetMeta(true)} aria-label="Ajustar meta de calorias"
            className="press h-11 w-11 rounded-full flex items-center justify-center hover:bg-muted -mr-2.5">
            <Settings className="h-[22px] w-[22px]" strokeWidth={1.75} />
          </button>
        }
      />

      {/* Semana: escolhe o dia; o check marca dias com registro */}
      <div className="grid grid-cols-7 gap-1 mt-3" role="group" aria-label="Escolha o dia">
        {dias.map(k => {
          const sel = k === selected
          const tem = kcalDo(k) > 0
          const dow = (parseKey(k).getDay() + 6) % 7
          return (
            <button key={k} type="button" onClick={() => setSelected(k)} aria-pressed={sel}
              aria-label={`${format(parseKey(k), "EEEE, d 'de' MMMM", { locale: ptBR })}${tem ? `: ${fmtKcal(kcalDo(k))} kcal` : ', sem registro'}`}
              className="press flex flex-col items-center gap-1.5 py-1">
              <span className={cn('h-10 w-10 rounded-full flex items-center justify-center border-2 transition-colors',
                sel ? 'bg-foreground border-foreground text-background' : tem ? 'border-[var(--cor-dieta)]' : 'border-border')}>
                {tem ? <Check className="h-4 w-4" strokeWidth={2.25} style={sel ? undefined : { color: CORES.dieta }} />
                  : <span className="text-sm tabular-nums">{format(parseKey(k), 'd')}</span>}
              </span>
              <span className={cn('text-xs font-medium', sel ? 'text-foreground' : 'text-muted-foreground')}>
                {k === todayKey ? 'Hoje' : DIAS_CURTOS[dow]}
              </span>
            </button>
          )
        })}
      </div>

      {/* Resumo do dia — o painel escuro da tela */}
      <section aria-label={`Resumo de ${rotuloDia(selected)}`} className="app-panel mt-4 p-5">
        <div className="flex items-center gap-5">
          <Anel pct={pct(totalDia.kcal, meta.kcal)} carregando={carregando}>
            <span className="text-[28px] leading-none tracking-[-0.04em] tabular-nums">{fmtKcal(totalDia.kcal)}</span>
            <span className="text-xs opacity-70 mt-1">de {fmtKcal(meta.kcal)} kcal</span>
          </Anel>
          <div className="flex-1 min-w-0">
            <p className="text-sm opacity-70 first-letter:uppercase">{rotuloDia(selected)}</p>
            <p className="text-lg mt-0.5" aria-live="polite">
              {falta > 0
                ? <>Faltam <span className="font-medium tabular-nums">{fmtKcal(falta)} kcal</span></>
                : <>Meta atingida{falta < 0 ? <span className="opacity-70"> · {fmtKcal(-falta)} a mais</span> : null}</>}
            </p>
            <span className="inline-block mt-2 text-xs font-medium px-2.5 py-1 rounded-full bg-[#3a3032] dark:bg-[#e9e1e0]">
              {pct(totalDia.kcal, meta.kcal)}% da meta
            </span>
          </div>
        </div>
        <dl className="grid grid-cols-3 gap-3 mt-5">
          <Macro rotulo="Proteína" valor={totalDia.proteina} meta={metasPlano.proteina} />
          <Macro rotulo="Carboidrato" valor={totalDia.carbo} meta={metasPlano.carbo} />
          <Macro rotulo="Gordura" valor={totalDia.gordura} meta={metasPlano.gordura} />
        </dl>
      </section>

      {erro && <p role="alert" className="form-error mt-3">{erro}</p>}

      {/* Refeições */}
      <div className="space-y-3 mt-4">
        {REFEICOES.map(ref => {
          const itens = doDia.filter(r => r.refeicao === ref.id)
          const t = somar(itens)
          const aberta = !fechadas.has(ref.id) && itens.length > 0
          const I = ICONES[ref.id]
          return (
            <section key={ref.id} className="app-card overflow-hidden" aria-label={ref.nome}>
              <div className="flex items-center gap-3 p-3 pl-4">
                <button type="button" onClick={() => itens.length && alternar(ref.id)} aria-expanded={itens.length ? aberta : undefined}
                  disabled={!itens.length} className="flex-1 min-w-0 flex items-center gap-3 text-left">
                  <IconChip icon={I} color={CORES.dieta} tint={CORES.dietaTint} size={44} />
                  <span className="flex-1 min-w-0">
                    <span className="block text-lg text-foreground leading-tight">{ref.nome}</span>
                    <span className="block text-[13px] text-muted-foreground truncate tabular-nums">
                      {itens.length
                        ? `P ${fmtG(t.proteina)} g · C ${fmtG(t.carbo)} g · G ${fmtG(t.gordura)} g · ${pct(t.kcal, meta.kcal)}%`
                        : 'Nada registrado'}
                    </span>
                  </span>
                  <span className="text-right flex-shrink-0">
                    <span className="block text-xl tracking-[-0.02em] tabular-nums text-foreground leading-tight">{fmtKcal(t.kcal)}</span>
                    <span className="block text-[11px] text-muted-foreground">kcal</span>
                  </span>
                  {itens.length > 0 && <ChevronDown className={cn('h-4 w-4 text-muted-foreground transition-transform', aberta && 'rotate-180')} strokeWidth={1.75} />}
                </button>
                <button type="button" onClick={() => setAdicionarEm(ref.id)} aria-label={`Adicionar alimento em ${ref.nome}`}
                  className="press h-11 w-11 flex-shrink-0 rounded-full flex items-center justify-center hover:bg-muted" style={{ color: CORES.dieta }}>
                  <Plus className="h-6 w-6" strokeWidth={2} />
                </button>
              </div>
              {aberta && (
                <ul className="border-t border-border">
                  {itens.map((r, i) => (
                    <li key={r.id} className={cn('flex items-center gap-3 pl-4 pr-2 py-3', i > 0 && 'border-t border-border')}>
                      <div className="flex-1 min-w-0">
                        <p className="text-foreground truncate">{r.nome}{r.marca ? <span className="text-muted-foreground"> · {r.marca}</span> : null}</p>
                        <p className="text-[13px] truncate" style={{ color: CORES.dieta }}>{descricaoPorcao(r)}</p>
                        <p className="text-xs text-muted-foreground tabular-nums mt-0.5">
                          P {fmtG(r.proteina)} · C {fmtG(r.carbo)} · G {fmtG(r.gordura)}
                        </p>
                      </div>
                      <span className="text-foreground tabular-nums">{fmtKcal(r.kcal)}</span>
                      <button type="button" onClick={() => remover(r.id)} disabled={removendo === r.id}
                        aria-label={`Remover ${r.nome}`}
                        className="press h-11 w-11 rounded-full flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 disabled:opacity-50">
                        {removendo === r.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-[18px] w-[18px]" strokeWidth={1.75} />}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )
        })}
      </div>

      {!carregando && doDia.length === 0 && !erro && (
        <button type="button" onClick={() => setAdicionarEm(ehHoje ? refeicaoDoHorario() : 'almoco')}
          className="btn-primary w-full h-12 mt-4">
          <Utensils className="h-4 w-4" /> Registrar o que você comeu
        </button>
      )}

      <p className="text-xs text-muted-foreground text-center mt-6">
        Dados nutricionais: Tabela TACO (NEPA/UNICAMP)
        {buscaAtiva && <> · <a href="https://www.fatsecret.com" target="_blank" rel="noopener noreferrer" className="underline">Powered by fatsecret</a></>}
      </p>

      <AdicionarAlimentoSheet
        open={adicionarEm !== null}
        refeicao={adicionarEm ?? 'almoco'}
        data={selected}
        userId={userId}
        buscaAtiva={buscaAtiva}
        baseEmIngles={baseEmIngles}
        onClose={() => setAdicionarEm(null)}
        onAdicionado={r => {
          setRegistros(rs => [...rs, r])
          setFechadas(s => { const n = new Set(s); n.delete(r.refeicao); return n })
        }}
      />
      <SheetMeta open={sheetMeta} onClose={() => setSheetMeta(false)} userId={userId}
        metaProfissional={meta.origem === 'profissional' ? meta.kcal : null}
        metaPropria={metaPropria}
        onSalvo={kcal => { setMetaPropria(kcal); setSheetMeta(false) }} />
    </AppScreen>
  )
}

function descricaoPorcao(r: RegistroAlimento) {
  if (!r.porcao) return r.quantidade === 1 ? '1 porção' : `${fmtG(r.quantidade)} porções`
  return r.quantidade === 1 ? r.porcao : `${fmtG(r.quantidade)} × ${r.porcao}`
}

function Macro({ rotulo, valor, meta }: { rotulo: string; valor: number; meta: number | null }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs opacity-70">{rotulo}</dt>
      <dd className="tabular-nums">
        <span className="text-lg">{fmtG(valor)}</span>
        <span className="text-sm opacity-70"> {meta ? `/ ${fmtG(meta)} g` : 'g'}</span>
      </dd>
      {meta ? <ProgressBar value={pct(valor, meta)} color={CORES.dieta} track="rgba(255,255,255,0.14)" className="mt-1.5" /> : null}
    </div>
  )
}

/** Anel de progresso (SVG). Passa de 100% sem quebrar: o anel só fecha. */
function Anel({ pct, carregando, children }: { pct: number; carregando: boolean; children: React.ReactNode }) {
  const tam = 132, traco = 11, r = (tam - traco) / 2, circ = 2 * Math.PI * r
  const prog = carregando ? 0 : Math.min(100, Math.max(0, pct))
  return (
    <div className="relative flex-shrink-0" style={{ width: tam, height: tam }} role="img" aria-label={`${pct}% da meta de calorias`}>
      <svg width={tam} height={tam} className="-rotate-90" aria-hidden="true">
        <circle cx={tam / 2} cy={tam / 2} r={r} fill="none" stroke="currentColor" strokeOpacity={0.14} strokeWidth={traco} />
        <circle cx={tam / 2} cy={tam / 2} r={r} fill="none" stroke={CORES.dieta} strokeWidth={traco} strokeLinecap="round"
          strokeDasharray={circ} strokeDashoffset={circ * (1 - prog / 100)}
          className="transition-[stroke-dashoffset] duration-700 motion-reduce:transition-none" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        {carregando ? <Loader2 className="h-6 w-6 animate-spin opacity-70" /> : children}
      </div>
    </div>
  )
}

function SheetMeta({ open, onClose, userId, metaProfissional, metaPropria, onSalvo }: {
  open: boolean; onClose: () => void; userId: string
  metaProfissional: number | null; metaPropria: number | null
  onSalvo: (kcal: number | null) => void
}) {
  const [valor, setValor] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => { if (open) { setValor(metaPropria ? String(metaPropria) : ''); setErro(null) } }, [open, metaPropria])
  const kcal = Math.round(Number(valor))
  const valido = Number.isFinite(kcal) && kcal >= 800 && kcal <= 8000

  async function salvar() {
    setSalvando(true)
    setErro(null)
    const { error } = await createClient().from('alimentacao_config')
      .upsert({ user_id: userId, meta_kcal: kcal, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
    setSalvando(false)
    if (error) { setErro('Não foi possível salvar a meta. Confira a conexão e tente de novo.'); return }
    onSalvo(kcal)
  }

  if (metaProfissional) {
    return (
      <Sheet open={open} onClose={onClose} title="Meta de calorias">
        <p className="text-[28px] leading-tight tracking-[-0.03em] text-foreground">{fmtKcal(metaProfissional)} kcal por dia</p>
        <p className="text-muted-foreground mt-2">
          Essa meta foi definida pelo seu profissional no plano de dieta. Para mudar, converse com ele.
        </p>
      </Sheet>
    )
  }

  return (
    <Sheet open={open} onClose={onClose} title="Meta de calorias"
      footer={
        <button onClick={salvar} disabled={!valido || salvando} className="btn-primary w-full h-12">
          {salvando && <Loader2 className="h-4 w-4 animate-spin" />} Salvar meta
        </button>
      }>
      <Field label="Meta diária (kcal)">
        <input className="input-base" inputMode="numeric" value={valor}
          onChange={e => setValor(e.target.value.replace(/[^0-9]/g, ''))} placeholder="Ex: 2200" />
      </Field>
      {valor && !valido && <p className="form-error">Use um valor entre 800 e 8.000 kcal.</p>}
      <p className="text-sm text-muted-foreground mt-4">
        Se o seu profissional definir calorias no plano de dieta, a meta dele passa a valer no lugar desta.
      </p>
      {erro && <p role="alert" className="form-error">{erro}</p>}
    </Sheet>
  )
}
