'use client'

import { FormEvent, useCallback, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useApp } from '@/components/AppShell'
import { can } from '@/lib/roles'
import { errMsg, fmtDate, todayIso } from '@/lib/format'

export default function TimesheetsPage() {
  const { profile, t } = useApp()
  const empId = profile.employee_id
  const canManage = can(profile.role, ['hr_admin', 'director'])
  const seesAll = canManage || profile.role === 'auditor'
  const [month, setMonth] = useState(todayIso().slice(0, 7))
  const [projects, setProjects] = useState<any[]>([])
  const [rows, setRows] = useState<any[]>([])
  const [f, setF] = useState({ project: '', date: todayIso(), hours: '8', note: '' })
  const [prj, setPrj] = useState({ name: '', donor: '' })
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const sb = createClient()
    const [y, m] = month.split('-').map(Number)
    const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
    const [p, r] = await Promise.all([
      sb.from('projects').select('*').order('name'),
      sb.from('timesheets').select('*, projects(name), employees(first_name,last_name,employee_no)')
        .gte('work_date', `${month}-01`).lt('work_date', `${next}-01`).order('work_date'),
    ])
    if (p.error || r.error) setError(errMsg(p.error ?? r.error))
    setProjects(p.data ?? []); setRows(r.data ?? [])
  }, [month])
  useEffect(() => { load() }, [load])

  async function run(action: PromiseLike<{ error: any }>) {
    setError('')
    const { error } = await action
    if (error) setError(error.code === '23505' ? 'This entry already exists.' : errMsg(error))
    else load()
    return !error
  }
  async function add(e: FormEvent) {
    e.preventDefault()
    const ok = await run(createClient().from('timesheets').insert({ employee_id: empId, project_id: f.project, work_date: f.date, hours: Number(f.hours), note: f.note.trim() || null }))
    if (ok) setF({ ...f, note: '' })
  }
  async function addProject(e: FormEvent) {
    e.preventDefault()
    const ok = await run(createClient().from('projects').insert({ name: prj.name.trim(), donor: prj.donor.trim() || null }))
    if (ok) setPrj({ name: '', donor: '' })
  }

  const totals: Record<string, number> = {}
  rows.forEach(r => {
    const key = `${r.projects?.name} — ${r.employees?.first_name} ${r.employees?.last_name} (${r.employees?.employee_no})`
    totals[key] = (totals[key] ?? 0) + Number(r.hours)
  })
  const mine = rows.filter(r => r.employee_id === empId)

  return (
    <div className="module-page">
      <div className="page-head"><div><h1>{t('Timesheets')}</h1><p className="muted">{t('Hours worked on each project.')}</p></div>
        <input type="month" value={month} onChange={e => e.target.value && setMonth(e.target.value)} /></div>
      {error && <p className="error msg">{error}</p>}

      {empId && <>
        <form className="form-grid" onSubmit={add}>
          <label>{t('Project')}<select required value={f.project} onChange={e => setF({ ...f, project: e.target.value })}><option value="">{t('Select…')}</option>
            {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label>{t('Date')}<input type="date" required value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></label>
          <label>{t('Hours')}<input type="number" required min="0.25" max="24" step="0.25" value={f.hours} onChange={e => setF({ ...f, hours: e.target.value })} /></label>
          <label>{t('Work done')}<input value={f.note} maxLength={500} onChange={e => setF({ ...f, note: e.target.value })} /></label>
          <div className="actions"><button className="primary">{t('Save')}</button></div>
        </form>
        <div className="panel"><h2>{t('My entries')}</h2>
          {mine.length === 0 ? <p className="empty">{t('No entries this month.')}</p> : (
            <table><tbody>{mine.map(r => <tr key={r.id}><td>{fmtDate(r.work_date)}</td><td>{r.projects?.name}</td><td>{r.note}</td><td className="num">{r.hours}</td>
              <td><button className="mini danger" onClick={() => run(createClient().from('timesheets').delete().eq('id', r.id))}>{t('Delete')}</button></td></tr>)}</tbody></table>)}
        </div>
      </>}

      {seesAll && <div className="panel"><h2>{t('Hours by project and employee')}</h2>
        {rows.length === 0 ? <p className="empty">{t('No entries this month.')}</p> : (
          <table><tbody>{Object.entries(totals).sort().map(([k, h]) => <tr key={k}><td>{k}</td><td className="num">{h}</td></tr>)}</tbody></table>)}
      </div>}

      {canManage && <form className="form-grid" onSubmit={addProject}>
        <label>{t('New project')}<input required value={prj.name} maxLength={120} onChange={e => setPrj({ ...prj, name: e.target.value })} /></label>
        <label>{t('Donor')}<input value={prj.donor} onChange={e => setPrj({ ...prj, donor: e.target.value })} /></label>
        <div className="actions"><button className="primary">{t('Add project')}</button></div>
      </form>}
    </div>
  )
}
