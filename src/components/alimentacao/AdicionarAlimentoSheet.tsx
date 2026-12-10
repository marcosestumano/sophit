'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Search, Loader2, Plus, ArrowLeft, PencilLine, History } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Sheet, Field } from '@/components/app/Sheet'
import { CORES } from '@/components/app/AppShell'
import { nomeRefeicao, fmtKcal, fmtG, lerNumero, type RefeicaoId, type Macros } from '@/lib/alimentacao'
import type { AlimentoBusca, AlimentoDetalhe, Porcao } from '@/lib/fatsecret'
import { carregarTaco, buscarTaco, FONTE_TACO, type AlimentoTaco } from '@/lib/taco'
import { cn } from '@/lib/utils'

export interface RegistroAlimento extends Macros {
  id: string
  data: string
  refeicao: RefeicaoId
  nome: string
  marca: string | null
  porcao: string | null
  quantidade: number
  origem: 'fatsecret' | 'manual' | 'taco'
  fatsecret_food_id: string | null
  fatsecret_serving_id: string | null
  taco_id: number | null
  created_at: string
}

type NovoRegistro = Omit<RegistroAlimento, 'id' | 'created_at' | 'data' | 'refeicao'>
type Modo = 'busca' | 'detalhe' | 'detalheTaco' | 'manual'
type Fonte = 'taco' | 'fatsecret'

interface Props {
  open: boolean
  refeicao: RefeicaoId
  data: string
  userId: string
  /** FatSecret configurada no servidor (a TACO funciona sempre) */
  buscaAtiva: boolean
  baseEmIngles: boolean
  onClose: () => void
  onAdicionado: (r: RegistroAlimento) => void
}

const r1 = (n: number) => Math.round(n * 10) / 10

