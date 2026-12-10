import { NextResponse } from 'next/server'
import { getAuthUser } from '@/lib/supabase/auth'
import { obterAlimento, fatsecretConfigurado, FatSecretErro } from '@/lib/fatsecret'

export const dynamic = 'force-dynamic'

/** GET /api/alimentos/:id — porções e valores nutricionais de um alimento da FatSecret */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const user = await getAuthUser()
  if (!user) return NextResponse.json({ erro: 'Faça login novamente.' }, { status: 401 })
  if (!fatsecretConfigurado()) return NextResponse.json({ erro: 'A busca de alimentos ainda não foi configurada.' }, { status: 503 })
  if (!/^\d{1,15}$/.test(params.id)) return NextResponse.json({ erro: 'Alimento inválido.' }, { status: 400 })

  try {
    return NextResponse.json(await obterAlimento(params.id))
  } catch (e) {
    const err = e instanceof FatSecretErro ? e : new FatSecretErro('Não foi possível carregar o alimento.')
    if (!(e instanceof FatSecretErro)) console.error('[api/alimentos/id]', e)
    return NextResponse.json({ erro: err.message }, { status: err.status })
  }
}
