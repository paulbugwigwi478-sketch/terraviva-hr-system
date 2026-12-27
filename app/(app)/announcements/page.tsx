'use client'

import { FormEvent, useCallback, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useApp } from '@/components/AppShell'
import { can } from '@/lib/roles'
import { errMsg, fmtDate } from '@/lib/format'

export default function AnnouncementsPage() {
  const { profile } = useApp()
  const canPost = can(profile.role, ['hr_admin', 'director'])
  const [rows, setRows] = useState<any[] | null>(null)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const { data, error } = await createClient().from('announcements').select('*').order('created_at', { ascending: false }).limit(50)
    if (error) setError(errMsg(error))
    setRows(data ?? [])
  }, [])
  useEffect(() => { load() }, [load])

  async function post(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError('')
    const { error } = await createClient().from('announcements').insert({ title: title.trim(), body: body.trim() })
    setBusy(false)
    if (error) return setError(errMsg(error))
    setTitle(''); setBody(''); load()
  }
  async function remove(id: string) {
    if (!window.confirm('Delete this announcement?')) return
    const { error } = await createClient().from('announcements').delete().eq('id', id)
    if (error) return setError(errMsg(error))
    load()
  }

  return (
    <div className="module-page">
      <div className="page-head"><div><h1>Announcements</h1><p className="muted">Messages to all staff.</p></div></div>
      {error && <p className="error msg">{error}</p>}
      {canPost && (
        <form className="panel" onSubmit={post} style={{ display: 'grid', gap: 10, marginBottom: 18 }}>
          <label>Title<input value={title} onChange={e => setTitle(e.target.value)} required maxLength={200} /></label>
          <label>Message<textarea value={body} onChange={e => setBody(e.target.value)} required maxLength={5000} rows={5} /></label>
          <div><button className="primary" disabled={busy}>{busy ? 'Sending…' : 'Send to all staff'}</button></div>
        </form>
      )}
      {rows === null ? <p className="empty">Loading…</p> : rows.length === 0 ? <p className="empty">No announcements yet.</p> : rows.map(a => (
        <div className="panel" key={a.id} style={{ marginBottom: 12 }}>
          <h2 style={{ marginBottom: 4 }}>{a.title}</h2>
          <p className="muted">{fmtDate(a.created_at.slice(0, 10))}</p>
          <p style={{ whiteSpace: 'pre-wrap' }}>{a.body}</p>
          {canPost && <button className="mini" onClick={() => remove(a.id)}>Delete</button>}
        </div>
      ))}
    </div>
  )
}
