'use client'

import { FormEvent, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useApp } from '@/components/AppShell'
import { can } from '@/lib/roles'

// Shrinks the picture and keeps PNG transparency
async function toPng(file: File) {
  const img = await createImageBitmap(file)
  const scale = Math.min(1, 400 / img.width, 200 / img.height)
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL('image/png')
}

export default function StaffCodePage() {
  const { profile } = useApp()
  const [code, setCode] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    createClient().from('employees').select('employee_no').eq('id', profile.employee_id).maybeSingle()
      .then(({ data }) => setCode(data?.employee_no ?? ''))
  }, [profile.employee_id])

  const isHr = can(profile.role, ['hr_admin'])
  const [sig, setSig] = useState('')
  useEffect(() => {
    createClient().from('signatures').select('image').eq('employee_id', profile.employee_id).maybeSingle()
      .then(({ data }) => setSig(data?.image ?? ''))
  }, [profile.employee_id])

  const [people, setPeople] = useState<any[]>([])
  const [picked, setPicked] = useState('')
  const [pickedCode, setPickedCode] = useState('')
  const loadPeople = () => createClient().from('employees').select('id,first_name,last_name,employee_no').order('first_name')
    .then(({ data }) => setPeople(data ?? []))
  useEffect(() => { if (isHr) loadPeople() }, [isHr])

  function pick(id: string) {
    setPicked(id); setMsg(null)
    setPickedCode(people.find(p => p.id === id)?.employee_no ?? '')
  }
  async function saveFor(e: FormEvent) {
    e.preventDefault(); setMsg(null)
    const { data, error } = await createClient().rpc('hr_set_staff_code', { p_employee: picked, p_code: pickedCode })
    if (error) return setMsg({ ok: false, text: error.message })
    setPickedCode(data); loadPeople()
    if (picked === profile.employee_id) setCode(data)
    setMsg({ ok: true, text: 'Staff code saved.' })
  }

  async function upload(files: File[], byFileName: boolean, target = profile.employee_id) {
    setMsg(null)
    const sb = createClient(), done: string[] = [], failed: string[] = []
    for (const file of files) {
      try {
        let id = target
        if (byFileName) {
          const staffCode = file.name.replace(/\.[^.]+$/, '').trim().toUpperCase()
          const { data } = await sb.from('employees').select('id').eq('employee_no', staffCode).maybeSingle()
          if (!data) { failed.push(`${file.name} (no such staff code)`); continue }
          id = data.id
        }
        const image = await toPng(file)
        const { error } = await sb.from('signatures').upsert({ employee_id: id, image, updated_at: new Date().toISOString() })
        if (error) { failed.push(`${file.name} (${error.message})`); continue }
        if (id === profile.employee_id) setSig(image)
        done.push(file.name)
      } catch { failed.push(`${file.name} (not a readable picture)`) }
    }
    setMsg(failed.length ? { ok: false, text: `Saved ${done.length}. Failed: ${failed.join(', ')}` } : { ok: true, text: `Signature saved (${done.length}).` })
  }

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
      {profile.employee_id && <>
      <form className="panel" onSubmit={save} style={{ display: 'grid', gap: 10 }}>
        <label>My staff code<input value={code} onChange={e => setCode(e.target.value.toUpperCase())} required /></label>
        <div><button className="primary">Save</button></div>
      </form>
      <div className="panel" style={{ display: 'grid', gap: 10, marginTop: 18 }}>
        <h2>My signature</h2>
        {sig ? <img src={sig} alt="My signature" style={{ maxWidth: 240 }} /> : <p className="muted">No signature yet.</p>}
        <label>Upload picture (PNG)<input type="file" accept="image/png" onChange={e => { upload(Array.from(e.target.files ?? []), false); e.target.value = '' }} /></label>
      </div>
      </>}
      {isHr && (
        <form className="panel" onSubmit={saveFor} style={{ display: 'grid', gap: 10, marginTop: 18 }}>
          <h2>HR: staff code and signature for an employee</h2>
          <label>Employee<select value={picked} onChange={e => pick(e.target.value)} required>
            <option value="">Choose…</option>
            {people.map(p => <option key={p.id} value={p.id}>{p.first_name} {p.last_name} ({p.employee_no})</option>)}
          </select></label>
          <label>Staff code<input value={pickedCode} onChange={e => setPickedCode(e.target.value.toUpperCase())} required /></label>
          <div><button className="primary" disabled={!picked}>Save staff code</button></div>
          <label>Signature (PNG)<input type="file" accept="image/png" disabled={!picked} onChange={e => { upload(Array.from(e.target.files ?? []), false, picked); e.target.value = '' }} /></label>
          <label>Or upload many, each file named by staff code (TV-CEO-001.png)<input type="file" accept="image/png" multiple onChange={e => { upload(Array.from(e.target.files ?? []), true); e.target.value = '' }} /></label>
        </form>
      )}
    </div>
  )
}
