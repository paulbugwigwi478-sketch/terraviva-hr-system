'use client'

import { FormEvent, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useApp } from '@/components/AppShell'

export default function StaffCodePage() {
  const { profile } = useApp()
  const [code, setCode] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    createClient().from('employees').select('employee_no').eq('id', profile.employee_id).maybeSingle()
      .then(({ data }) => setCode(data?.employee_no ?? ''))
  }, [profile.employee_id])

  async function save(e: FormEvent) {
    e.preventDefault(); setMsg(null)
    const { data, error } = await createClient().rpc('set_my_staff_code', { p_code: code })
    if (error) return setMsg({ ok: false, text: error.message })
    setCode(data); setMsg({ ok: true, text: 'Staff code saved.' })
  }

  return (
    <div className="module-page">
      <div className="page-head"><div><h1>Staff code</h1><p className="muted">Format: TV-XXX-000, for example TV-PGM-007.</p></div></div>
      {msg && <p className={`${msg.ok ? 'success' : 'error'} msg`}>{msg.text}</p>}
      <form className="panel" onSubmit={save} style={{ display: 'grid', gap: 10 }}>
        <label>My staff code<input value={code} onChange={e => setCode(e.target.value.toUpperCase())} required /></label>
        <div><button className="primary">Save</button></div>
      </form>
    </div>
  )
}