export function AdicionarAlimentoSheet({ open, refeicao, data, userId, buscaAtiva, baseEmIngles, onClose, onAdicionado }: Props) {
  const supabase = useMemo(() => createClient(), [])
  const [modo, setModo] = useState<Modo>('busca')
  const [fonte, setFonte] = useState<Fonte>('taco')
  const [termo, setTermo] = useState('')
  const [taco, setTaco] = useState<Awaited<ReturnType<typeof carregarTaco>> | null>(null)
  const [resultados, setResultados] = useState<AlimentoBusca[]>([])
  const [buscando, setBuscando] = useState(false)
  const [erroBusca, setErroBusca] = useState<string | null>(null)
  const [recentes, setRecentes] = useState<NovoRegistro[]>([])
  const [escolhido, setEscolhido] = useState<AlimentoBusca | null>(null)
  const [escolhidoTaco, setEscolhidoTaco] = useState<AlimentoTaco | null>(null)
  const [salvando, setSalvando] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const ultimaBusca = useRef(0)

  // Reinicia ao abrir, carrega a TACO e os recentes (re-adicionar sem buscar de novo)
  useEffect(() => {
    if (!open) return
    setModo('busca'); setFonte('taco')
    setTermo(''); setResultados([]); setErroBusca(null); setEscolhido(null); setEscolhidoTaco(null); setErro(null)
    carregarTaco().then(setTaco).catch(() => setErroBusca('Não foi possível carregar a tabela de alimentos.'))
    supabase.from('alimentacao_registros')
      .select('*')
      .eq('user_id', userId).order('created_at', { ascending: false }).limit(60)
      .then(({ data: rs }) => {
        const vistos = new Set<string>()
        const unicos: NovoRegistro[] = []
        for (const r of (rs ?? []) as any[]) {
          const chave = `${r.nome}|${r.porcao}|${r.quantidade}`
          if (vistos.has(chave)) continue
          vistos.add(chave)
          unicos.push({
            nome: r.nome, marca: r.marca, porcao: r.porcao, origem: r.origem,
            fatsecret_food_id: r.fatsecret_food_id ?? null, fatsecret_serving_id: r.fatsecret_serving_id ?? null, taco_id: r.taco_id ?? null,
            quantidade: Number(r.quantidade), kcal: Number(r.kcal), proteina: Number(r.proteina), carbo: Number(r.carbo), gordura: Number(r.gordura),
          })
          if (unicos.length >= 8) break
        }
        setRecentes(unicos)
      })
  }, [open, supabase, userId])

  const resultadosTaco = useMemo(() => (taco && fonte === 'taco' ? buscarTaco(taco, termo) : []), [taco, termo, fonte])

  // FatSecret: busca com espera de 400 ms após parar de digitar
  useEffect(() => {
    if (modo !== 'busca' || fonte !== 'fatsecret') return
    const q = termo.trim()
    if (q.length < 2) { setResultados([]); setErroBusca(null); setBuscando(false); return }
    const id = ++ultimaBusca.current
    setBuscando(true)
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/alimentos/buscar?q=${encodeURIComponent(q)}`)
        const json = await res.json()
        if (id !== ultimaBusca.current) return
        if (!res.ok) { setErroBusca(json.erro ?? 'Não foi possível buscar agora.'); setResultados([]) }
        else { setErroBusca(null); setResultados(json.alimentos ?? []) }
      } catch {
        if (id === ultimaBusca.current) setErroBusca('Sem conexão. Tente de novo.')
      } finally {
        if (id === ultimaBusca.current) setBuscando(false)
      }
    }, 400)
    return () => clearTimeout(t)
  }, [termo, modo, fonte])

  function trocarFonte(f: Fonte) {
    setFonte(f); setErroBusca(null); setResultados([])
    if (f === 'taco') { ultimaBusca.current++; setBuscando(false) }
  }

  async function salvar(novo: NovoRegistro, chave: string) {
    setSalvando(chave)
    setErro(null)
    const linha: Record<string, unknown> = { ...novo, user_id: userId, data, refeicao,
      kcal: r1(novo.kcal), proteina: r1(novo.proteina), carbo: r1(novo.carbo), gordura: r1(novo.gordura) }
    // taco_id só existe depois da migration 013: não manda a coluna à toa
    if (linha.taco_id == null) delete linha.taco_id
    const { data: row, error } = await supabase.from('alimentacao_registros').insert(linha).select('*').single()
    setSalvando(null)
    if (error || !row) {
      console.error('Erro ao registrar alimento:', error)
      setErro(error?.message?.match(/taco|origem_check/)
        ? 'Para salvar alimentos da tabela brasileira, rode a migration 013_alimentacao_taco.sql no Supabase.'
        : 'Não foi possível registrar. Confira a conexão e tente de novo.')
      return false
    }
    onAdicionado({ ...(row as any), data: String(row.data).slice(0, 10), quantidade: Number(row.quantidade), taco_id: (row as any).taco_id ?? null,
      kcal: Number(row.kcal), proteina: Number(row.proteina), carbo: Number(row.carbo), gordura: Number(row.gordura) })
    onClose()
    return true
  }

  const titulo = modo === 'manual' ? 'Adicionar manualmente'
    : modo === 'detalhe' && escolhido ? escolhido.nome
    : modo === 'detalheTaco' && escolhidoTaco ? escolhidoTaco.nome
    : `Adicionar em ${nomeRefeicao(refeicao)}`
  const q = termo.trim()

  return (
    <Sheet open={open} onClose={onClose} title={titulo}>
      {modo !== 'busca' && (
        <button type="button" onClick={() => { setModo('busca'); setEscolhido(null); setEscolhidoTaco(null) }}
          className="press -mt-1 mb-3 inline-flex items-center gap-1.5 h-11 text-sm font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Voltar para a busca
        </button>
      )}

      {modo === 'busca' && (
        <>
          {buscaAtiva && (
            <div className="grid grid-cols-2 gap-1 p-1 mb-3 rounded-full bg-muted" role="tablist" aria-label="Base de alimentos">
              {([['taco', 'Tabela brasileira'], ['fatsecret', 'FatSecret']] as const).map(([f, rotulo]) => (
                <button key={f} type="button" role="tab" aria-selected={fonte === f} onClick={() => trocarFonte(f)}
                  className={cn('h-10 rounded-full text-sm font-medium transition-colors',
                    fonte === f ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
                  {rotulo}
                </button>
              ))}
            </div>
          )}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-[18px] w-[18px] text-muted-foreground" strokeWidth={1.75} />
            <input className="input-base pl-10" type="search" autoFocus value={termo} enterKeyHint="search"
              onChange={e => setTermo(e.target.value)}
              placeholder={fonte === 'fatsecret' && baseEmIngles ? 'Busque em inglês (ex.: rice, eggs)' : 'Busque um alimento (ex.: arroz, feijão, ovo)'}
              aria-label="Buscar alimento" />
            {(buscando || (fonte === 'taco' && !taco && !erroBusca)) && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />}
          </div>
          {fonte === 'fatsecret' && baseEmIngles && (
            <p className="text-[13px] text-muted-foreground mt-2">A FatSecret está em inglês: use para marcas e itens que não estão na tabela brasileira.</p>
          )}
          {erroBusca && <p role="alert" className="form-error">{erroBusca}</p>}

          {q.length < 1 && recentes.length > 0 && (
            <>
              <h3 className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground mt-5 mb-1">
                <History className="h-4 w-4" strokeWidth={1.75} /> Recentes · toque para adicionar
              </h3>
              <ul>
                {recentes.map((r, i) => {
                  const chave = `rec-${i}`
                  return (
                    <li key={chave} className={cn(i > 0 && 'border-t border-border')}>
                      <button type="button" onClick={() => salvar(r, chave)} disabled={salvando !== null}
                        className="press w-full flex items-center gap-3 py-3 text-left disabled:opacity-60">
                        <span className="flex-1 min-w-0">
                          <span className="block text-foreground truncate">{r.nome}</span>
                          <span className="block text-[13px] text-muted-foreground truncate">
                            {r.porcao ? (r.quantidade === 1 ? r.porcao : `${fmtG(r.quantidade)} × ${r.porcao}`) : 'Porção'}
                          </span>
                        </span>
                        <span className="tabular-nums text-foreground">{fmtKcal(r.kcal)} kcal</span>
                        {salvando === chave ? <Loader2 className="h-5 w-5 animate-spin" /> : <Plus className="h-5 w-5" style={{ color: CORES.dieta }} />}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </>
          )}

          {/* Tabela brasileira (TACO) */}
          {fonte === 'taco' && resultadosTaco.length > 0 && (
            <ul className="mt-3">
              {resultadosTaco.map((a, i) => (
                <li key={a.id} className={cn(i > 0 && 'border-t border-border')}>
                  <button type="button" onClick={() => { setEscolhidoTaco(a); setModo('detalheTaco') }}
                    className="press w-full flex items-center gap-3 py-3 text-left">
                    <span className="flex-1 min-w-0">
                      <span className="block text-foreground">{a.nome}</span>
                      <span className="block text-[13px] text-muted-foreground truncate tabular-nums">
                        Por 100 g · P {fmtG(a.proteina)} · C {fmtG(a.carbo)} · G {fmtG(a.gordura)}
                      </span>
                    </span>
                    <span className="tabular-nums text-foreground whitespace-nowrap">{fmtKcal(a.kcal)} kcal</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {fonte === 'taco' && taco && q.length >= 2 && resultadosTaco.length === 0 && (
            <div className="mt-4">
              <p className="text-muted-foreground">Nada na tabela brasileira para “{q}”.</p>
              {buscaAtiva && (
                <button type="button" onClick={() => trocarFonte('fatsecret')} className="link-rose min-h-[44px] text-sm font-medium">
                  Procurar na FatSecret
                </button>
              )}
            </div>
          )}

          {/* FatSecret */}
          {fonte === 'fatsecret' && resultados.length > 0 && (
            <ul className="mt-3">
              {resultados.map((a, i) => (
                <li key={a.id} className={cn(i > 0 && 'border-t border-border')}>
                  <button type="button" onClick={() => { setEscolhido(a); setModo('detalhe') }}
                    className="press w-full flex items-center gap-3 py-3 text-left">
                    <span className="flex-1 min-w-0">
                      <span className="block text-foreground truncate">{a.nome}{a.marca ? <span className="text-muted-foreground"> · {a.marca}</span> : null}</span>
                      {a.resumo && (
                        <span className="block text-[13px] text-muted-foreground truncate tabular-nums">
                          {a.resumo.base} · P {fmtG(a.resumo.proteina)} · C {fmtG(a.resumo.carbo)} · G {fmtG(a.resumo.gordura)}
                        </span>
                      )}
                    </span>
                    {a.resumo && <span className="tabular-nums text-foreground whitespace-nowrap">{fmtKcal(a.resumo.kcal)} kcal</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {fonte === 'fatsecret' && q.length >= 2 && !buscando && !erroBusca && resultados.length === 0 && (
            <p className="text-muted-foreground mt-4">Nada encontrado para “{q}”.</p>
          )}

          <button type="button" onClick={() => setModo('manual')}
            className="press mt-5 w-full flex items-center gap-3 rounded-xl border border-border p-3 text-left hover:bg-muted">
            <PencilLine className="h-5 w-5 text-muted-foreground" strokeWidth={1.75} />
            <span>
              <span className="block text-sm font-medium text-foreground">Não achou? Adicionar manualmente</span>
              <span className="block text-[13px] text-muted-foreground">Digite o nome, a porção e as calorias</span>
            </span>
          </button>
          <p className="text-xs text-muted-foreground text-center mt-4">
            {fonte === 'taco' ? `Fonte: ${FONTE_TACO}` : 'Powered by fatsecret'}
          </p>
        </>
      )}

      {modo === 'detalheTaco' && escolhidoTaco && (
        <DetalheTaco alimento={escolhidoTaco} salvando={salvando === 'taco'} onSalvar={n => salvar(n, 'taco')} />
      )}

      {modo === 'detalhe' && escolhido && (
        <Detalhe alimento={escolhido} salvando={salvando === 'detalhe'} onSalvar={n => salvar(n, 'detalhe')} />
      )}

      {modo === 'manual' && (
        <Manual salvando={salvando === 'manual'} onSalvar={n => salvar(n, 'manual')} />
      )}

      {erro && <p role="alert" className="form-error">{erro}</p>}
    </Sheet>
  )
}

/** Alimento da TACO: valores por 100 g, a pessoa digita quantos gramas comeu */
function DetalheTaco({ alimento, salvando, onSalvar }: { alimento: AlimentoTaco; salvando: boolean; onSalvar: (n: NovoRegistro) => void }) {
  const [gramas, setGramas] = useState('100')
  const g = lerNumero(gramas)
  const valido = Number.isFinite(g) && g > 0 && g <= 5000
  const f = valido ? g / 100 : 0
  const calc = { kcal: alimento.kcal * f, proteina: alimento.proteina * f, carbo: alimento.carbo * f, gordura: alimento.gordura * f }

  return (
    <>
      <p className="text-muted-foreground -mt-1 mb-3">{alimento.categoria} · {fmtKcal(alimento.kcal)} kcal em 100 g</p>
      <Field label="Quantidade (g)">
        <input className="input-base" inputMode="decimal" autoFocus value={gramas}
          onChange={e => setGramas(e.target.value.replace(/[^0-9.,]/g, ''))} />
      </Field>
      <div className="flex flex-wrap gap-2 mt-2">
        {['30', '50', '100', '150', '200', '250'].map(v => <Chip key={v} on={gramas === v} onClick={() => setGramas(v)}>{v} g</Chip>)}
      </div>
      {gramas && !valido && <p className="form-error">Use um valor entre 1 e 5.000 g.</p>}

      {valido && (
        <div className="mt-5 rounded-2xl bg-muted/60 p-4">
          <p className="text-[28px] leading-none tracking-[-0.03em] tabular-nums text-foreground">{fmtKcal(calc.kcal)} <span className="text-base text-muted-foreground tracking-normal">kcal</span></p>
          <p className="text-sm text-muted-foreground mt-2 tabular-nums">
            Proteína {fmtG(calc.proteina)} g · Carboidrato {fmtG(calc.carbo)} g · Gordura {fmtG(calc.gordura)} g
          </p>
        </div>
      )}

      <button type="button" disabled={!valido || salvando} className="btn-primary w-full h-12 mt-5"
        onClick={() => onSalvar({
          nome: alimento.nome, marca: null, porcao: `${fmtG(g)} g`, quantidade: 1, ...calc,
          origem: 'taco', fatsecret_food_id: null, fatsecret_serving_id: null, taco_id: alimento.id,
        })}>
        {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
        {valido ? `Adicionar · ${fmtKcal(calc.kcal)} kcal` : 'Adicionar'}
      </button>
      <p className="text-xs text-muted-foreground text-center mt-4">Fonte: {FONTE_TACO}</p>
    </>
  )
}

/** Escolha da porção e da quantidade de um alimento da FatSecret */
function Detalhe({ alimento, salvando, onSalvar }: { alimento: AlimentoBusca; salvando: boolean; onSalvar: (n: NovoRegistro) => void }) {
  const [det, setDet] = useState<AlimentoDetalhe | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [porcaoId, setPorcaoId] = useState<string>('')
  const [qtd, setQtd] = useState('1')

  useEffect(() => {
    let vivo = true
    setDet(null); setErro(null)
    fetch(`/api/alimentos/${alimento.id}`).then(async res => {
      const json = await res.json()
      if (!vivo) return
      if (!res.ok) { setErro(json.erro ?? 'Não foi possível carregar o alimento.'); return }
      const d = json as AlimentoDetalhe
      setDet(d)
      setPorcaoId(d.porcoes[0]?.id ?? '')
    }).catch(() => vivo && setErro('Sem conexão. Tente de novo.'))
    return () => { vivo = false }
  }, [alimento.id])

  // Porção-base em gramas/ml, para permitir digitar o peso direto (ex.: 250 g de arroz)
  const baseMetrica = det?.porcoes.find(p => p.metricaQtd && p.metricaQtd > 0 && /^(g|ml)$/i.test(p.metricaUnidade ?? ''))
  const emMetrica = porcaoId === 'metrica' && !!baseMetrica
  const unidade = baseMetrica?.metricaUnidade?.toLowerCase() ?? 'g'
  const porcao: Porcao | undefined = emMetrica ? baseMetrica : det?.porcoes.find(p => p.id === porcaoId)
  const n = lerNumero(qtd)
  const valido = !!porcao && Number.isFinite(n) && n > 0 && (emMetrica ? n <= 5000 : n <= 100)
  const fator = !porcao || !valido ? 0 : emMetrica ? n / (baseMetrica!.metricaQtd as number) : n
  const calc = porcao ? { kcal: porcao.kcal * fator, proteina: porcao.proteina * fator, carbo: porcao.carbo * fator, gordura: porcao.gordura * fator } : null

  function escolherPorcao(id: string) {
    setPorcaoId(id)
    setQtd(id === 'metrica' ? String(baseMetrica?.metricaQtd ? Math.round(baseMetrica.metricaQtd) : 100) : '1')
  }

  if (erro) return <p role="alert" className="form-error">{erro}</p>
  if (!det) return <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
  if (!det.porcoes.length) return <p className="text-muted-foreground">Esse alimento não tem porções cadastradas. Adicione manualmente.</p>

  return (
    <>
      {det.marca && <p className="text-muted-foreground -mt-1 mb-3">{det.marca}</p>}
      <div role="group" aria-labelledby="rotulo-porcao">
        <span id="rotulo-porcao" className="block mb-1.5 text-sm font-medium text-foreground">Porção</span>
        <div className="flex flex-wrap gap-2">
          {baseMetrica && (
            <Chip on={emMetrica} onClick={() => escolherPorcao('metrica')}>Em {unidade === 'ml' ? 'mililitros' : 'gramas'}</Chip>
          )}
          {det.porcoes.map(p => (
            <Chip key={p.id} on={porcaoId === p.id} onClick={() => escolherPorcao(p.id)}>{p.descricao}</Chip>
          ))}
        </div>
      </div>
      <Field label={emMetrica ? `Quantidade (${unidade})` : 'Quantidade de porções'} className="mt-4">
        <input className="input-base" inputMode="decimal" value={qtd}
          onChange={e => setQtd(e.target.value.replace(/[^0-9.,]/g, ''))} />
      </Field>
      {!emMetrica && (
        <div className="flex flex-wrap gap-2 mt-2">
          {['0,5', '1', '1,5', '2', '3'].map(v => <Chip key={v} on={qtd === v} onClick={() => setQtd(v)}>{v}</Chip>)}
        </div>
      )}
      {qtd && !valido && <p className="form-error">Confira a quantidade.</p>}

      {calc && valido && (
        <div className="mt-5 rounded-2xl bg-muted/60 p-4">
          <p className="text-[28px] leading-none tracking-[-0.03em] tabular-nums text-foreground">{fmtKcal(calc.kcal)} <span className="text-base text-muted-foreground tracking-normal">kcal</span></p>
          <p className="text-sm text-muted-foreground mt-2 tabular-nums">
            Proteína {fmtG(calc.proteina)} g · Carboidrato {fmtG(calc.carbo)} g · Gordura {fmtG(calc.gordura)} g
          </p>
        </div>
      )}

      <button type="button" disabled={!valido || salvando} className="btn-primary w-full h-12 mt-5"
        onClick={() => porcao && calc && onSalvar({
          nome: det.nome, marca: det.marca,
          porcao: emMetrica ? `${fmtG(n)} ${unidade}` : porcao.descricao,
          quantidade: emMetrica ? 1 : n,
          ...calc,
          origem: 'fatsecret', fatsecret_food_id: det.id, fatsecret_serving_id: porcao.id, taco_id: null,
        })}>
        {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
        {calc && valido ? `Adicionar · ${fmtKcal(calc.kcal)} kcal` : 'Adicionar'}
      </button>
    </>
  )
}

/** Alimento digitado pelo aluno (comida caseira, sem cadastro na base) */
function Manual({ salvando, onSalvar }: { salvando: boolean; onSalvar: (n: NovoRegistro) => void }) {
  const [f, setF] = useState({ nome: '', porcao: '', kcal: '', proteina: '', carbo: '', gordura: '' })
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF(v => ({ ...v, [k]: k === 'nome' || k === 'porcao' ? e.target.value : e.target.value.replace(/[^0-9.,]/g, '') }))
  const num = (s: string) => (s ? lerNumero(s) : 0)
  const kcal = num(f.kcal)
  const macrosOk = [f.proteina, f.carbo, f.gordura].every(s => !s || (Number.isFinite(num(s)) && num(s) <= 1000))
  const valido = f.nome.trim().length > 0 && Number.isFinite(kcal) && kcal > 0 && kcal <= 20000 && macrosOk

  return (
    <>
      <Field label="Alimento">
        <input className="input-base" autoFocus value={f.nome} onChange={set('nome')} maxLength={200} placeholder="Ex: Feijão caseiro" />
      </Field>
      <Field label="Porção (opcional)" className="mt-4">
        <input className="input-base" value={f.porcao} onChange={set('porcao')} maxLength={80} placeholder="Ex: 1 concha (100 g)" />
      </Field>
      <Field label="Calorias (kcal)" className="mt-4">
        <input className="input-base" inputMode="decimal" value={f.kcal} onChange={set('kcal')} placeholder="Ex: 140" />
      </Field>
      <div className="grid grid-cols-3 gap-3 mt-4">
        <Field label="Proteína (g)"><input className="input-base" inputMode="decimal" value={f.proteina} onChange={set('proteina')} placeholder="0" /></Field>
        <Field label="Carbo (g)"><input className="input-base" inputMode="decimal" value={f.carbo} onChange={set('carbo')} placeholder="0" /></Field>
        <Field label="Gordura (g)"><input className="input-base" inputMode="decimal" value={f.gordura} onChange={set('gordura')} placeholder="0" /></Field>
      </div>
      <button type="button" disabled={!valido || salvando} className="btn-primary w-full h-12 mt-5"
        onClick={() => onSalvar({
          nome: f.nome.trim(), marca: null, porcao: f.porcao.trim() || null, quantidade: 1,
          kcal, proteina: num(f.proteina), carbo: num(f.carbo), gordura: num(f.gordura),
          origem: 'manual', fatsecret_food_id: null, fatsecret_serving_id: null, taco_id: null,
        })}>
        {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
        {valido ? `Adicionar · ${fmtKcal(kcal)} kcal` : 'Adicionar'}
      </button>
    </>
  )
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on}
      className={cn('press min-h-[44px] px-4 rounded-full border text-sm font-medium text-left',
        on ? 'bg-foreground text-background border-foreground' : 'border-border text-foreground hover:bg-muted')}>
      {children}
    </button>
  )
}
