import { useState } from 'react'
import { AlertCircle, Loader2 } from 'lucide-react'
import { ProjectLogo } from '@/components/project-logo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { CardFooter } from '@/components/ui/card'
import { useAuth } from '@/context/AuthContext'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const { login, isLoading: submitting } = useAuth()

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (submitting) return
    setError(null)
    setError(await login(email, password))
  }

  return (
    <main className="flex min-h-dvh w-full">
      <div className="flex min-w-0 flex-1 flex-col justify-center bg-surface p-5 sm:p-8 md:border-r md:border-border md:p-12 lg:p-20">
        <div className="flex items-center gap-2 mb-8">
          <ProjectLogo className="w-11" />
          <h1 className="text-xl font-bold tracking-tight text-text">Tijarat<span className="text-primary">Flow</span><span className="sr-only"> staff sign-in</span></h1>
        </div>
        <p className="text-sm text-muted mb-8">
          Staff access to the agentic B2B order processing platform. Accounts are created by your administrator.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4 w-full max-w-md">
          <div className="space-y-2">
            <Label htmlFor="email">Work email</Label>
            <Input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required disabled={submitting} />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="password">Password</Label>
            </div>
            <Input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required disabled={submitting} />
          </div>
          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <></>
            )}
            Sign in
          </Button>
        </form>

        {error && (
          <div role="alert" className="mt-4 flex items-center gap-2 rounded-md bg-red-50 p-3 text-red-700 text-sm">
            <AlertCircle className="h-4 w-4" /> {error}
          </div>
        )}

        <CardFooter>
          <p className="text-xs text-muted">Staff access only · Environment: <span className="font-semibold text-muted">Development</span></p>
        </CardFooter>
      </div>

      <div className="w-1/2 bg-primary flex flex-col justify-center p-12 hidden md:flex">
        <ProjectLogo className="mb-6 w-16" />
        <h2 className="mb-4 text-3xl font-bold text-white">Wholesale order processing</h2>
        <p className="max-w-lg text-sm leading-relaxed text-white/80">
          Review inquiries, approve Electronic Slips and manage orders for a mobile accessories distributor.
        </p>
      </div>
    </main>
  )
}
