-- ============================================================
-- 009 — Sessões de treino (cronômetro)
-- Cada "Iniciar treino" cria uma linha com o horário de início.
-- "Finalizar" grava o fim. O profissional vê quanto tempo levou
-- cada treino na página do aluno.
-- Rode no SQL Editor do Supabase (pode repetir).
-- ============================================================

CREATE TABLE IF NOT EXISTS public.treino_sessoes (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id         UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  treino_id       UUID NOT NULL REFERENCES public.treinos(id) ON DELETE CASCADE,
  data            DATE NOT NULL DEFAULT CURRENT_DATE,   -- dia local do aluno
  iniciado_em     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finalizado_em   TIMESTAMPTZ,                           -- NULL = em andamento
  -- true quando o aluno esqueceu de finalizar e informou a duração depois
  duracao_ajustada BOOLEAN NOT NULL DEFAULT FALSE,
  duracao_segundos INTEGER GENERATED ALWAYS AS (
    CASE WHEN finalizado_em IS NULL THEN NULL
         ELSE GREATEST(0, EXTRACT(EPOCH FROM (finalizado_em - iniciado_em))::INTEGER)
    END
  ) STORED,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_treino_sessoes_user   ON public.treino_sessoes(user_id, iniciado_em DESC);
CREATE INDEX IF NOT EXISTS idx_treino_sessoes_treino ON public.treino_sessoes(treino_id, iniciado_em DESC);

-- No máximo uma sessão em andamento por aluno
CREATE UNIQUE INDEX IF NOT EXISTS uq_treino_sessoes_aberta
  ON public.treino_sessoes(user_id) WHERE finalizado_em IS NULL;

ALTER TABLE public.treino_sessoes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "treino_sessoes_own" ON public.treino_sessoes;
CREATE POLICY "treino_sessoes_own" ON public.treino_sessoes FOR ALL
  USING (auth.uid() = user_id OR public.get_user_role() = 'admin')
  WITH CHECK (auth.uid() = user_id OR public.get_user_role() = 'admin');
