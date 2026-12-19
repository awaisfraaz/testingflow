import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'

dotenv.config()

const app = express()
const PORT = process.env.PORT || 4000

app.use(cors({ origin: 'http://localhost:5173', credentials: true }))
app.use(express.json())

/* Health */
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'tijarat-flow-backend', time: new Date().toISOString() })
})

/* Auth (mock — replace with Supabase Auth in production) */
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body
  const users: Record<string, { id: string; name: string; role: string }> = {
    'admin@tijaratflow.com': { id: 'u1', name: 'Awais Fraaz', role: 'Admin' },
    'salesperson@tijaratflow.com': { id: 'u2', name: 'Areeba Tahir', role: 'Salesperson' },
  }
  const ok = (email === 'admin@tijaratflow.com' && password === 'admin123') ||
             (email === 'salesperson@tijaratflow.com' && password === 'sales123')
  if (!ok) return res.status(401).json({ error: 'Invalid credentials' })
  res.json({ user: users[email], token: 'demo_token_' + Date.now() })
})

/* Placeholder API routes — wire to Supabase next */
app.get('/api/products', (_req, res) => res.json([]))
app.get('/api/conversations', (_req, res) => res.json([]))
app.get('/api/slips', (_req, res) => res.json([]))
app.get('/api/orders', (_req, res) => res.json([]))
app.get('/api/employees', (_req, res) => res.json([]))

app.listen(PORT, () => {
  console.log(`TijaratFlow backend listening on http://localhost:${PORT}`)
})
