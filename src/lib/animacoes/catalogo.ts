/**
 * Catálogo das animações de execução (sem three.js: pode ser usado em qualquer tela).
 * O motor 3D (motor.ts) só é carregado quando a aluna abre um exercício.
 *
 * Qual animação vale para um exercício (campo `animacao` em lista_exercicios):
 *  - vazio      → automático, pela palavra-chave mais longa encontrada no nome
 *  - 'nenhuma'  → sem animação
 *  - id         → a animação escolhida pelo profissional
 */

export interface AnimacaoInfo {
  id: string
  nome: string
  /** Músculos principais (texto curto) */
  grupo: string
  /** [ida, volta] — ex.: ['Descida', 'Subida'] */
  fases: [string, string]
  /** Isométrico (prancha): sem ida e volta */
  estatico?: boolean
  /** Palavras procuradas no nome do exercício (sem acento, minúsculas) */
  chaves: string[]
}

export const CATALOGO: AnimacaoInfo[] = [
  { id: 'agachamento', nome: 'Agachamento livre', grupo: 'Quadríceps · glúteos', fases: ['Descida', 'Subida'],
    chaves: ['agachamento', 'agacho', 'squat', 'hack', 'smith', 'goblet', 'sumo'] },
  { id: 'legpress', nome: 'Leg press 45°', grupo: 'Quadríceps · glúteos', fases: ['Descida', 'Subida'],
    chaves: ['leg press', 'legpress', 'leg 45', 'leg horizontal'] },
  { id: 'extensora', nome: 'Cadeira extensora', grupo: 'Quadríceps', fases: ['Subida', 'Descida'],
    chaves: ['extensora', 'cadeira extensora'] },
  { id: 'flexora', nome: 'Cadeira flexora', grupo: 'Posteriores de coxa', fases: ['Flexão', 'Retorno'],
    chaves: ['flexora', 'cadeira flexora', 'flexora sentada', 'leg curl'] },
  { id: 'supino', nome: 'Supino reto', grupo: 'Peitoral · tríceps', fases: ['Descida', 'Subida'],
    chaves: ['supino', 'chest press', 'bench press'] },
  { id: 'remada', nome: 'Remada baixa', grupo: 'Costas · bíceps', fases: ['Puxada', 'Retorno'],
    chaves: ['remada', 'row', 'remada baixa', 'remada sentada'] },
  { id: 'puxada', nome: 'Puxada frente', grupo: 'Costas · bíceps', fases: ['Puxada', 'Retorno'],
    chaves: ['puxada', 'pulldown', 'barra fixa', 'pull up', 'chin up', 'pulley frente'] },
  { id: 'desenvolvimento', nome: 'Desenvolvimento com halteres', grupo: 'Ombros · tríceps', fases: ['Subida', 'Descida'],
    chaves: ['desenvolvimento', 'militar', 'arnold', 'shoulder press', 'push press'] },
  { id: 'rosca', nome: 'Rosca direta', grupo: 'Bíceps', fases: ['Subida', 'Descida'],
    chaves: ['rosca', 'bicep', 'biceps', 'curl'] },
  { id: 'triceps', nome: 'Tríceps na corda', grupo: 'Tríceps', fases: ['Extensão', 'Retorno'],
    chaves: ['tricep', 'triceps', 'pushdown', 'mergulho', 'paralela', 'triceps corda', 'triceps na corda', 'triceps polia'] },
  { id: 'lateral', nome: 'Elevação lateral', grupo: 'Ombros', fases: ['Subida', 'Descida'],
    chaves: ['elevacao lateral', 'abducao de ombro'] },
  { id: 'voador', nome: 'Voador (peck deck)', grupo: 'Peitoral', fases: ['Fechando', 'Abrindo'],
    chaves: ['voador', 'crucifixo', 'cruxifixo', 'crusifixo', 'peck deck', 'fly', 'crossover'] },
  { id: 'stiff', nome: 'Stiff com barra', grupo: 'Posteriores · glúteos', fases: ['Descida', 'Subida'],
    chaves: ['stiff', 'terra', 'deadlift', 'rdl', 'good morning'] },
  { id: 'pelvica', nome: 'Elevação pélvica', grupo: 'Glúteos', fases: ['Subida', 'Descida'],
    chaves: ['elevacao pelvica', 'hip thrust', 'ponte', 'gluteo'] },
  { id: 'afundo', nome: 'Afundo com halteres', grupo: 'Quadríceps · glúteos', fases: ['Descida', 'Subida'],
    chaves: ['afundo', 'avanco', 'passada', 'lunge', 'bulgaro'] },
  { id: 'panturrilha', nome: 'Panturrilha em pé', grupo: 'Panturrilhas', fases: ['Subida', 'Descida'],
    chaves: ['panturrilha', 'gemeos', 'calf'] },
  { id: 'abdominal', nome: 'Abdominal supra', grupo: 'Abdômen', fases: ['Subida', 'Descida'],
    chaves: ['abdominal', 'crunch', 'supra'] },
  { id: 'prancha', nome: 'Prancha', grupo: 'Core', fases: ['Sustente', 'Sustente'], estatico: true,
    chaves: ['prancha', 'plank'] },
  // Novas: movimentos que antes caíam na animação de um nome parecido
  { id: 'crucifixo_inverso', nome: 'Crucifixo inverso (máquina)', grupo: 'Deltoide posterior · costas', fases: ['Abrindo', 'Fechando'],
    chaves: ['crucifixo inverso', 'cruxifixo inverso', 'crusifixo inverso', 'crucifixo invertido', 'voador inverso', 'peck deck inverso', 'fly inverso', 'reverse fly', 'deltoide posterior', 'posterior de ombro'] },
  { id: 'elevacao_frontal', nome: 'Elevação frontal', grupo: 'Ombros (anterior)', fases: ['Subida', 'Descida'],
    chaves: ['elevacao frontal', 'front raise', 'frontal'] },
  { id: 'abdutora', nome: 'Cadeira abdutora', grupo: 'Glúteo médio', fases: ['Abrindo', 'Fechando'],
    chaves: ['abdutora', 'abdutor', 'abducao', 'abducao de quadril'] },
  { id: 'adutora', nome: 'Cadeira adutora', grupo: 'Adutores (parte interna da coxa)', fases: ['Fechando', 'Abrindo'],
    chaves: ['adutora', 'adutor', 'aducao'] },
  { id: 'remada_curvada', nome: 'Remada curvada', grupo: 'Costas · bíceps', fases: ['Puxada', 'Retorno'],
    chaves: ['remada curvada', 'curvada', 'bent over', 'remada cavalinho', 'cavalinho', 'serrote'] },
  { id: 'remada_alta', nome: 'Remada alta', grupo: 'Ombros · trapézio', fases: ['Subida', 'Descida'],
    chaves: ['remada alta', 'upright row'] },
  { id: 'supino_inclinado', nome: 'Supino inclinado', grupo: 'Peitoral superior · ombros', fases: ['Descida', 'Subida'],
    chaves: ['supino inclinado', 'inclinado', 'incline'] },
  { id: 'mesa_flexora', nome: 'Mesa flexora', grupo: 'Posteriores de coxa', fases: ['Flexão', 'Retorno'],
    chaves: ['mesa flexora', 'flexora deitada', 'flexora deitado', 'flexor deitado', 'leg curl deitado'] },
  { id: 'triceps_testa', nome: 'Tríceps testa', grupo: 'Tríceps', fases: ['Descida', 'Subida'],
    chaves: ['triceps testa', 'testa', 'skull crusher', 'skull'] },
  { id: 'abdominal_infra', nome: 'Abdominal infra (elevação de pernas)', grupo: 'Abdômen (parte inferior)', fases: ['Subida', 'Descida'],
    chaves: ['infra', 'abdominal infra', 'elevacao de pernas', 'elevacao de perna', 'leg raise', 'reverse crunch'] },
  { id: 'panturrilha_leg', nome: 'Panturrilha no leg press', grupo: 'Panturrilhas', fases: ['Subida', 'Descida'],
    chaves: ['panturrilha leg', 'panturrilha no leg', 'panturrilha sentado ou leg', 'panturrilha leg horizontal', 'panturrilha no leg press', 'gemeos no leg', 'calf press'] },
  { id: 'triceps_frances', nome: 'Tríceps francês na polia', grupo: 'Tríceps (cabeça longa)', fases: ['Extensão', 'Retorno'],
    chaves: ['frances', 'triceps frances', 'overhead', 'triceps acima da cabeca'] },
  { id: 'gluteo_coice', nome: 'Glúteo 4 apoios (coice)', grupo: 'Glúteos', fases: ['Subida', 'Descida'],
    chaves: ['coice', 'gluteo coice', 'coice gluteo', '4 apoios', 'quatro apoios', 'gluteo 4 apoios', 'gluteo maquina', 'kickback'] },
  // Leva 2
  { id: 'step_up', nome: 'Step up (subida no banco)', grupo: 'Glúteos · quadríceps', fases: ['Subida', 'Descida'],
    chaves: ['step up', 'step-up', 'stepup', 'subida no banco', 'subida na caixa', 'subida no step'] },
  { id: 'abducao_polia', nome: 'Abdução de quadril na polia', grupo: 'Glúteo médio', fases: ['Abrindo', 'Fechando'],
    chaves: ['abducao na polia', 'abducao polia', 'abducao inclinada', 'abducao em pe', 'abducao de quadril na polia', 'abducao no cabo'] },
  { id: 'kickback_polia', nome: 'Kickback na polia', grupo: 'Glúteos', fases: ['Subida', 'Descida'],
    chaves: ['kickback na polia', 'kickback polia', 'kickback no cabo', 'gluteo na polia', 'gluteo polia', 'coice na polia', 'coice polia', 'extensao de quadril na polia'] },
  { id: 'dead_bug', nome: 'Dead bug', grupo: 'Core', fases: ['Estende', 'Volta'],
    chaves: ['dead bug', 'deadbug', 'inseto morto'] },
  { id: 'carregamento', nome: 'Suitcase carry (carregamento unilateral)', grupo: 'Core · oblíquos · pegada', fases: ['Caminhe', 'Caminhe'], estatico: true,
    chaves: ['suitcase', 'suitecase', 'carry', 'farmer', 'fazendeiro', 'carregamento', 'caminhada do fazendeiro'] },
  { id: 'pallof', nome: 'Pallof press', grupo: 'Core (antirrotação) · oblíquos', fases: ['Estende', 'Volta'],
    chaves: ['pallof', 'pallof press', 'antirrotacao', 'anti rotacao', 'anti-rotacao', 'antirotacao'] },
  { id: 'pallof_ajoelhado', nome: 'Pallof press ajoelhado', grupo: 'Core (antirrotação) · oblíquos', fases: ['Estende', 'Volta'],
    chaves: ['pallof ajoelhado', 'pallof press ajoelhado', 'pallof de joelhos', 'pallof press de joelhos', 'pallof meio ajoelhado', 'pallof semi ajoelhado', 'antirrotacao ajoelhado', 'antirrotacao de joelhos'] },
  { id: 'pallof_isometrico', nome: 'Pallof isométrico', grupo: 'Core (antirrotação) · oblíquos', fases: ['Sustente', 'Sustente'], estatico: true,
    chaves: ['pallof isometrico', 'pallof press isometrico', 'pallof hold', 'pallof estatico', 'pallof parado', 'antirrotacao isometrica', 'antirrotacao isometrico'] },
  { id: 'pallof_elastico', nome: 'Pallof press com elástico', grupo: 'Core (antirrotação) · oblíquos', fases: ['Estende', 'Volta'],
    chaves: ['pallof elastico', 'pallof com elastico', 'pallof press com elastico', 'pallof press elastico', 'pallof com banda', 'pallof band', 'pallof com faixa', 'antirrotacao com elastico', 'anti-rotacao com elastico', 'anti rotacao com elastico'] },
]

