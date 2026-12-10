/**
 * Tabela Brasileira de Composição de Alimentos (TACO 4ª ed. — NEPA/UNICAMP).
 * ~590 alimentos com valores por 100 g, em português. Os dados ficam no próprio
 * app (src/data/taco.json) e a busca roda no aparelho: instantânea, funciona
 * offline e não gasta consultas da FatSecret.
 */

export interface AlimentoTaco {
  id: number
  nome: string
  categoria: string
  /** Valores por 100 g */
  kcal: number
  proteina: number
  carbo: number
  gordura: number
  fibra: number
}

interface Indexado extends AlimentoTaco { palavras: string[]; normal: string }

export const FONTE_TACO = 'Tabela TACO (NEPA/UNICAMP)'

let cache: Indexado[] | null = null
let carregando: Promise<Indexado[]> | null = null

/** Sem acento e minúsculo: "Feijão" → "feijao" */
export const normalizar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Carrega a tabela uma vez (o JSON vira um pedaço separado do bundle, baixado só quando precisa) */
export function carregarTaco(): Promise<Indexado[]> {
  if (cache) return Promise.resolve(cache)
  if (!carregando) {
    carregando = import('@/data/taco.json').then(mod => {
      const d: any = (mod as any).default ?? mod
      const cats: Record<string, string> = d.categorias
      cache = (d.alimentos as any[]).map(([id, nome, cat, kcal, proteina, carbo, gordura, fibra]) => {
        const normal = normalizar(nome)
        return { id, nome, categoria: cats[cat] ?? '', kcal, proteina, carbo, gordura, fibra,
          normal, palavras: normal.split(/[^a-z0-9]+/).filter(Boolean) }
      })
      return cache
    })
  }
  return carregando
}

// Palavras que não ajudam (a TACO escreve "Frango, peito", não "peito de frango")
const IGNORAR = new Set(['de', 'da', 'do', 'das', 'dos', 'com', 'e', 'a', 'o', 'em', 'na', 'no'])
// Itens do dia a dia brasileiro: sobem na lista quando casam com a busca
const POPULARES = [
  'feijao, carioca, cozido', 'arroz, tipo 1, cozido', 'pao, trigo, frances', 'banana, prata', 'banana, nanica',
  'ovo, de galinha, inteiro, cozido', 'frango, peito, sem pele, grelhado', 'carne, bovina, patinho, sem gordura, grelhado',
  'batata, inglesa, cozida', 'batata, doce, cozida', 'aveia, flocos', 'iogurte, natural', 'queijo, minas, frescal',
  'cafe, infusao', 'maca, fuji', 'mamao, papaia', 'cuscuz, de milho', 'azeite, de oliva', 'leite, de vaca, integral',
]
// Preparos que a pessoa costuma comer (aparecem antes do "cru")
const PREPARADO = /\b(cozid|assad|grelhad|frit|refogad)/

/** O termo casa com a palavra pelo começo; "moida" também acha "moido", "cozida" acha "cozido" */
function casa(palavra: string, termo: string) {
  if (palavra.startsWith(termo)) return true
  return termo.length >= 4 && palavra.startsWith(termo.slice(0, -1))
}

export function buscarTaco(lista: Indexado[], termo: string, max = 40): AlimentoTaco[] {
  const q = normalizar(termo).trim()
  const termos = q.split(/[^a-z0-9]+/).filter(t => t && !IGNORAR.has(t))
  if (!termos.length) return []

  const achados: { a: Indexado; pontos: number }[] = []
  for (const a of lista) {
    if (!termos.every(t => a.palavras.some(p => casa(p, t)))) continue
    let pontos = 0
    if (casa(a.palavras[0], termos[0])) pontos += 100          // "arroz" → "Arroz, ..." antes de "Bolo de arroz"
    if (a.normal.startsWith(q)) pontos += 50
    if (POPULARES.some(p => a.normal.startsWith(p))) pontos += 30
    if (PREPARADO.test(a.normal)) pontos += 8
    if (/\bcru\b|\bcrua\b/.test(a.normal)) pontos -= 4
    pontos -= a.nome.length * 0.15                             // nomes mais curtos = mais genéricos
    achados.push({ a, pontos })
  }
  return achados.sort((x, y) => y.pontos - x.pontos).slice(0, max).map(({ a }) => ({
    id: a.id, nome: a.nome, categoria: a.categoria, kcal: a.kcal, proteina: a.proteina, carbo: a.carbo, gordura: a.gordura, fibra: a.fibra,
  }))
}
