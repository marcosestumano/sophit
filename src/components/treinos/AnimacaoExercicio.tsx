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

function Player({ anim, className, onOcultar }: { anim: AnimacaoInfo; className?: string; onOcultar: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const faseRefs = useRef<(HTMLDivElement | null)[]>([])
  const barraRefs = useRef<(HTMLSpanElement | null)[]>([])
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
    const inicioTocando = !reduzMovimento()
    setTocando(inicioTocando)
    import('@/lib/animacoes/motor')
      .then(m => {
        if (!vivo || !canvasRef.current) return
        const p = m.criarPlayer(canvasRef.current, anim.id, {
          tocando: inicioTocando,
          // Atualiza as fases direto no DOM (sem re-render a cada quadro)
          aoQuadro: (rep: { fase: number; prog: number }) => {
            if (anim.estatico) return
            if (rep.fase === -1) return
            faseRefs.current.forEach((el, j) => { if (el) el.dataset.ativa = String(rep.fase === j) })
            barraRefs.current.forEach((el, j) => { if (el) el.style.width = `${rep.fase === j ? rep.prog * 100 : 0}%` })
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

  const botao = 'press h-10 px-3 rounded-full border border-border text-xs font-medium flex items-center gap-1.5 transition-colors'
  const ativo = 'bg-foreground text-background border-foreground'

  return (
    <div className={cn('space-y-2', className)}>
      <div className="relative h-56 rounded-xl overflow-hidden bg-[#f5f0f1]">
        <canvas ref={canvasRef} className="block h-full w-full" role="img"
          aria-label={`Animação da execução: ${anim.nome}`} />
        {(carregando || erro) && (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-[#7a6d71]">
            {erro
              ? <p className="px-6 text-center">Não foi possível carregar a animação neste aparelho.</p>
              : <Loader2 className="h-5 w-5 animate-spin" aria-label="Carregando animação" />}
          </div>
        )}
        <p className="absolute left-3 top-2.5 text-[11px] font-medium text-[#7a6d71]">{anim.nome} · {anim.grupo}</p>
      </div>

      {!erro && (
        <>
          <div className="flex gap-1.5">
            {fases.map((f, j) => (
              <div key={f + j} ref={el => { faseRefs.current[j] = el }} data-ativa={anim.estatico ? 'true' : 'false'}
                className="relative flex-1 overflow-hidden rounded-lg bg-muted/60 px-3 py-1.5 text-xs text-muted-foreground transition-colors data-[ativa=true]:bg-[rgba(232,121,159,0.15)] data-[ativa=true]:text-[color:var(--rose-text)]">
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
