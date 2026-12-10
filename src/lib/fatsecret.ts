/**
 * Cliente da FatSecret Platform API — SÓ NO SERVIDOR (usa o Client Secret).
 *
 * Autenticação OAuth 2.0 (client credentials): troca Client ID/Secret por um token
 * de ~24h, guardado em memória e renovado sozinho. As rotas /api/alimentos/* usam
 * este módulo, então o segredo nunca chega ao navegador.
 *
 * A FatSecret bloqueia chamadas vindas de IPs não liberados em "IP Restrictions"
 * no painel da conta: na Vercel os IPs mudam, então libere 0.0.0.0/0.
 */

import { createHmac, randomBytes } from 'crypto'

const TOKEN_URL = 'https://oauth.fatsecret.com/connect/token'
const API_URL = 'https://platform.fatsecret.com/rest/server.api'

export interface ResumoNutricional {
  /** Base do resumo da busca: 'Por 100g', 'Por 1 xícara'... */
  base: string
  kcal: number
  gordura: number
  carbo: number
  proteina: number
}

export interface AlimentoBusca {
  id: string
  nome: string
  marca: string | null
  tipo: 'Generic' | 'Brand' | string
  resumo: ResumoNutricional | null
}

export interface Porcao {
  id: string
  descricao: string
  /** Quantidade métrica da porção (ex.: 100 para "100 g") */
  metricaQtd: number | null
  metricaUnidade: string | null
  kcal: number
  proteina: number
  carbo: number
  gordura: number
  fibra: number | null
}

export interface AlimentoDetalhe {
  id: string
  nome: string
  marca: string | null
  porcoes: Porcao[]
}

export class FatSecretErro extends Error {
  constructor(message: string, public status = 502) { super(message) }
}

/** OAuth 1.0 (Consumer Key/Secret): não exige liberar IP. Tem prioridade se estiver configurado. */
const usaOAuth1 = () => !!(process.env.FATSECRET_CONSUMER_KEY && process.env.FATSECRET_CONSUMER_SECRET)
const usaOAuth2 = () => !!(process.env.FATSECRET_CLIENT_ID && process.env.FATSECRET_CLIENT_SECRET)

export const fatsecretConfigurado = () => usaOAuth1() || usaOAuth2()

/** Base em inglês (plano Basic/Premier Free) quando não há região configurada */
export const fatsecretBaseEmIngles = () => !process.env.FATSECRET_REGION

let tokenCache: { token: string; expira: number } | null = null

async function obterToken(): Promise<string> {
  if (tokenCache && tokenCache.expira > Date.now() + 60_000) return tokenCache.token
  const id = process.env.FATSECRET_CLIENT_ID
  const secret = process.env.FATSECRET_CLIENT_SECRET
  if (!id || !secret) throw new FatSecretErro('A busca de alimentos ainda não foi configurada.', 503)

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + Buffer.from(`${id}:${secret}`).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ grant_type: 'client_credentials', scope: process.env.FATSECRET_SCOPE || 'basic' }),
    cache: 'no-store',
  })
  const json = await res.json().catch(() => null)
  if (!res.ok || !json?.access_token) {
    console.error('[fatsecret] token recusado:', res.status, json)
    throw new FatSecretErro(
      json?.error === 'invalid_client'
        ? 'FatSecret recusou as credenciais (confira Client ID/Secret e se o IP do servidor está liberado).'
        : 'Não foi possível autenticar na FatSecret.',
    )
  }
  tokenCache = { token: json.access_token, expira: Date.now() + Number(json.expires_in ?? 3600) * 1000 }
  return tokenCache.token
}

/** Codificação exigida pelo OAuth 1.0 (RFC 3986) */
const rfc3986 = (v: string) => encodeURIComponent(v).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase())

/** Assina a requisição com HMAC-SHA1 (OAuth 1.0 "two-legged", sem usuário) */
function assinarOAuth1(params: Record<string, string>): string {
  const todos: Record<string, string> = {
    ...params,
    oauth_consumer_key: process.env.FATSECRET_CONSUMER_KEY!,
    oauth_nonce: randomBytes(12).toString('hex'),
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: String(Math.floor(Date.now() / 1000)),
    oauth_version: '1.0',
  }
  const normalizados = Object.keys(todos).sort()
    .map(k => `${rfc3986(k)}=${rfc3986(todos[k])}`).join('&')
  const base = ['GET', rfc3986(API_URL), rfc3986(normalizados)].join('&')
  const chave = `${rfc3986(process.env.FATSECRET_CONSUMER_SECRET!)}&`
  const assinatura = createHmac('sha1', chave).update(base).digest('base64')
  return `${normalizados}&oauth_signature=${rfc3986(assinatura)}`
}

