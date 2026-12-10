-- ============================================================
-- 012 — Registro de alimentação (diário do que o aluno comeu)
-- alimentacao_registros: cada alimento registrado numa refeição do dia.
--   Os valores (kcal e macros) já vêm multiplicados pela quantidade.
--   origem 'fatsecret' guarda food_id/serving_id para referência;
--   origem 'manual' é um alimento digitado pelo aluno.
-- alimentacao_config: meta de kcal própria do aluno (usada só quando
--   o profissional não definiu meta_kcal no plano de dieta).
-- Rode no SQL Editor do Supabase (pode repetir).
-- ============================================================

CREATE TABLE IF NOT EXISTS public.alimentacao_registros (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id               UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  data                  DATE NOT NULL,                     -- dia local do aluno
  refeicao              TEXT NOT NULL CHECK (refeicao IN ('cafe', 'almoco', 'jantar', 'lanches')),
  nome                  TEXT NOT NULL CHECK (char_length(nome) BETWEEN 1 AND 200),
  marca                 TEXT,
  porcao                TEXT,                              -- '250 g', '1 colher de sopa (35 g)'
  quantidade            NUMERIC(8,2) NOT NULL DEFAULT 1 CHECK (quantidade > 0 AND quantidade <= 5000),
  kcal                  NUMERIC(8,1) NOT NULL DEFAULT 0 CHECK (kcal >= 0 AND kcal <= 20000),
  proteina              NUMERIC(7,1) NOT NULL DEFAULT 0 CHECK (proteina >= 0),
  carbo                 NUMERIC(7,1) NOT NULL DEFAULT 0 CHECK (carbo >= 0),
  gordura               NUMERIC(7,1) NOT NULL DEFAULT 0 CHECK (gordura >= 0),
  origem                TEXT NOT NULL DEFAULT 'manual' CHECK (origem IN ('fatsecret', 'manual')),
  fatsecret_food_id     TEXT,
  fatsecret_serving_id  TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_alimentacao_registros_user_data ON public.alimentacao_registros(user_id, data);

CREATE TABLE IF NOT EXISTS public.alimentacao_config (
  user_id     UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  meta_kcal   INTEGER CHECK (meta_kcal IS NULL OR (meta_kcal >= 800 AND meta_kcal <= 8000)),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.alimentacao_registros ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alimentacao_config    ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "alimentacao_registros_own" ON public.alimentacao_registros;
CREATE POLICY "alimentacao_registros_own" ON public.alimentacao_registros FOR ALL
  USING (auth.uid() = user_id OR public.get_user_role() = 'admin')
  WITH CHECK (auth.uid() = user_id OR public.get_user_role() = 'admin');

DROP POLICY IF EXISTS "alimentacao_config_own" ON public.alimentacao_config;
CREATE POLICY "alimentacao_config_own" ON public.alimentacao_config FOR ALL
  USING (auth.uid() = user_id OR public.get_user_role() = 'admin')
  WITH CHECK (auth.uid() = user_id OR public.get_user_role() = 'admin');
