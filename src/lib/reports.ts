import { supabase } from './supabase'

export type CsvRow = Record<string, string | number | null>

export function toCsv(rows: CsvRow[]): string {
  if (!rows.length) return ''
  const headers = Object.keys(rows[0])
  const escape = (v: string | number | null) => {
    const s = v === null || v === undefined ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return [headers.join(','), ...rows.map((r) => headers.map((h) => escape(r[h])).join(','))].join('\n')
}

export function downloadCsv(filename: string, rows: CsvRow[]): void {
  const csv = toCsv(rows)
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

const dollars = (cents: number | string | null) => ((Number(cents ?? 0)) / 100).toFixed(2)

async function selectAll(table: string, columns = '*') {
  const { data, error } = await supabase.from(table).select(columns)
  if (error) throw new Error(error.message)
  return data as unknown as Record<string, unknown>[]
}

export const reports = {
  async rentByWeek(): Promise<CsvRow[]> {
    const [obligations, people] = await Promise.all([selectAll('v_rent_obligations'), selectAll('rent_people')])
    return obligations
      .sort((a, b) => String(a.week_start).localeCompare(String(b.week_start)))
      .map((o) => ({
        week_start: String(o.week_start),
        person: String(people.find((p) => p.id === o.person_id)?.full_name ?? ''),
        rate: dollars(o.rate_cents as number),
        due: dollars(o.amount_due_cents as number),
        paid: dollars(o.paid_cents as number),
        remaining: dollars(o.remaining_cents as number),
        status: String(o.status),
      }))
  },

  async outstandingBalances(): Promise<CsvRow[]> {
    const rows = await selectAll('v_rent_person_summary')
    return rows.map((r) => ({
      person: String(r.full_name),
      billed: dollars(r.billed_cents as number),
      paid: dollars(r.paid_cents as number),
      outstanding: dollars(r.outstanding_cents as number),
      credit: dollars(r.credit_cents as number),
    }))
  },

  async incomeAndExpenses(): Promise<CsvRow[]> {
    const [txns, cats] = await Promise.all([selectAll('transactions'), selectAll('expense_categories')])
    return txns
      .filter((t) => !t.archived)
      .map((t) => ({
        date: String(t.occurred_on),
        description: String(t.description),
        direction: String(t.direction),
        amount: dollars(t.amount_cents as number),
        category: String(cats.find((c) => c.id === t.category_id)?.name ?? ''),
        supplier: String(t.supplier ?? ''),
        reconciled: t.reconciled ? 'yes' : 'no',
      }))
  },

  async cashFlow(): Promise<CsvRow[]> {
    const txns = (await selectAll('transactions')).filter((t) => !t.archived)
    const byWeek = new Map<string, { in: number; out: number }>()
    for (const t of txns) {
      const d = new Date(String(t.occurred_on))
      const day = (d.getDay() + 6) % 7
      d.setDate(d.getDate() - day)
      const key = d.toISOString().slice(0, 10)
      const entry = byWeek.get(key) ?? { in: 0, out: 0 }
      if (t.direction === 'in') entry.in += Number(t.amount_cents)
      else entry.out += Number(t.amount_cents)
      byWeek.set(key, entry)
    }
    return Array.from(byWeek.entries())
      .sort()
      .map(([week, v]) => ({ week_start: week, money_in: dollars(v.in), money_out: dollars(v.out), net: dollars(v.in - v.out) }))
  },

  async storageRevenue(): Promise<CsvRow[]> {
    const rows = await selectAll('v_storage_ledger')
    return rows.map((r) => ({
      customer: String(r.customer_name),
      vehicle: String(r.nickname ?? [r.make, r.model].filter(Boolean).join(' ') ?? ''),
      area: String(r.area_name ?? ''),
      weekly_rate: dollars(r.rate_cents as number),
      start_date: String(r.start_date),
      active: r.active ? 'yes' : 'no',
    }))
  },

  async outstandingReimbursements(): Promise<CsvRow[]> {
    const [rows, people] = await Promise.all([selectAll('reimbursements'), selectAll('profiles')])
    return rows
      .filter((r) => Number(r.reimbursed_cents) < Number(r.amount_cents))
      .map((r) => ({
        member: String(people.find((p) => p.id === r.member_id)?.full_name ?? ''),
        description: String(r.description),
        amount: dollars(r.amount_cents as number),
        reimbursed: dollars(r.reimbursed_cents as number),
        status: String(r.status),
        paid_on: String(r.paid_on),
      }))
  },

  async equipment(): Promise<CsvRow[]> {
    const rows = await selectAll('equipment')
    return rows.map((e) => ({
      name: String(e.name),
      purchase: dollars(e.purchase_cents as number),
      extras: dollars(e.extra_costs_cents as number),
      total: dollars(Number(e.purchase_cents) + Number(e.extra_costs_cents)),
      supplier: String(e.supplier ?? ''),
      serial: String(e.serial ?? ''),
      purchased_on: String(e.purchased_on ?? ''),
    }))
  },

  async vehicleCosts(): Promise<CsvRow[]> {
    const [projects, vehicles] = await Promise.all([selectAll('projects'), selectAll('vehicles')])
    return projects.map((p) => ({
      project: String(p.name),
      vehicle: String(vehicles.find((v) => v.id === p.vehicle_id)?.nickname ?? ''),
      status: String(p.status),
      budget: dollars(p.budget_cents as number),
      start_date: String(p.start_date ?? ''),
      target_date: String(p.target_date ?? ''),
    }))
  },

  async merchSales(): Promise<CsvRow[]> {
    const rows = await selectAll('v_order_totals')
    return rows.map((o) => ({
      customer: String(o.customer_name),
      status: String(o.status),
      delivery: String(o.delivery_method),
      units: Number(o.units),
      total: dollars(o.total_cents as number),
      placed_on: String(o.placed_on),
    }))
  },

  async merchProfitability(): Promise<CsvRow[]> {
    const rows = await selectAll('v_merch_financials')
    const f = rows[0] ?? {}
    return [
      {
        revenue: dollars(f.revenue_cents as number),
        units: Number(f.units ?? 0),
        cogs: dollars(f.cogs_cents as number),
        spend: dollars(f.spend_cents as number),
        gross_profit: dollars(f.gross_profit_cents as number),
        net_profit: dollars(f.net_profit_cents as number),
        profit_per_unit: dollars(f.profit_per_unit_cents as number),
        break_even_units: Number(f.break_even_units ?? 0),
        stock_value: dollars(f.stock_value_cents as number),
      },
    ]
  },

  async inventory(): Promise<CsvRow[]> {
    const rows = await selectAll('v_product_stock')
    return rows.map((p) => ({
      product: String(p.name),
      price: dollars(p.price_cents as number),
      stock: Number(p.stock),
      reserved: Number(p.reserved),
      available: Number(p.available),
      stock_value: dollars(p.stock_value_cents as number),
    }))
  },

  async memberContributions(): Promise<CsvRow[]> {
    const [summary, reimbursements] = await Promise.all([selectAll('v_rent_person_summary'), selectAll('reimbursements')])
    return summary.map((s) => ({
      person: String(s.full_name),
      rent_paid: dollars(s.paid_cents as number),
      rent_outstanding: dollars(s.outstanding_cents as number),
      reimbursements: dollars(
        reimbursements
          .filter((r) => String(r.member_id) === String(s.person_id))
          .reduce((sum, r) => sum + Number(r.amount_cents), 0),
      ),
    }))
  },
}

export type ReportKey = keyof typeof reports

export const reportLabels: { key: ReportKey; label: string; file: string }[] = [
  { key: 'rentByWeek', label: 'Weekly rent by week and person', file: 'rent-by-week.csv' },
  { key: 'outstandingBalances', label: 'Outstanding rent balances', file: 'rent-outstanding.csv' },
  { key: 'incomeAndExpenses', label: 'Income and expenses', file: 'income-and-expenses.csv' },
  { key: 'cashFlow', label: 'Cash flow by week', file: 'cash-flow.csv' },
  { key: 'storageRevenue', label: 'Storage revenue', file: 'storage.csv' },
  { key: 'outstandingReimbursements', label: 'Outstanding reimbursements', file: 'reimbursements.csv' },
  { key: 'equipment', label: 'Equipment expenditure', file: 'equipment.csv' },
  { key: 'vehicleCosts', label: 'Vehicle project costs', file: 'vehicle-costs.csv' },
  { key: 'merchSales', label: 'Merchandise sales', file: 'merch-sales.csv' },
  { key: 'merchProfitability', label: 'Merchandise profitability', file: 'merch-profitability.csv' },
  { key: 'inventory', label: 'Inventory', file: 'inventory.csv' },
  { key: 'memberContributions', label: 'Member contributions', file: 'member-contributions.csv' },
]