async function chamar(metodo: string, params: Record<string, string>, tentativa = 0): Promise<any> {
  const todos: Record<string, string> = { method: metodo, format: 'json', ...params }
  if (process.env.FATSECRET_REGION) {
    todos.region = process.env.FATSECRET_REGION
    if (process.env.FATSECRET_LANGUAGE) todos.language = process.env.FATSECRET_LANGUAGE
  }
  let res: Response
  if (usaOAuth1()) {
    res = await fetch(`${API_URL}?${assinarOAuth1(todos)}`, { cache: 'no-store' })
  } else {
    const token = await obterToken()
    res = await fetch(`${API_URL}?${new URLSearchParams(todos)}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
  }
  const json = await res.json().catch(() => null)
  const erro = json?.error
  if (erro) {
    // 13 = token inválido/expirado: renova uma vez
    if (Number(erro.code) === 13 && tentativa === 0 && !usaOAuth1()) { tokenCache = null; return chamar(metodo, params, 1) }
    console.error(`[fatsecret] ${metodo} erro ${erro.code}:`, erro.message)
    const msg = String(erro.message ?? '')
    if (/ip/i.test(msg)) throw new FatSecretErro('A FatSecret bloqueou o IP do servidor. Libere-o em "IP Restrictions" no painel da FatSecret.')
    if ([2, 3, 4, 5, 6, 7, 8].includes(Number(erro.code))) throw new FatSecretErro('A FatSecret recusou a assinatura (confira FATSECRET_CONSUMER_KEY e FATSECRET_CONSUMER_SECRET).')
    if (Number(erro.code) === 14) throw new FatSecretErro('O plano da FatSecret não permite essa consulta (escopo ausente). Confira FATSECRET_SCOPE.')
    if (Number(erro.code) === 22) throw new FatSecretErro('Limite diário de consultas da FatSecret atingido. Tente amanhã ou adicione manualmente.', 429)
    throw new FatSecretErro('A FatSecret não respondeu como esperado.')
  }
  if (!res.ok || !json) throw new FatSecretErro('A FatSecret está indisponível no momento.')
  return json
}

/** A FatSecret devolve objeto quando há 1 item e array quando há vários */
const lista = <T,>(v: T | T[] | undefined | null): T[] => (v == null ? [] : Array.isArray(v) ? v : [v])
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0 }
const numOuNull = (v: unknown) => (v == null || v === '' ? null : num(v))

/** "Per 100g - Calories: 22kcal | Fat: 0.34g | Carbs: 3.28g | Protein: 3.09g" */
export function lerResumo(desc: string | undefined): ResumoNutricional | null {
  if (!desc) return null
  const pega = (re: RegExp) => { const m = desc.match(re); return m ? num(m[1].replace(',', '.')) : 0 }
  const base = desc.split(' - ')[0]?.trim() ?? ''
  return {
    base: base.replace(/^Per /i, 'Por '),
    kcal: pega(/(?:Calories|Calorias)\s*:\s*([\d.,]+)/i),
    gordura: pega(/(?:Fat|Gord(?:ura)?)\s*:\s*([\d.,]+)/i),
    carbo: pega(/(?:Carbs|Carb(?:oidratos)?)\s*:\s*([\d.,]+)/i),
    proteina: pega(/(?:Protein|Prot(?:eína)?)\s*:\s*([\d.,]+)/i),
  }
}

function lerPorcao(s: any): Porcao {
  return {
    id: String(s.serving_id),
    descricao: String(s.serving_description ?? s.measurement_description ?? 'porção'),
    metricaQtd: numOuNull(s.metric_serving_amount),
    metricaUnidade: s.metric_serving_unit ? String(s.metric_serving_unit) : null,
    kcal: num(s.calories),
    proteina: num(s.protein),
    carbo: num(s.carbohydrate),
    gordura: num(s.fat),
    fibra: numOuNull(s.fiber),
  }
}

export async function buscarAlimentos(termo: string, pagina = 0, max = 20) {
  const json = await chamar('foods.search', {
    search_expression: termo, page_number: String(pagina), max_results: String(max),
  })
  // foods.search (v1): { foods: { food } } · versões novas: { foods_search: { results: { food } } }
  const raiz = json.foods ?? json.foods_search ?? {}
  const foods = lista<any>(raiz.food ?? raiz.results?.food)
  const alimentos: AlimentoBusca[] = foods.map(f => {
    let resumo = lerResumo(f.food_description)
    // Versões novas trazem as porções direto na busca: usa a primeira como resumo
    const p1 = lista<any>(f.servings?.serving)[0]
    if (!resumo && p1) { const p = lerPorcao(p1); resumo = { base: `Por ${p.descricao}`, kcal: p.kcal, gordura: p.gordura, carbo: p.carbo, proteina: p.proteina } }
    return { id: String(f.food_id), nome: String(f.food_name), marca: f.brand_name ? String(f.brand_name) : null, tipo: String(f.food_type ?? ''), resumo }
  })
  return { alimentos, total: num(raiz.total_results), pagina }
}

// Cache curto em memória (a FatSecret só permite guardar dados nutricionais por até 24h)
const cacheDetalhe = new Map<string, { valor: AlimentoDetalhe; expira: number }>()
const TTL_DETALHE = 12 * 60 * 60 * 1000

export async function obterAlimento(id: string): Promise<AlimentoDetalhe> {
  const hit = cacheDetalhe.get(id)
  if (hit && hit.expira > Date.now()) return hit.valor
  const json = await chamar('food.get.v4', { food_id: id })
  const f = json.food
  if (!f) throw new FatSecretErro('Alimento não encontrado.', 404)
  const valor: AlimentoDetalhe = {
    id: String(f.food_id),
    nome: String(f.food_name),
    marca: f.brand_name ? String(f.brand_name) : null,
    porcoes: lista<any>(f.servings?.serving).map(lerPorcao),
  }
  if (cacheDetalhe.size > 500) cacheDetalhe.clear()
  cacheDetalhe.set(id, { valor, expira: Date.now() + TTL_DETALHE })
  return valor
}
