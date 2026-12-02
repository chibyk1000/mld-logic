import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Cloud, CloudOff, Eye, EyeOff, Lock, Mail } from 'lucide-react'
import { toast } from 'react-toastify'

import Logo from '../assets/logo-no-bg.png'
import { useAuth } from '@renderer/context/auth-context'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { Label } from '@renderer/components/ui/label'

const Login = () => {
  const navigate = useNavigate()
  const { session, isOnline, login } = useAuth()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)

  useEffect(() => {
    if (session.authenticated) {
      navigate('/', { replace: true })
    }
  }, [session.authenticated, navigate])

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    try {
      const res = await login(email, password)
      if (res?.success) {
        if (res.mode === 'online') {
          const pulled = res.sync?.pulled ?? 0
          toast.success(
            res.synced
              ? `Signed in online · Synced ${pulled} cloud record${pulled === 1 ? '' : 's'}`
              : 'Signed in online'
          )
        } else {
          toast.info('Signed in offline — changes will sync when reconnected')
        }
        navigate('/', { replace: true })
        return
      }

      const msg = res?.error || 'Incorrect email or password.'
      setError(msg)
      toast.error(msg)
    } catch (err) {
      console.error(err)
      setError('Something went wrong. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden bg-gradient-to-br from-[#021E35] via-[#032C4C] to-[#08416E] p-4">
      <div className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-accent/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-accent/10 blur-3xl" />

      <div className="relative w-full max-w-md rounded-2xl border border-white/15 bg-white p-8 shadow-[0_24px_64px_rgba(0,0,0,0.35)]">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/[0.06] p-2.5 ring-1 ring-primary/10">
            <img src={Logo} alt="MLD Logistics" className="h-full w-full object-contain" />
          </div>
          <h2 className="mt-4 text-2xl font-bold tracking-tight text-primary">
            Sign in to MLD Logistics
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Use your MLD Logistics admin account to access and sync your data
          </p>

          <div className="mt-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold ${
                isOnline
                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80'
                  : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80'
              }`}
            >
              {isOnline ? <Cloud className="size-3.5" /> : <CloudOff className="size-3.5" />}
              {isOnline ? 'Online · Cloud Connected' : 'Offline Mode'}
            </span>
          </div>
        </div>

        <form className="space-y-4" onSubmit={onSubmit}>
          <div className="space-y-1.5">
            <Label htmlFor="email">Admin Email</Label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
              <Input
                type="email"
                id="email"
                name="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@mldlogistics.com"
                className="pl-9"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
              <Input
                type={showPassword ? 'text' : 'password'}
                id="password"
                name="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="pl-9 pr-10"
                required
              />
              <button
                type="button"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-primary"
                onClick={() => setShowPassword((prev) => !prev)}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          <Button type="submit" disabled={loading} className="mt-2 h-10 w-full font-semibold">
            {loading ? 'Signing in & syncing…' : 'Sign In'}
          </Button>
        </form>

        <p className="mt-5 text-center text-[11px] text-muted-foreground">
          Works online and offline — sign in online once to cache credentials and sync data across
          devices.
        </p>
      </div>
    </div>
  )
}

export default Login
