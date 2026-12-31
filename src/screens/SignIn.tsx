import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { APP_NAME } from '../lib/version'

export function SignIn() {
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      if (mode === 'in') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (error) setError(error.message)
      } else {
        if (password.length < 8) {
          setError('Use at least 8 characters for the password.')
          return
        }
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: name.trim() } },
        })
        if (error) setError(error.message)
        else if (!data.session) setNotice('Account created. Check that email inbox to confirm it, then sign in.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="app">
      <div className="screen">
        <div className="screen-inner">
          <div className="brand">
            <div className="brand-mark">KNT</div>
            <div className="brand-name">{APP_NAME}</div>
          </div>

          <form onSubmit={submit}>
            <div className="group">
              {mode === 'up' && (
                <label className="field">
                  <div className="field-label">Full name</div>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                    placeholder="Your name"
                    required
                  />
                </label>
              )}
              <label className="field">
                <div className="field-label">Email</div>
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  autoCapitalize="none"
                  placeholder="you@example.com"
                  required
                />
              </label>
              <label className="field">
                <div className="field-label">Password</div>
                <input
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  type="password"
                  autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
                  placeholder={mode === 'up' ? 'At least 8 characters' : ''}
                  required
                />
              </label>
            </div>

            {error && <div className="form-error">{error}</div>}
            {notice && <div className="hint">{notice}</div>}

            <div style={{ padding: '18px 0 0' }}>
              <button className="btn primary" type="submit" disabled={busy}>
                {busy ? 'Working…' : mode === 'in' ? 'Sign in' : 'Create account'}
              </button>
            </div>
          </form>

          <div style={{ padding: '14px 0 0' }}>
            <button
              className="btn ghost"
              onClick={() => {
                setMode(mode === 'in' ? 'up' : 'in')
                setError(null)
                setNotice(null)
              }}
            >
              {mode === 'in' ? 'Need an account?' : 'Already have an account?'}
            </button>
          </div>

          <p className="hint" style={{ textAlign: 'center' }}>
            Accounts are for KNT Industries members. The first account created becomes the owner account.
          </p>
        </div>
      </div>
    </div>
  )
}