export const SEM_ANIMACAO = 'nenhuma'

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

/** Animação reconhecida só pelo nome (null se nenhuma palavra-chave aparecer). */
export function animacaoPeloNome(nome: string): AnimacaoInfo | null {
  const n = norm(nome ?? '')
  let melhor: AnimacaoInfo | null = null
  let tam = 0
  for (const a of CATALOGO) for (const k of a.chaves) if (n.includes(k) && k.length > tam) { melhor = a; tam = k.length }
  return melhor
}

/** Animação que vale para o exercício: a escolhida pelo profissional ou a automática. */
export function animacaoDoExercicio(ex: { nome?: string; animacao?: string | null }): AnimacaoInfo | null {
  if (ex.animacao === SEM_ANIMACAO) return null
  if (ex.animacao) return CATALOGO.find(a => a.id === ex.animacao) ?? animacaoPeloNome(ex.nome ?? '')
  return animacaoPeloNome(ex.nome ?? '')
}

// ── Ritmo da repetição ───────────────────────────────────────────────
// Uma fase e ∈ [0,1] move a boneca, a carga e os cabos juntos.
// Easing estado → estado: cubic-bezier(0.65, 0, 0.35, 1).

export interface Ritmo { pausa0: number; ida: number; pausa1: number; volta: number }

