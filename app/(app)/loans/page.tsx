'use client'

import { FormEvent, useCallback, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useApp } from '@/components/AppShell'
import { can } from '@/lib/roles'
import { errMsg, fmtDate, money, pretty } from '@/lib/format'

export default function LoansPage() {
  const { profile, t } = useApp()
  const empId = profile.employee_id
  const approver = can(profile.role, ['hr_admin', 'director'])
  const [rows, setRows] = useState<any[]>([])
  const [rules, setRules] = useState({ loan_max_percent: '30', loan_months: '3' })
  const [limit, setLimit] = useState<number | null>(null)
  const [f, setF] = useState({ amount: '', reason: '' })
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const sb = createClient()
    const [l, o, m] = await Promise.all([
      sb.from('loans').select('*, employees(first_name,last_name)').order('created_at', { ascending: false }),
      sb.from('organizations').select('loan_max_percent,loan_months').eq('id', profile.organization_id).maybeSingle(),
      sb.rpc('loan_limit'),
    ])
    if (l.error) setError(errMsg(l.error))
    setRows(l.data ?? [])
    if (o.data) setRules({ loan_max_percent: String(o.data.loan_max_percent), loan_months: String(o.data.loan_months) })
    setLimit(m.data ?? null)
  }, [profile.organization_id])
  useEffect(() => { load() }, [load])

  async function call(name: string, args: object) {
    setError('')
    const { error } = await createClient().rpc(name, args)
    if (error) setError(errMsg(error))
    load()
    return !error
  }
  async function request(e: FormEvent) {
    e.preventDefault()
    if (await call('request_loan', { p_amount: Number(f.amount), p_reason: f.reason })) setF({ amount: '', reason: '' })
  }
  function saveRules(e: FormEvent) {
    e.preventDefault()
    call('set_loan_rules', { p_percent: Number(rules.loan_max_percent), p_months: Number(rules.loan_months) })
  }

  return (
    <div className="module-page">
      <div className="page-head"><div><h1>{t('Loans and advances')}</h1>
        <p className="muted">{t('Approved by both HR and the Director. Repaid from salary.')} {t('Repayment months')}: {rules.loan_months}</p></div></div>
      {error && <p className="error msg">{error}</p>}

      {empId && <form className="form-grid" onSubmit={request}>
        <label>{t('Amount (TZS)')}<input type="number" required min="1" max={limit ?? undefined} value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} /></label>
        <label>{t('Reason')}<input value={f.reason} onChange={e => setF({ ...f, reason: e.target.value })} /></label>
        <div className="actions"><button className="primary" disabled={!limit}>{t('Request loan')}</button>
          <span className="muted">{limit ? `${t('Maximum')}: ${money(limit, 'TZS')}` : t('No salary recorded yet.')}</span></div>
      </form>}

      <div className="panel"><h2>{t('Requests')}</h2>
        {rows.length === 0 ? <p className="empty">{t('No loans yet.')}</p> : (
          <table><thead><tr><th>{t('Employee')}</th><th>{t('Date')}</th><th className="num">{t('Amount (TZS)')}</th><th className="num">{t('Repaid')}</th><th>{t('Status')}</th><th /></tr></thead><tbody>
            {rows.map(r => {
              const mineAlready = profile.role === 'hr_admin' ? r.hr_approved_by : r.director_approved_by
              return <tr key={r.id}><td>{r.employees?.first_name} {r.employees?.last_name}<div className="muted">{r.reason}</div></td>
                <td>{fmtDate(r.created_at.slice(0, 10))}</td><td className="num">{money(r.amount, '')}</td><td className="num">{money(r.paid, '')}</td>
                <td>{pretty(r.status)}{r.status === 'pending' && <div className="muted">HR {r.hr_approved_by ? '✓' : '…'} · Director {r.director_approved_by ? '✓' : '…'}</div>}</td>
                <td>{r.status === 'pending' && approver && r.employee_id !== empId && <>
                    {!mineAlready && <button className="mini" onClick={() => call('decide_loan', { p_loan: r.id, p_approve: true })}>{t('Approve')}</button>}
                    <button className="mini danger" onClick={() => call('decide_loan', { p_loan: r.id, p_approve: false })}>{t('Reject')}</button></>}
                  {r.status === 'pending' && r.employee_id === empId && <button className="mini danger" onClick={() => call('cancel_loan', { p_loan: r.id })}>{t('Cancel')}</button>}</td></tr>
            })}
          </tbody></table>)}
      </div>

      {approver && <form className="form-grid" onSubmit={saveRules}>
        <label>{t('Maximum (% of basic salary)')}<input type="number" required min="1" max="100" value={rules.loan_max_percent} onChange={e => setRules({ ...rules, loan_max_percent: e.target.value })} /></label>
        <label>{t('Repayment months')}<input type="number" required min="1" max="36" value={rules.loan_months} onChange={e => setRules({ ...rules, loan_months: e.target.value })} /></label>
        <div className="actions"><button className="primary">{t('Save')}</button></div>
      </form>}
    </div>
  )
}
