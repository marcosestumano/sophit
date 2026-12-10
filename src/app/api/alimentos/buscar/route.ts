import { NextResponse } from 'next/server'
import { getAuthUser } from '@/lib/supabase/auth'
import { buscarAlimentos, fatsecretConfigurado, FatSecretErro } from '@/lib/fatsecret'

export const dynamic = 'force-dynamic'

/** GET /api/alimentos/buscar?q=arroz&pagina=0 — busca na FatSecret (só logado) */
export async function GET(req: Request) {
  const user = await getAuthUser()
  if (!user) return NextResponse.json({ erro: 'Faça login novamente.' }, { status: 401 })
  if (!fatsecretConfigurado()) return NextResponse.json({ erro: 'A busca de alimentos ainda não foi configurada. Adicione manualmente.' }, { status: 503 })

  const url = new URL(req.url)
  const q = (url.searchParams.get('q') ?? '').trim().slice(0, 80)
  const pagina = Math.max(0, Math.min(20, Number(url.searchParams.get('pagina')) || 0))
  if (q.length < 2) return NextResponse.json({ alimentos: [], total: 0, pagina: 0 })

  try {
    return NextResponse.json(await buscarAlimentos(q, pagina))
  } catch (e) {
    const err = e instanceof FatSecretErro ? e : new FatSecretErro('Não foi possível buscar agora.')
    if (!(e instanceof FatSecretErro)) console.error('[api/alimentos/buscar]', e)
    return NextResponse.json({ erro: err.message }, { status: err.status })
  }
}
