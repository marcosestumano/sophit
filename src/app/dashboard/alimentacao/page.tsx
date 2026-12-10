import { createClient } from '@/lib/supabase/server'
import { getAuthUser } from '@/lib/supabase/auth'
import { redirect } from 'next/navigation'
import { AlimentacaoView } from '@/components/alimentacao/AlimentacaoView'
import { fatsecretConfigurado, fatsecretBaseEmIngles } from '@/lib/fatsecret'

export default async function AlimentacaoPage() {
  const supabase = createClient()
  const user = await getAuthUser()
  if (!user) redirect('/login')

  // Metas do profissional (plano de dieta) e meta própria do aluno
  const [planoRes, configRes] = await Promise.all([
    supabase.from('dieta_planos').select('meta_kcal, meta_proteina, meta_carbo, meta_gordura').eq('user_id', user.id).eq('ativo', true)
      .order('created_at', { ascending: false }).limit(1),
    supabase.from('alimentacao_config').select('meta_kcal').eq('user_id', user.id).maybeSingle(),
  ])
  const p = planoRes.data?.[0]

  return (
    <AlimentacaoView
      userId={user.id}
      metasPlano={{
        kcal: p?.meta_kcal ?? null,
        proteina: p?.meta_proteina ?? null,
        carbo: p?.meta_carbo ?? null,
        gordura: p?.meta_gordura ?? null,
      }}
      metaPropriaKcal={configRes.data?.meta_kcal ?? null}
      buscaAtiva={fatsecretConfigurado()}
      baseEmIngles={fatsecretBaseEmIngles()}
    />
  )
}
