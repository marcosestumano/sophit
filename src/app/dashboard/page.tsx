import { createClient } from '@/lib/supabase/server'
import { getAuthUser } from '@/lib/supabase/auth'
import { redirect } from 'next/navigation'
import { subDays, format } from 'date-fns'
import { HomeView } from '@/components/home/HomeView'
import { sortTreinos } from '@/lib/utils'
import { juntarAtividade } from '@/lib/secoes'
import { planoDoAluno } from '@/lib/periodizacao'

export default async function DashboardPage() {
  const supabase = createClient()
  const user = await getAuthUser()
  if (!user) redirect('/login')

  // Janela de histórico para sequências e calendário (folga para fuso horário)
  const desde = format(subDays(new Date(), 120), 'yyyy-MM-dd')

  const [profileRes, treinosRes, progRes, planoRes, cardioPRes, cardioRRes, avalRes] = await Promise.all([
    supabase.from('profiles').select('full_name, email').eq('id', user.id).single(),
    supabase.from('treinos').select('*').eq('user_id', user.id).eq('ativo', true),
    supabase.from('progressao_exercicios').select('treino_id, data_registro').eq('user_id', user.id).gte('data_registro', desde),
    supabase.from('dieta_planos').select('*').eq('user_id', user.id).eq('ativo', true).order('created_at', { ascending: false }).limit(1),
    supabase.from('cardio_prescricoes').select('*').eq('user_id', user.id).eq('ativo', true),
    supabase.from('cardio_registros').select('id, data, tipo, duracao_min').eq('user_id', user.id).gte('data', desde),
    supabase.from('avaliacoes_fisicas').select('peso, percentual_gordura, created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(2),
  ])
  // Mobilidade/ativação marcadas também contam como dia de treino (tabela opcional: sem ela, ignora)
  const checksRes = await supabase.from('treino_checks').select('treino_id, data').eq('user_id', user.id).gte('data', desde)
  const progressoes = juntarAtividade(progRes.data ?? [], checksRes.data ?? [])
  // Dias de descanso (tabela da migration 010; sem ela, ignora)
  const descansoRes = await supabase.from('dias_descanso').select('data').eq('user_id', user.id).gte('data', desde)
  if (descansoRes.error) console.error('[home] dias_descanso:', descansoRes.error.message)
  // Água de hoje e meta própria (tabelas da migration 011; sem elas, o card só mostra a meta)
  const [aguaRes, aguaCfgRes] = await Promise.all([
    supabase.from('agua_registros').select('ml, data').eq('user_id', user.id).gte('data', format(subDays(new Date(), 1), 'yyyy-MM-dd')),
    supabase.from('agua_config').select('meta_ml').eq('user_id', user.id).maybeSingle(),
  ])

  // Alimentação de hoje e meta própria (tabelas da migration 012; sem elas, o card some)
  const [alimRes, alimCfgRes] = await Promise.all([
    supabase.from('alimentacao_registros').select('kcal, data').eq('user_id', user.id).gte('data', format(subDays(new Date(), 1), 'yyyy-MM-dd')),
    supabase.from('alimentacao_config').select('meta_kcal').eq('user_id', user.id).maybeSingle(),
  ])

  const plano = planoRes.data?.[0] ?? null
  let refeicoes: any[] = []
  let checks: any[] = []
  let dietaErro = !!planoRes.error
  if (plano) {
    const [r, c] = await Promise.all([
      supabase.from('dieta_refeicoes').select('*').eq('plano_id', plano.id),
      supabase.from('dieta_checks').select('refeicao_id, data').eq('user_id', user.id).gte('data', desde),
    ])
    refeicoes = r.data ?? []
    checks = c.data ?? []
    dietaErro = dietaErro || !!r.error || !!c.error
  }

  // Áreas que não carregaram: a Home mostra erro em vez de "vazio"
  const falhas = [
    (treinosRes.error || progRes.error) && 'treino',
    dietaErro && 'dieta',
    (cardioPRes.error || cardioRRes.error) && 'cardio',
    avalRes.error && 'progresso',
  ].filter(Boolean) as ('treino' | 'dieta' | 'cardio' | 'progresso')[]
  for (const [nome, r] of Object.entries({ treinosRes, progRes, planoRes, cardioPRes, cardioRRes, avalRes })) {
    if (r.error) console.error(`[home] ${nome}:`, r.error.message)
  }

  const nome = (profileRes.data?.full_name ?? profileRes.data?.email ?? 'Aluno').split(' ')[0]

  return (
    <HomeView
      userId={user.id}
      nome={nome}
      descansos={(descansoRes.data ?? []).map(d => String(d.data).slice(0, 10))}
      agua={aguaRes.error ? null : {
        registros: (aguaRes.data ?? []).map(r => ({ ml: Number(r.ml), data: String(r.data).slice(0, 10) })),
        metaPropriaMl: aguaCfgRes.data?.meta_ml ?? null,
      }}
      alimentacao={alimRes.error ? null : {
        registros: (alimRes.data ?? []).map(r => ({ kcal: Number(r.kcal), data: String(r.data).slice(0, 10) })),
        metaPropriaKcal: alimCfgRes.data?.meta_kcal ?? null,
      }}
      treinos={sortTreinos(planoDoAluno((treinosRes.data ?? []) as any[]).atuais)}
      progressoes={progressoes}
      plano={plano}
      refeicoes={refeicoes}
      checks={checks}
      cardioPrescricoes={cardioPRes.data ?? []}
      cardioRegistros={cardioRRes.data ?? []}
      avaliacoes={avalRes.data ?? []}
      falhas={falhas}
    />
  )
}
