-- ============================================================
-- 013 — Alimentos da Tabela TACO (base brasileira, em português)
-- Permite origem 'taco' nos registros e guarda o id do alimento na TACO.
-- Rode no SQL Editor do Supabase depois da 012 (pode repetir).
-- ============================================================

ALTER TABLE public.alimentacao_registros DROP CONSTRAINT IF EXISTS alimentacao_registros_origem_check;
ALTER TABLE public.alimentacao_registros
  ADD CONSTRAINT alimentacao_registros_origem_check CHECK (origem IN ('fatsecret', 'manual', 'taco'));

ALTER TABLE public.alimentacao_registros ADD COLUMN IF NOT EXISTS taco_id INTEGER;
