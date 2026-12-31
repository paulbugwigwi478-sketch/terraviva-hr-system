'use client'

import { useCallback, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'

type Setup = { id: string; totp: { qr_code: string; secret: string } }

export default function SecurityPage() {
  const [factorId, setFactorId] = useState<string | null | undefined>(undefined)
  const [setup, setSetup] = useState<Setup | null>(null)
  const [code, setCode] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const { data, error } = await createClient().auth.mfa.listFactors()
    if (error) setMessage(error.message)
    else setFactorId(data.totp[0]?.id ?? null)
  }, [])
  useEffect(() => { load() }, [load])

  async function run(task: () => Promise<void>) {
    setBusy(true)
    setMessage('')
    try { await task() } catch (e) { setMessage(e instanceof Error ? e.message : 'Something went wrong') }
    setBusy(false)
  }

  const start = () => run(async () => {
    const sb = createClient()
    const { data: list, error: listError } = await sb.auth.mfa.listFactors()
    if (listError) throw listError
    // Remove half-finished setups so a new one can be created
    for (const f of list.all.filter(f => f.status !== 'verified')) await sb.auth.mfa.unenroll({ factorId: f.id })
    const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Terraviva HR' })
    if (error) throw error
    setSetup(data)
    setCode('')
  })

  const confirm = () => run(async () => {
    const { error } = await createClient().auth.mfa.challengeAndVerify({ factorId: setup!.id, code })
    if (error) throw error
    setSetup(null)
    await load()
    setMessage('Authenticator is now on.')
  })

  const disable = () => run(async () => {
    if (!window.confirm('Turn off authenticator protection?')) return
    const sb = createClient()
    const { error } = await sb.auth.mfa.unenroll({ factorId: factorId! })
    if (error) throw error
    await sb.auth.refreshSession()
    await load()
    setMessage('Authenticator is now off.')
  })

  return (
    <section style={{ maxWidth: 420 }}>
      <h1>Authenticator (optional)</h1>
      {factorId === undefined ? <p className="muted">Loading…</p> : factorId ? (
        <>
          <p>Status: <strong>ON</strong></p>
          <button className="mini" disabled={busy} onClick={disable}>Turn off</button>
        </>
      ) : setup ? (
        <>
          <p>Scan with Google Authenticator or Microsoft Authenticator, then enter the code.</p>
          <img src={setup.totp.qr_code} alt="Authenticator QR code" width={180} height={180} style={{ background: '#fff' }} />
          <p className="muted">Cannot scan? Key: <code style={{ wordBreak: 'break-all' }}>{setup.totp.secret}</code></p>
          <label>6-digit code<input value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} inputMode="numeric" autoComplete="one-time-code" maxLength={6} /></label>
          <button className="primary" disabled={busy || code.length !== 6} onClick={confirm}>Confirm</button>{' '}
          <button className="mini" onClick={() => setSetup(null)}>Cancel</button>
        </>
      ) : (
        <button className="primary" disabled={busy} onClick={start}>Set up authenticator</button>
      )}
      {message && <p className="muted" role="status">{message}</p>}
    </section>
  )
}
