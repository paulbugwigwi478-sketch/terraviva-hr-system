import { money } from '@/lib/format'
import { createClient } from '@/lib/supabase'
import { LOGO_MARK } from '@/lib/logos'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const monthName = (m: number) => MONTHS[m - 1] ?? String(m)

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string))

/** Opens a clean payslip in a new window and starts printing (the browser can also save it as PDF). */
export async function printPayslip(line: any, orgName: string) {
  // Open the window before any await, otherwise the browser blocks it as a pop-up
  const w = window.open('', '_blank')
  if (!w) { window.alert('Please allow pop-ups for this site to print the payslip.'); return }
  const { data: sig, error } = await createClient().rpc('payslip_signatures', { p_line: line.id })
  if (error) window.alert('Signatures could not be loaded: ' + error.message)
  const signBox = (lines: string[], image?: string) => `<div>${image ? `<img src="${esc(image)}" alt="">` : ''}<p>${lines.filter(Boolean).map(esc).join('<br>')}</p></div>`
  const items: any[] = Array.isArray(line.details) ? line.details : []
  const allowances = items.filter(i => i.kind === 'allowance')
  const deductions = items.filter(i => i.kind === 'deduction')
  const cur = line.currency_code || 'TZS'
  const row = (label: string, amount: number, bold = false) =>
    `<tr${bold ? ' class="b"' : ''}><td>${esc(label)}</td><td class="n">${money(amount, '')}</td></tr>`

  // Basic salary, with the part-month and unpaid-leave adjustments spelled out when they apply
  const unpaidDed = Number(line.unpaid_leave_deduction ?? 0)
  const fullBasic = Number(line.basic_full_month ?? 0)
  const proratedBasic = Number(line.basic_salary) + unpaidDed
  const partMonth = fullBasic > 0 && Number(line.days_paid) < Number(line.days_in_month)
  let basicRows = ''
  if (fullBasic > 0 && (partMonth || unpaidDed > 0)) {
    basicRows += row('Monthly basic salary', fullBasic)
    if (partMonth) basicRows += row(`Part-month adjustment (${line.days_paid} of ${line.days_in_month} days)`, proratedBasic - fullBasic)
    if (unpaidDed > 0) basicRows += row(`Unpaid leave (${line.unpaid_leave_days} working days)`, -unpaidDed)
    basicRows += row('Basic salary payable', Number(line.basic_salary))
  } else {
    basicRows = row('Basic salary', line.basic_salary)
  }
  const fxNote = line.salary_currency === 'USD'
    ? `<p class="muted">Salary of USD ${money(line.salary_original, '')} converted at TZS ${money(line.fx_rate, '')} per USD.</p>` : ''
  const totalDeductions = Number(line.nssf_employee) + Number(line.paye) + Number(line.nhif_employee || 0) + Number(line.other_deductions || 0)
  const period = `${monthName(line.period_month)} ${line.period_year}`
  const info = (label: string, value: unknown) => `<div><span>${label}</span><strong>${esc(value || '-')}</strong></div>`

  // @page margin 0 leaves no room for the browser's own date, title, address and page number
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Payslip ${esc(line.employee_name)} ${period}</title>
<style>
 @page{size:A4;margin:0}
 *{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
 body{font-family:Arial,Helvetica,sans-serif;color:#102a2b;margin:0 auto;padding:16mm;width:210mm;max-width:100%;font-size:13px}
 header{text-align:center;border-bottom:3px solid #087f82;padding-bottom:14px}
 header img{width:84px;height:84px;object-fit:contain;display:block;margin:0 auto 6px}
 h1{margin:0;font-size:22px;color:#087f82;letter-spacing:.08em}
 .sub{margin-top:4px;font-size:14px}
 .info{display:grid;grid-template-columns:1fr 1fr;gap:10px 28px;background:#f2f8f7;padding:14px 16px;margin:18px 0;border-radius:6px}
 .info span{display:block;color:#5d7478;font-size:11px;margin-bottom:2px}
 table{width:100%;border-collapse:collapse;margin-top:16px}
 th{background:#087f82;color:#fff;text-align:left;padding:8px 10px}
 td{padding:7px 10px;border-bottom:1px solid #e3eaea}
 .n{text-align:right;white-space:nowrap}
 .b td{font-weight:700;background:#f2f8f7}
 .net{display:flex;justify-content:space-between;margin-top:20px;padding:14px 16px;border:2px solid #087f82;border-radius:6px;font-size:18px;font-weight:700}
 .muted{color:#5d7478;font-size:11px}
 .sign{display:flex;justify-content:space-between;gap:110px;margin-top:64px}
 .sign div{flex:1;display:flex;flex-direction:column;justify-content:flex-start;text-align:center;font-size:12px;line-height:1.5}
 .sign img{height:64px;max-width:180px;object-fit:contain;margin:0 auto}
 .sign div:not(:has(img))::before{content:'';height:64px}
 .sign p{margin:0;border-top:1px solid #102a2b;padding-top:6px}
 footer{text-align:center;margin-top:32px}
</style></head><body>
<header><img src="${LOGO_MARK}" alt="Logo"><h1>${esc(orgName.toUpperCase())}</h1><div class="sub">Payslip for ${period}</div></header>
<div class="info">
${info('Employee name', line.employee_name)}${info('Employee number', line.employee_no)}
${info('Position', line.position)}${info('Department', line.department)}
${info('Pay period', period)}${info('Currency', cur)}
</div>
<table><tr><th>Earnings</th><th class="n">Amount (${esc(cur)})</th></tr>
${basicRows}
${allowances.map(a => row(a.name + (a.taxable ? '' : ' (not taxed)'), a.amount)).join('')}
${row('Gross pay', line.gross_pay, true)}</table>
${fxNote}
<table><tr><th>Deductions</th><th class="n">Amount (${esc(cur)})</th></tr>
${row('NSSF (employee)', line.nssf_employee)}
${row('PAYE (income tax)', line.paye)}
${Number(line.nhif_employee) > 0 ? row('NHIF (employee)', line.nhif_employee) : ''}
${deductions.map(d => row(d.name, d.amount)).join('')}
${row('Total deductions', totalDeductions, true)}</table>
<div class="net"><span>NET PAY</span><span>${money(line.net_pay, cur)}</span></div>
<div class="sign">${signBox([`Prepared by: ${sig?.preparer_name ?? ''}`, sig?.preparer_title], sig?.preparer)}${signBox([line.employee_name, line.position || 'Employee'], sig?.employee)}</div>
<footer class="muted">Confidential. Generated by the Terraviva HR System.</footer>
<script>window.onload=function(){window.print()}</script></body></html>`

  w.document.open(); w.document.write(html); w.document.close()
}
