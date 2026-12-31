'use client'

import { FormEvent, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { LogoFull } from '@/components/Logo'

export default function MfaPage() {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const sb = createClient()
    const { data, error: listError } = await sb.auth.mfa.listFactors()
    const factor = data?.totp[0]
    const result = factor ? await sb.auth.mfa.challengeAndVerify({ factorId: factor.id, code }) : null
    const failed = listError || result?.error
    if (failed || !factor) {
      setError(failed?.message ?? 'No authenticator found. Sign out and sign in again.')
      setBusy(false)
      return
    }
    const reset = new URLSearchParams(window.location.search).get('next') === 'reset'
    window.location.href = reset ? '/reset-password' : '/'
  }

  async function signOut() {
    await createClient().auth.signOut()
    window.location.href = '/login'
  }

  return (
    <main className="login-shell">
      <section className="login-card">
        <LogoFull width={190} />
        <h1 style={{ textAlign: 'center' }}>Authenticator code</h1>
        <form onSubmit={submit}>
          <label>6-digit code<input value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} inputMode="numeric" autoComplete="one-time-code" maxLength={6} required /></label>
          {error && <p className="error">{error}</p>}
          <button className="primary" disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Verify'}</button>
        </form>
        <p style={{ marginTop: 16 }}><button className="mini" onClick={signOut}>Sign out</button></p>
      </section>
    </main>
  )
}
