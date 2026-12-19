/**
 * TijaratFlow — LangGraph agent scaffold
 * Processes unstructured wholesale inquiries (WhatsApp + webchat).
 * Run: node agent/langgraph/index.js
 */

import { StateGraph, END } from '@langchain/langgraph'
import { z } from 'zod'

/* ── State ────────────────────────────────────────────────────────── */
const AgentState = z.object({
  conversationId: z.string(),
  customerMessage: z.string(),
  channel: z.enum(['whatsapp', 'webchat']),
  extracted: z.object({
    itemType: z.string().optional(),
    brand: z.string().optional(),
    model: z.string().optional(),
    qty: z.number().optional(),
    color: z.string().optional(),
    budget: z.number().optional(),
  }).default({}),
  matches: z.array(z.object({
    sku: z.string(),
    matchType: z.enum(['exact', 'alias', 'fuzzy']),
    confidence: z.number(),
    stock: z.number(),
    price: z.number(),
  })).default([]),
  missingInfo: z.array(z.string()).default([]),
  clarificationsAsked: z.array(z.string()).default([]),
  steps: z.array(z.object({
    tool: z.string(),
    args: z.any(),
    result: z.any(),
    durationMs: z.number(),
    status: z.enum(['ok', 'blocked']),
  })).default([]),
  decision: z.enum(['ask_clarification', 'build_slip', 'handoff']).optional(),
  tokensUsed: z.number().default(0),
  costPkr: z.number().default(0),
  status: z.enum(['completed', 'blocked', 'handoff']).default('completed'),
})

/* ── Tools (mock — replace with real Supabase + WhatsApp calls) ───── */
async function extractRequirements(state) {
  const start = Date.now()
  // In production: call hosted LLM with structured output (Zod)
  const extracted = {
    itemType: 'mobile case',
    brand: 'Apple',
    model: 'iPhone 15 Pro',
    qty: 25,
    color: 'Clear',
    budget: 22000,
  }
  return {
    ...state,
    extracted,
    steps: [...state.steps, {
      tool: 'extract_requirements',
      args: { text: state.customerMessage },
      result: extracted,
      durationMs: Date.now() - start,
      status: 'ok',
    }],
  }
}

async function searchSku(state) {
  const start = Date.now()
  const query = `${state.extracted.brand || ''} ${state.extracted.model || ''} ${state.extracted.itemType || ''}`.trim()
  const matches = [
    { sku: 'MA-APL-15P-CLR', matchType: 'alias', confidence: 88, stock: 124, price: 850 },
    { sku: 'MA-XIA-NOTE12-CVR', matchType: 'fuzzy', confidence: 42, stock: 205, price: 980 },
  ]
  return {
    ...state,
    matches,
    steps: [...state.steps, {
      tool: 'search_sku',
      args: { query },
      result: matches,
      durationMs: Date.now() - start,
      status: 'ok',
    }],
  }
}

async function checkStock(state) {
  const start = Date.now()
  const sku = state.matches[0]?.sku
  const stock = sku === 'MA-INF-X56-CHRG' ? 0 : 124
  const blocked = stock === 0
  return {
    ...state,
    steps: [...state.steps, {
      tool: 'check_stock',
      args: { sku },
      result: { available: stock },
      durationMs: Date.now() - start,
      status: blocked ? 'blocked' : 'ok',
    }],
    status: blocked ? 'blocked' : state.status,
  }
}

async function getPrice(state) {
  const start = Date.now()
  const sku = state.matches[0]?.sku
  const qty = state.extracted.qty || 1
  const priceMap = { 'MA-APL-15P-CLR': 850, 'MA-REAL-C11-BUDS': 2600 }
  const price = priceMap[sku] || 1000
  return {
    ...state,
    steps: [...state.steps, {
      tool: 'get_price',
      args: { sku, qty },
      result: { price, total: price * qty },
      durationMs: Date.now() - start,
      status: 'ok',
    }],
  }
}

async function buildSlip(state) {
  const start = Date.now()
  return {
    ...state,
    decision: 'build_slip',
    steps: [...state.steps, {
      tool: 'build_slip',
      args: { customer: 'Ali Traders', items: state.matches },
      result: { slipNo: 'TF-ES-2026-000123' },
      durationMs: Date.now() - start,
      status: 'ok',
    }],
  }
}

async function askClarification(state) {
  return {
    ...state,
    decision: 'ask_clarification',
    clarificationsAsked: [...state.clarificationsAsked, 'Which model is this for?'],
  }
}

async function handoff(state) {
  return { ...state, decision: 'handoff', status: 'handoff' }
}

/* ── Guardrails ── */
function guardrail(state) {
  // Block destructive actions without approval
  const lastStep = state.steps[state.steps.length - 1]
  if (lastStep?.tool === 'build_slip' && state.status === 'blocked') {
    return { ...state, decision: 'handoff' }
  }
  return state
}

/* ── Graph ────────────────────────────────────────────────────────── */
const workflow = new StateGraph(AgentState.shape)

workflow.addNode('extract', extractRequirements)
workflow.addNode('search_sku', searchSku)
workflow.addNode('check_stock', checkStock)
workflow.addNode('get_price', getPrice)
workflow.addNode('build_slip', buildSlip)
workflow.addNode('ask_clarification', askClarification)
workflow.addNode('handoff', handoff)

workflow.addEdge('extract', 'search_sku')
workflow.addEdge('search_sku', 'check_stock')
workflow.addEdge('check_stock', 'get_price')
workflow.addEdge('get_price', 'build_slip')

workflow.addConditionalEdges('build_slip', (state) => {
  if (state.status === 'blocked') return 'handoff'
  if (state.decision === 'ask_clarification') return 'ask_clarification'
  return END
}, { ask_clarification: 'ask_clarification', handoff: 'handoff', __end__: END })

workflow.addEdge('ask_clarification', END)
workflow.addEdge('handoff', END)

workflow.setEntryPoint('extract')

export const agent = workflow.compile()

/* ── Run demo ─────────────────────────────────────────────────────── */
async function main() {
  const result = await agent.invoke({
    conversationId: 'c1',
    customerMessage: 'need 25 iphone 15 pro clear covers please',
    channel: 'whatsapp',
  })
  console.log(JSON.stringify(result, null, 2))
}

main().catch(console.error)
