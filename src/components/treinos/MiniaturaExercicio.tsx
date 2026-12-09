'use client'

import { useEffect, useRef, useState } from 'react'
import { animacaoDoExercicio } from '@/lib/animacoes/catalogo'
import { cn } from '@/lib/utils'

/*
 * Miniatura estática da animação (meio do movimento) para as listas de exercícios.
 * Gerada uma vez quando aparece na tela e guardada no aparelho; sem animação, mostra o número.
 */

// Suba a versão quando o visual de uma animação mudar (câmera, pose): as miniaturas são geradas de novo
const VERSAO = 'v3'
const memoria = new Map<string, string>()
const chave = (id: string) => `sophit:mini:${VERSAO}:${id}`

// Apaga miniaturas de versões anteriores (uma vez por carregamento)
let limpo = false
function limparAntigas() {
  if (limpo) return
  limpo = true
  try {
    const velhas: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k?.startsWith('sophit:mini:') && !k.startsWith(`sophit:mini:${VERSAO}:`)) velhas.push(k)
    }
    velhas.forEach(k => localStorage.removeItem(k))
  } catch { /* sem storage */ }
}

function lerCache(id: string) {
  limparAntigas()
  if (memoria.has(id)) return memoria.get(id)!
  try { const v = localStorage.getItem(chave(id)); if (v) memoria.set(id, v); return v } catch { return null }
}
function gravarCache(id: string, url: string) {
  memoria.set(id, url)
  try { localStorage.setItem(chave(id), url) } catch { /* sem espaço: fica só na memória */ }
}

// Gera uma de cada vez, nos momentos ociosos, para não travar a rolagem
let fila: Promise<unknown> = Promise.resolve()
function gerar(id: string): Promise<string | null> {
  const prox = fila.then(() => new Promise<string | null>(res => {
    const ocioso = (window as any).requestIdleCallback ?? ((f: () => void) => setTimeout(f, 60))
    ocioso(() => {
      const ja = lerCache(id); if (ja) return res(ja)
      import('@/lib/animacoes/motor')
        .then(m => { const url = m.miniatura(id, 112); if (url) gravarCache(id, url); res(url) })
        .catch(() => res(null))
    })
  }))
  fila = prox.catch(() => null)
  return prox
}

export function MiniaturaExercicio({ nome, animacao, numero, className }: {
  nome: string; animacao?: string | null; numero: number; className?: string
}) {
  const anim = animacaoDoExercicio({ nome, animacao })
  const [url, setUrl] = useState<string | null>(null)
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!anim) return
    const ja = lerCache(anim.id)
    if (ja) { setUrl(ja); return }
    let vivo = true
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      io.disconnect()
      gerar(anim.id).then(u => { if (vivo && u) setUrl(u) })
    }, { rootMargin: '200px' })
    if (ref.current) io.observe(ref.current)
    return () => { vivo = false; io.disconnect() }
  }, [anim?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!anim) {
    return (
      <span className={cn('h-7 w-7 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-medium', className)}
        style={{ background: 'rgba(232,121,159,0.15)', color: 'var(--rose-text)' }}>{numero}</span>
    )
  }
  return (
    <span ref={ref} className={cn('relative h-11 w-11 flex-shrink-0 rounded-lg bg-[#f5f0f1] overflow-hidden', className)}>
      {/* data URL gerada no aparelho: next/image não se aplica */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url && <img src={url} alt="" className="h-full w-full object-cover" />}
      <span className="absolute bottom-0 left-0 min-w-[18px] h-[18px] px-1 rounded-tr-md bg-card/90 text-[10px] font-semibold leading-[18px] text-center tabular-nums"
        style={{ color: 'var(--rose-text)' }}>{numero}</span>
    </span>
  )
}
