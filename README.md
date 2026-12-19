# TijaratFlow — Agentic B2B Order Processing (MVP)

Final-year BSCS project, University of Sargodha.
Frontend: React 18 + Vite + TypeScript + Tailwind + shadcn/ui + React Router
Backend: Node.js + Express + TypeScript
Database: Supabase PostgreSQL
Agent: LangGraph.js + hosted LLM

## Project structure

```
tijarat-flow/
├── frontend/          # Vite + React SPA (this is what runs in the browser)
├── backend/           # Express API (placeholder routes)
├── supabase/          # schema.sql — run in Supabase SQL Editor
├── agent/langgraph/   # Agent decision-graph scaffold
└── README.md
```

## 1. Frontend setup

```bash
cd tijarat-flow/frontend
npm install
npm run dev          # http://localhost:5173
```

The frontend uses shared browser-local demo data in `frontend/src/services/demoStore.ts`.
Use the following demo accounts to open the staff workspace.

| Role | Email | Password |
|------|-------|----------|
| Admin | admin@tijaratflow.com | admin123 |
| Salesperson | salesperson@tijaratflow.com | sales123 |

## 2. Backend (optional, for real data)

```bash
cd tijarat-flow/backend
npm install
cp .env.example .env   # set SUPABASE_URL, SUPABASE_KEY
npm run dev            # http://localhost:4000
```

Then run `supabase/schema.sql` in your Supabase project SQL editor.

## 3. Agent (LangGraph)

```bash
cd tijarat-flow/agent/langgraph
npm install @langchain/langgraph zod
node index.js
```

## Screens implemented

| ID | Screen | Route | Primary user |
|----|--------|-------|--------------|
| UI-01 | Staff Login | `/login` | Admin, Salesperson |
| UI-02 | Website Chatbot | `/chat` | Customer |
| UI-03 | Dashboard | `/dashboard` | Admin, Salesperson |
| UI-04 | Product & Inventory | `/products` | Admin |
| UI-05 | Employee Management | `/employees` | Admin |
| UI-06 | Conversations (Agent Console) | `/conversations` | Admin, Salesperson |
| UI-07 | Electronic Slip Management | `/e-slips` | Admin, Salesperson |
| UI-08 | Order Management | `/orders` | Admin, Salesperson |
| UI-09 | Test Checkout | `/checkout/:token` | Customer |
| — | Public Slip View | `/s/:token` | Customer |
| — | Order Tracking | `/track/:token` | Customer |

## Frontend demo workflows

- Website Chat includes **Use example inquiry** to populate a sample B2B request.
- The Agent Console shows recorded demo steps and exact, alias, or fuzzy SKU matches.
- Admins manage SKU aliases under Product & Inventory.
- The staff dashboard summarizes demo activity and links to work queues for the signed-in role.
- Accepting an approved Electronic Slip creates an order. Test checkout and shipment updates are visible through the customer links.

## Next steps for completion

1. Connect the frontend to the backend and Supabase.
2. Wire the WhatsApp Cloud API webhook into the conversation workflow.
3. Connect the LangGraph agent to the hosted LLM and Supabase SKU matching.
4. Add role-based RLS policies in Supabase.
