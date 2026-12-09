'use client'

import { useState } from 'react'
import { Trash2, Loader2 } from 'lucide-react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { createClient } from '@/lib/supabase/client'
import { parseKey } from '@/lib/dates'
import { cn } from '@/lib/utils'

export interface RegistroHistorico {
  id: string
  carga: number | string
  series?: number | null
  reps?: string | null
  observacoes?: string | null
  data_registro: string
  /** Texto principal da linha (ex.: nome do exercício). Sem ele, mostra as observações. */
  rotulo?: string
}

interface Props {
  /** Registros do mais novo para o mais antigo */
  registros: RegistroHistorico[]
  userId: string
  /** Chamado depois que o registro foi apagado no banco */
  onRemovido: (id: string) => void
  titulo?: string
  /** Esconde a data em cada linha (quando a lista já é de um dia só) */
  mostrarData?: boolean
  className?: string
}

/**
 * Lista de cargas já registradas, com opção de remover um registro salvo por engano
 * (ex.: carga lançada no exercício errado). Pede confirmação na própria linha antes de apagar.
 */
export function HistoricoCargas({ registros, userId, onRemovido, titulo = 'Histórico', mostrarData = true, className }: Props) {
  const [confirmando, setConfirmando] = useState<string | null>(null)
  const [removendo, setRemovendo] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  async function remover(id: string) {
    setRemovendo(id)
    setErro(null)
    const { data, error } = await createClient()
      .from('progressao_exercicios')
      .delete()
      .eq('id', id)
      .eq('user_id', userId)
      .select('id')
    setRemovendo(null)
    if (error || !data?.length) {
      console.error('Erro ao remover registro de carga:', error)
      setErro('Não foi possível remover. Confira a conexão e tente de novo.')
      return
    }
    setConfirmando(null)
    onRemovido(id)
  }

  if (!registros.length) return null

  return (
    <div className={cn('space-y-1.5', className)}>
      <p className="text-xs font-medium text-muted-foreground">{titulo}</p>
      <div className="space-y-1.5 max-h-56 overflow-y-auto">
        {registros.map(h => {
          const data = format(parseKey(h.data_registro), "dd 'de' MMM", { locale: ptBR })
          const emConfirmacao = confirmando === h.id
          const ocupado = removendo === h.id

          if (emConfirmacao) {
            return (
              <div key={h.id} role="group" aria-label="Confirmar remoção"
                className="flex items-center gap-2 text-xs p-2 rounded-lg bg-destructive/10 border border-destructive/30">
                <span className="flex-1 min-w-0 text-foreground">
                  Remover <strong className="font-medium">{h.carga} kg</strong>{h.rotulo ? ` de ${h.rotulo}` : ''}{mostrarData ? ` em ${data}` : ''}?
                </span>
                <button type="button" onClick={() => setConfirmando(null)} disabled={ocupado}
                  className="press h-8 px-3 rounded-full text-xs font-medium text-foreground hover:bg-muted disabled:opacity-50">
                  Cancelar
                </button>
                <button type="button" onClick={() => remover(h.id)} disabled={ocupado}
                  className="press h-8 px-3 rounded-full text-xs font-medium bg-destructive text-destructive-foreground inline-flex items-center gap-1.5 disabled:opacity-60">
                  {ocupado ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                  Remover
                </button>
              </div>
            )
          }

          return (
            <div key={h.id} className="flex items-center gap-3 text-xs pl-2 pr-1 py-1 rounded-lg bg-muted/30">
              {mostrarData && <span className="text-muted-foreground whitespace-nowrap">{data}</span>}
              {h.rotulo
                ? <span className="flex-1 min-w-0 text-foreground truncate">{h.rotulo}</span>
                : <span className="flex-1 min-w-0 text-muted-foreground italic truncate">{h.observacoes || ''}</span>}
              {(h.series || h.reps) && (
                <span className="text-muted-foreground whitespace-nowrap">{h.series ?? '–'}×{h.reps ?? '–'}</span>
              )}
              <span className="font-medium text-foreground whitespace-nowrap tabular-nums">{h.carga} kg</span>
              <button type="button"
                onClick={() => { setErro(null); setConfirmando(h.id) }}
                aria-label={`Remover registro de ${h.carga} kg${h.rotulo ? ` de ${h.rotulo}` : ''} em ${data}`}
                title="Remover registro"
                className="press h-8 w-8 flex-shrink-0 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-destructive hover:bg-destructive/10">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          )
        })}
      </div>
      {erro && <p role="alert" className="form-error">{erro}</p>}
    </div>
  )
}
