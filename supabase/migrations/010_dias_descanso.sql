-- ============================================================
-- 010 — Dias de descanso
-- O aluno marca um dia como descanso. A sequência de dias
-- seguidos fica pausada nesse dia (não soma, mas também não zera).
-- Rode no SQL Editor do Supabase (pode repetir).
-- ============================================================

CREATE TABLE IF NOT EXISTS public.dias_descanso (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  data        DATE NOT NULL,                 -- dia local do aluno
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, data)
);

CREATE INDEX IF NOT EXISTS idx_dias_descanso_user_data ON public.dias_descanso(user_id, data);

ALTER TABLE public.dias_descanso ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "dias_descanso_own" ON public.dias_descanso;
CREATE POLICY "dias_descanso_own" ON public.dias_descanso FOR ALL
  USING (auth.uid() = user_id OR public.get_user_role() = 'admin')
  WITH CHECK (auth.uid() = user_id OR public.get_user_role() = 'admin');
