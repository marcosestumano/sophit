'use client'

import { useEffect, useRef, useState } from 'react'
import { Eye, EyeOff, Gauge, Loader2, Pause, Play, Rotate3d } from 'lucide-react'
import { animacaoDoExercicio, ritmoDe, type AnimacaoInfo } from '@/lib/animacoes/catalogo'
import { gravarLocal, lerLocal } from '@/lib/alerta'
import { cn } from '@/lib/utils'

/*
 * Animação 3D da execução do exercício.
 * - O motor (three.js) só é baixado quando este componente aparece (import dinâmico).
 * - Pausa sozinho fora da tela; libera a GPU ao fechar o exercício.
 * - A aluna pode ocultar as animações (preferência salva no aparelho).
 */

const CHAVE_OCULTA = 'sophit:animacao-oculta'
const segundos = (s: number) => `${String(s).replace('.', ',')} s`
const reduzMovimento = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

interface Props {
  nome: string
  /** Escolha do profissional ('' = automático, 'nenhuma' = sem animação, ou id do catálogo) */
  animacao?: string | null
  className?: string
}

export function AnimacaoExercicio({ nome, animacao, className }: Props) {
  const anim = animacaoDoExercicio({ nome, animacao })
  const [oculta, setOculta] = useState(false)
  useEffect(() => { setOculta(!!lerLocal<boolean>(CHAVE_OCULTA)) }, [])

  if (!anim) return null
  if (oculta) {
    return (
      <button type="button" onClick={() => { setOculta(false); gravarLocal(CHAVE_OCULTA, null) }}
        className={cn('press w-full h-11 rounded-xl border border-dashed border-border text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted/40 flex items-center justify-center gap-2', className)}>
        <Eye className="h-4 w-4" strokeWidth={1.75} /> Ver execução animada
      </button>
    )
  }
  return <Player key={anim.id} anim={anim} className={className}
    onOcultar={() => { setOculta(true); gravarLocal(CHAVE_OCULTA, true) }} />
}

interface PlayerApi { tocar(v: boolean): void; velocidade(v: number): void; girar(v: boolean): void; destruir(): void }
interface Quadro { fase: number; prog: number; esforco: number; respira: 'expire' | 'inspire' | null; contagem: number }

const POP: Keyframe[] = [{ transform: 'scale(0.6)' }, { transform: 'scale(1)' }]

