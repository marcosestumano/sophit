-- ============================================================
-- 011 — Ingestão hídrica
-- agua_registros: cada copo/garrafa que o aluno registra no dia.
-- agua_config:    meta própria do aluno (usada só quando o
--                 profissional não definiu água no plano de dieta).
-- Rode no SQL Editor do Supabase (pode repetir).
-- ============================================================

CREATE TABLE IF NOT EXISTS public.agua_registros (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id      UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  data         DATE NOT NULL,                       -- dia local do aluno
  ml           INTEGER NOT NULL CHECK (ml > 0 AND ml <= 5000),
  recipiente   TEXT,                                -- 'Copo', 'Garrafa', 'Personalizado'...
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agua_registros_user_data ON public.agua_registros(user_id, data);

CREATE TABLE IF NOT EXISTS public.agua_config (
  user_id     UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  meta_ml     INTEGER CHECK (meta_ml IS NULL OR (meta_ml >= 500 AND meta_ml <= 10000)),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.agua_registros ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agua_config    ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "agua_registros_own" ON public.agua_registros;
CREATE POLICY "agua_registros_own" ON public.agua_registros FOR ALL
  USING (auth.uid() = user_id OR public.get_user_role() = 'admin')
  WITH CHECK (auth.uid() = user_id OR public.get_user_role() = 'admin');

DROP POLICY IF EXISTS "agua_config_own" ON public.agua_config;
CREATE POLICY "agua_config_own" ON public.agua_config FOR ALL
  USING (auth.uid() = user_id OR public.get_user_role() = 'admin')
  WITH CHECK (auth.uid() = user_id OR public.get_user_role() = 'admin');
