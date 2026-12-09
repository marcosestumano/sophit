import { createClient } from '@/lib/supabase/server'
import { getAuthUser } from '@/lib/supabase/auth'
import { redirect } from 'next/navigation'
import { AguaView } from '@/components/agua/AguaView'

export default async function AguaPage() {
  const supabase = createClient()
  const user = await getAuthUser()
  if (!user) redirect('/login')

  // Meta do profissional (plano de dieta), meta própria do aluno e peso para sugerir uma meta
  const [planoRes, configRes, avalRes] = await Promise.all([
    supabase.from('dieta_planos').select('agua_litros').eq('user_id', user.id).eq('ativo', true)
      .order('created_at', { ascending: false }).limit(1),
    supabase.from('agua_config').select('meta_ml').eq('user_id', user.id).maybeSingle(),
    supabase.from('avaliacoes_fisicas').select('peso').eq('user_id', user.id)
      .order('created_at', { ascending: false }).limit(1),
  ])

  return (
    <AguaView
      userId={user.id}
      aguaLitrosPlano={planoRes.data?.[0]?.agua_litros ?? null}
      metaPropriaMl={configRes.data?.meta_ml ?? null}
      pesoKg={avalRes.data?.[0]?.peso ? Number(avalRes.data[0].peso) : null}
    />
  )
}