function bezier(p1x: number, p1y: number, p2x: number, p2y: number) {
  const cx = 3 * p1x, bx = 3 * (p2x - p1x) - cx, ax = 1 - cx - bx
  const cy = 3 * p1y, by = 3 * (p2y - p1y) - cy, ay = 1 - cy - by
  const sx = (t: number) => ((ax * t + bx) * t + cx) * t
  const sy = (t: number) => ((ay * t + by) * t + cy) * t
  const dx = (t: number) => (3 * ax * t + 2 * bx) * t + cx
  return (x: number) => {
    let t = x
    for (let i = 0; i < 6; i++) { const d = dx(t); if (Math.abs(d) < 1e-6) break; t -= (sx(t) - x) / d }
    return sy(Math.min(1, Math.max(0, t)))
  }
}
const suave = bezier(0.65, 0, 0.35, 1)

export const RITMO: Ritmo = { pausa0: 0.35, ida: 1.3, pausa1: 0.35, volta: 1.6 }
export const CICLO = RITMO.pausa0 + RITMO.ida + RITMO.pausa1 + RITMO.volta

/** A fase excêntrica (descida) é sempre a mais lenta. */
export function ritmoDe(a: Pick<AnimacaoInfo, 'fases'>): Ritmo {
  return a.fases[0] === 'Descida' ? { pausa0: 0.35, ida: 1.6, pausa1: 0.35, volta: 1.3 } : RITMO
}

/** t (s) → e: 0..1 · fase: 0 ida, 1 volta, -1 pausa · prog: progresso dentro da fase (0..1) */
export function repeticao(t: number, R: Ritmo = RITMO): { e: number; fase: -1 | 0 | 1; prog: number } {
  const x = ((t % CICLO) + CICLO) % CICLO
  const { pausa0: a, ida: b, pausa1: c, volta: d } = R
  if (x < a) return { e: 0, fase: -1, prog: 0 }
  if (x < a + b) { const p = (x - a) / b; return { e: suave(p), fase: 0, prog: p } }
  if (x < a + b + c) return { e: 1, fase: -1, prog: 1 }
  const p = (x - a - b - c) / d
  return { e: 1 - suave(p), fase: 1, prog: p }
}
