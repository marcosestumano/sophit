-- ============================================================
-- 014 — Histórico de cargas não some mais
--
-- Antes: progressao_exercicios.treino_id tinha ON DELETE CASCADE, então excluir
-- um treino (ou "trocar" apagando e criando outro) apagava todas as cargas do aluno.
-- Agora: ao excluir o treino, os registros ficam com treino_id = NULL e continuam
-- na evolução anual e na sobrecarga progressiva.
--
-- Rode no SQL Editor do Supabase (pode repetir).
-- ============================================================

ALTER TABLE public.progressao_exercicios ALTER COLUMN treino_id DROP NOT NULL;

-- A FK pode ter outro nome (a tabela foi criada pelo painel), então busca pelo catálogo
DO $$
DECLARE fk TEXT;
BEGIN
  FOR fk IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = 'public.progressao_exercicios'::regclass
      AND c.contype = 'f'
      AND a.attname = 'treino_id'
  LOOP
    EXECUTE format('ALTER TABLE public.progressao_exercicios DROP CONSTRAINT %I', fk);
  END LOOP;
END $$;

ALTER TABLE public.progressao_exercicios
  ADD CONSTRAINT progressao_exercicios_treino_id_fkey
  FOREIGN KEY (treino_id) REFERENCES public.treinos(id) ON DELETE SET NULL;


-- ============================================================
-- DIAGNÓSTICO (opcional): cargas "perdidas" por renomeação ANTES desta correção.
-- Lista registros cujo nome não existe mais no treino. Eles não foram apagados,
-- só ficaram órfãos. Rode só o SELECT para ver:
--
-- SELECT p.treino_id, t.titulo, p.exercicio_nome, count(*) AS registros, max(p.data_registro) AS ultimo
-- FROM public.progressao_exercicios p
-- JOIN public.treinos t ON t.id = p.treino_id
-- WHERE NOT EXISTS (
--   SELECT 1 FROM jsonb_array_elements(t.lista_exercicios) e
--   WHERE e->>'nome' = p.exercicio_nome
-- )
-- GROUP BY 1, 2, 3
-- ORDER BY t.titulo, p.exercicio_nome;
--
-- Para devolver ao exercício certo (troque os valores):
-- UPDATE public.progressao_exercicios
--   SET exercicio_nome = 'Nome novo'
--   WHERE treino_id = '<id do treino>' AND exercicio_nome = 'Nome antigo';
-- ============================================================