function Player({ anim, className, onOcultar }: { anim: AnimacaoInfo; className?: string; onOcultar: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const faseRefs = useRef<(HTMLDivElement | null)[]>([])
  const barraRefs = useRef<(HTMLSpanElement | null)[]>([])
  const contRef = useRef<HTMLElement>(null)
  const respRef = useRef<HTMLSpanElement>(null)
  const pontoRef = useRef<HTMLElement>(null)
  const player = useRef<PlayerApi | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(false)
  const [tocando, setTocando] = useState(true)
  const [lento, setLento] = useState(false)
  const [girado, setGirado] = useState(false)
  const R = ritmoDe(anim)
  const fases = anim.estatico ? [anim.fases[0]] : anim.fases

  useEffect(() => {
    let vivo = true
    const reduz = reduzMovimento()
    setTocando(!reduz)
    let ultimaContagem = -1
    let ultimaResp: string | null = null
    import('@/lib/animacoes/motor')
      .then(m => {
        if (!vivo || !canvasRef.current) return
        const p = m.criarPlayer(canvasRef.current, anim.id, {
          tocando: !reduz,
          cameraViva: !reduz,
          // Tudo direto no DOM (sem re-render a cada quadro)
          aoQuadro: (q: Quadro) => {
            if (!anim.estatico && q.fase !== -1) {
              faseRefs.current.forEach((el, j) => { if (el) el.dataset.ativa = String(q.fase === j) })
              barraRefs.current.forEach((el, j) => { if (el) el.style.width = `${q.fase === j ? q.prog * 100 : 0}%` })
            }
            // Contador: cada repetição completa soma com um "pop"
            if (q.contagem !== ultimaContagem && contRef.current) {
              const primeira = ultimaContagem === -1
              ultimaContagem = q.contagem
              contRef.current.textContent = anim.estatico ? `${q.contagem} s` : String(q.contagem + 1)
              if (!primeira && !anim.estatico && !reduz) contRef.current.animate(POP, { duration: 420, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' })
            }
            // Dica de fôlego (mantém a última nas pausas)
            const resp = anim.estatico ? 'Respire normalmente' : q.respira === 'expire' ? 'Expire' : q.respira === 'inspire' ? 'Inspire' : ultimaResp
            if (resp && resp !== ultimaResp && respRef.current) { respRef.current.textContent = resp; respRef.current.style.opacity = '1' }
            ultimaResp = resp
            // Ponto da etiqueta do músculo pulsa junto com o brilho
            if (pontoRef.current) {
              const k = anim.estatico ? 0.6 : q.esforco
              pontoRef.current.style.boxShadow = `0 0 0 ${(k * 6).toFixed(1)}px rgba(232,121,159,${(0.35 * k).toFixed(2)})`
              pontoRef.current.style.transform = `scale(${(1 + 0.25 * k).toFixed(3)})`
            }
          },
        })
        if (!p) { setErro(true); return }
        player.current = p
        setCarregando(false)
      })
      .catch(e => { console.error('animação:', e); if (vivo) setErro(true) })
    return () => { vivo = false; player.current?.destruir(); player.current = null }
  }, [anim.id, anim.estatico])

  function alternarTocar() { const v = !tocando; setTocando(v); player.current?.tocar(v) }
  function alternarLento() { const v = !lento; setLento(v); player.current?.velocidade(v ? 0.5 : 1) }
  function alternarAngulo() { const v = !girado; setGirado(v); player.current?.girar(v) }

  const botao = 'h-10 px-3 rounded-full border border-border text-xs font-medium flex items-center gap-1.5 transition-[transform,background-color,color] duration-150 ease-out active:scale-[0.96]'
  const ativo = 'bg-foreground text-background border-foreground'
  const pilula = 'absolute h-7 rounded-full bg-white/95 px-3 text-xs font-medium text-[#2c2325] shadow-[0_2px_10px_rgba(44,35,37,0.08)] flex items-center gap-1.5'

  return (
    <div className={cn('space-y-2 animate-fade-in', className)}>
      <div className="relative h-56 rounded-xl overflow-hidden bg-[#f5f0f1]">
        <canvas ref={canvasRef} className="block h-full w-full" role="img"
          aria-label={`Animação da execução: ${anim.nome}. Trabalha: ${anim.grupo}`} />
        {(carregando || erro) && (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-[#7a6d71]">
            {erro
              ? <p className="px-6 text-center">Não foi possível carregar a animação neste aparelho.</p>
              : <Loader2 className="h-5 w-5 animate-spin" aria-label="Carregando animação" />}
          </div>
        )}
        {!carregando && !erro && (
          <>
            <p className="absolute left-3 top-2.5 text-[11px] font-medium text-[#7a6d71]">{anim.nome}</p>
            <span className={cn(pilula, 'right-2.5 top-2')}>
              {anim.estatico ? 'Tempo' : 'Repetição'}
              <b ref={contRef} className="inline-block font-semibold tabular-nums text-[#a8456a]">{anim.estatico ? '0 s' : '1'}</b>
            </span>
            {/* Região trabalhada: acende no corpo e aqui, juntos */}
            <span className={cn(pilula, 'left-2.5 bottom-2.5 pl-2.5')}>
              <i ref={pontoRef} aria-hidden className="h-2.5 w-2.5 rounded-full bg-[#e8799f]" />
              {anim.grupo}
            </span>
            <span ref={respRef} aria-hidden style={{ opacity: 0 }}
              className="absolute right-2.5 bottom-2.5 h-7 rounded-full bg-[#2c2325]/80 px-3 text-xs font-medium text-white flex items-center transition-opacity duration-200" />
          </>
        )}
      </div>

      {!erro && (
        <>
          <div className="flex gap-1.5">
            {fases.map((f, j) => (
              <div key={f + j} ref={el => { faseRefs.current[j] = el }} data-ativa={anim.estatico ? 'true' : 'false'}
                className="relative flex-1 overflow-hidden rounded-lg bg-muted/60 px-3 py-1.5 text-xs text-muted-foreground transition-colors duration-200 data-[ativa=true]:bg-[rgba(232,121,159,0.15)] data-[ativa=true]:text-[color:var(--rose-text)]">
                <span className="block text-sm font-medium text-foreground">{f}</span>
                {anim.estatico ? 'mantenha o corpo alinhado' : segundos(j === 0 ? R.ida : R.volta)}
                <span ref={el => { barraRefs.current[j] = el }} aria-hidden
                  className="absolute bottom-0 left-0 h-[3px] bg-[#e8799f]" style={{ width: anim.estatico ? '100%' : '0%' }} />
              </div>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={alternarTocar} disabled={carregando} className={cn(botao, !tocando && ativo)} aria-pressed={!tocando}>
              {tocando ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />} {tocando ? 'Pausar' : 'Continuar'}
            </button>
            <button type="button" onClick={alternarLento} disabled={carregando} className={cn(botao, lento && ativo)} aria-pressed={lento}>
              <Gauge className="h-3.5 w-3.5" /> Lento
            </button>
            <button type="button" onClick={alternarAngulo} disabled={carregando} className={cn(botao, girado && ativo)} aria-pressed={girado}>
              <Rotate3d className="h-3.5 w-3.5" /> Ângulo
            </button>
            <button type="button" onClick={onOcultar} className="press ml-auto h-10 w-10 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted"
              aria-label="Ocultar animações" title="Ocultar animações">
              <EyeOff className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        </>
      )}
    </div>
  )
}
