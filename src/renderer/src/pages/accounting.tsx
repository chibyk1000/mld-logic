import { useEffect, useState } from 'react'
import dayjs from 'dayjs'
import {
  Calendar,
  DollarSign,
  Plus,
  Search,
  TrendingDown,
  TrendingUp
} from 'lucide-react'

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@renderer/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@renderer/components/ui/table'
import { Badge } from '@renderer/components/ui/badge'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@renderer/components/ui/tabs'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@renderer/components/ui/select'
import { MetricCard } from '@renderer/components/MetricCard'
import { IncomeRecordForm } from '@renderer/components/IncomeRecordForm'
import { ExpenseRecordForm } from '@renderer/components/ExpenseRecordForm'

export default function Accounting() {
  const [incomeRecords, setIncomeRecords] = useState<any[]>([])
  const [expenseRecords, setExpenseRecords] = useState<any[]>([])
  const [incomeFormOpen, setIncomeFormOpen] = useState(false)
  const [incomeSearch, setIncomeSearch] = useState('')
  const [incomePage, setIncomePage] = useState(1)
  const [expensePage, setExpensePage] = useState(1)
  const pageSize = 10

  const [expenseFormOpen, setExpenseFormOpen] = useState(false)
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly'>('monthly')
  const [summary, setSummary] = useState<any>(null)

  const fetchData = async () => {
    try {
      const [incomes, expenses, summaryRes] = await Promise.all([
        window.api.getIncomeRecords(period),
        window.api.getExpenseRecords(period),
        window.api.getAccountingSummary(period)
      ])
      setSummary(summaryRes.data)
      setIncomeRecords(incomes.data || [])
      setExpenseRecords(expenses || [])
    } catch (err) {
      console.error('Failed to fetch accounting data:', err)
    }
  }

  useEffect(() => {
    fetchData()
  }, [period])

  const totalIncome = incomeRecords.reduce((sum, record) => sum + (record.paymentReceived || 0), 0)
  const totalCharges = incomeRecords.reduce((sum, record) => sum + (record.amountCharged || 0), 0)
  const totalExpenses = expenseRecords.reduce((sum, record) => sum + (record.amount || 0), 0)
  const profit = totalCharges - totalExpenses
  const totalRemittancePending = incomeRecords
    .filter((record) => record.outstanding)
    .reduce((sum, record) => sum + (Math.abs(record.outstanding) || 0), 0)

  const filteredIncomeRecords = incomeRecords.filter((record) =>
    (record.client || record.vendor || '').toLowerCase().includes(incomeSearch.toLowerCase())
  )

  const totalIncomePages = Math.max(1, Math.ceil(filteredIncomeRecords.length / pageSize))
  const totalExpensePages = Math.max(1, Math.ceil(expenseRecords.length / pageSize))

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-primary">Accounting Module</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Track revenue, operating expenses, and cash-basis financial performance
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Select value={period} onValueChange={(value) => setPeriod(value as any)}>
            <SelectTrigger className="w-36 bg-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="daily">Daily</SelectItem>
              <SelectItem value="weekly">Weekly</SelectItem>
              <SelectItem value="monthly">Monthly</SelectItem>
            </SelectContent>
          </Select>

          <Button onClick={() => setExpenseFormOpen(true)}>
            <Plus className="size-4" />
            Add Expense
          </Button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          title="Total Income"
          value={`₦${totalIncome.toLocaleString()}`}
          icon={TrendingUp}
          variant="success"
        />
        <MetricCard
          title="Total Expenses"
          value={`₦${totalExpenses.toLocaleString()}`}
          icon={TrendingDown}
          variant="destructive"
        />
        <MetricCard
          title="Net Profit"
          value={`₦${profit.toLocaleString()}`}
          icon={DollarSign}
          variant={profit >= 0 ? 'default' : 'destructive'}
        />
        <MetricCard
          title="Remittance Pending"
          value={`₦${totalRemittancePending.toLocaleString()}`}
          icon={Calendar}
          variant="warning"
        />
      </div>

      {/* Tabs */}
      <Tabs defaultValue="income" className="space-y-4">
        <TabsList className="grid w-full max-w-md grid-cols-3 rounded-xl bg-slate-200/70 p-1">
          <TabsTrigger value="income" className="rounded-lg text-xs font-semibold">
            Income Records
          </TabsTrigger>
          <TabsTrigger value="expenses" className="rounded-lg text-xs font-semibold">
            Expenses
          </TabsTrigger>
          <TabsTrigger value="summary" className="rounded-lg text-xs font-semibold">
            P&L Summary
          </TabsTrigger>
        </TabsList>

        {/* Income Tab */}
        <TabsContent value="income">
          <Card>
            <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">Income Ledger</CardTitle>
                <CardDescription>{filteredIncomeRecords.length} income entries</CardDescription>
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
                <Input
                  placeholder="Search by client or vendor..."
                  value={incomeSearch}
                  onChange={(e) => {
                    setIncomeSearch(e.target.value)
                    setIncomePage(1)
                  }}
                  className="pl-9 sm:w-64 bg-slate-50/70"
                />
              </div>
            </CardHeader>

            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Client / Vendor</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead className="text-right">Received</TableHead>
                    <TableHead className="text-right">Service Charge</TableHead>
                    <TableHead className="text-right">Outstanding</TableHead>
                    <TableHead>Date</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredIncomeRecords.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                        No income records found
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredIncomeRecords
                      .slice((incomePage - 1) * pageSize, incomePage * pageSize)
                      .map((record) => (
                        <TableRow key={record.id}>
                          <TableCell className="font-semibold text-primary">
                            {record.client || record.vendor || '—'}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={record.category === 'High Value' ? 'warning' : 'secondary'}
                            >
                              {record.category}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right font-medium text-emerald-700 tabular-nums">
                            {record.paymentReceived
                              ? `₦${Number(record.paymentReceived).toLocaleString()}`
                              : '—'}
                          </TableCell>
                          <TableCell className="text-right font-semibold text-primary tabular-nums">
                            ₦{Number(record.amountCharged || 0).toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right tabular-nums text-slate-600">
                            {record.vendor && record.outstanding
                              ? `₦${Number(record.outstanding).toLocaleString()}`
                              : '—'}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {dayjs(record.date).format('MMM DD, YYYY')}
                          </TableCell>
                        </TableRow>
                      ))
                  )}
                </TableBody>
              </Table>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-muted-foreground">
                <span>
                  Page <strong className="text-primary">{incomePage}</strong> of{' '}
                  <strong className="text-primary">{totalIncomePages}</strong>
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={incomePage === 1}
                    onClick={() => setIncomePage((prev) => prev - 1)}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={incomePage >= totalIncomePages}
                    onClick={() => setIncomePage((prev) => prev + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Expenses Tab */}
        <TabsContent value="expenses">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Expense Records</CardTitle>
                <CardDescription>{expenseRecords.length} logged expenses</CardDescription>
              </div>
              <Button size="sm" onClick={() => setExpenseFormOpen(true)}>
                <Plus className="size-4" />
                Add Expense
              </Button>
            </CardHeader>

            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Type</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Date</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {expenseRecords.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="py-10 text-center text-muted-foreground">
                        No expenses recorded yet
                      </TableCell>
                    </TableRow>
                  ) : (
                    expenseRecords
                      .slice((expensePage - 1) * pageSize, expensePage * pageSize)
                      .map((record) => (
                        <TableRow key={record.id}>
                          <TableCell>
                            <Badge variant="outline" className="text-primary">
                              {record.type}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-slate-700">
                            {record.description || '—'}
                          </TableCell>
                          <TableCell className="text-right font-semibold text-rose-600 tabular-nums">
                            ₦{Number(record.amount || 0).toLocaleString()}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {dayjs(record.date).format('MMM DD, YYYY')}
                          </TableCell>
                        </TableRow>
                      ))
                  )}
                </TableBody>
              </Table>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-muted-foreground">
                <span>
                  Page <strong className="text-primary">{expensePage}</strong> of{' '}
                  <strong className="text-primary">{totalExpensePages}</strong>
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={expensePage === 1}
                    onClick={() => setExpensePage((prev) => prev - 1)}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={expensePage >= totalExpensePages}
                    onClick={() => setExpensePage((prev) => prev + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Financial Summary Tab */}
        <TabsContent value="summary">
          {summary && (
            <div className="grid gap-5 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Income Breakdown</CardTitle>
                  <CardDescription>Cash received by customer segment</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-center justify-between rounded-xl bg-slate-50/90 px-4 py-3">
                    <span className="text-sm text-slate-600">VIP Clients</span>
                    <span className="font-bold text-primary tabular-nums">
                      ₦{Number(summary.incomeBreakdown?.vip?.received || 0).toLocaleString()}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-slate-50/90 px-4 py-3">
                    <span className="text-sm text-slate-600">Regular Clients</span>
                    <span className="font-bold text-primary tabular-nums">
                      ₦{Number(summary.incomeBreakdown?.regular?.received || 0).toLocaleString()}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-primary/[0.06] px-4 py-3.5 border border-primary/10">
                    <span className="text-sm font-semibold text-primary">Total Income</span>
                    <span className="text-lg font-bold text-emerald-700 tabular-nums">
                      ₦{Number(summary.incomeBreakdown?.totals?.received || 0).toLocaleString()}
                    </span>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Expense Breakdown</CardTitle>
                  <CardDescription>Operating costs by category</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {Object.entries(summary.expenseBreakdown?.byType || {}).length === 0 ? (
                    <p className="py-4 text-center text-sm text-muted-foreground">
                      No expense categories recorded
                    </p>
                  ) : (
                    Object.entries(summary.expenseBreakdown.byType).map(([type, amount]) => (
                      <div
                        key={type}
                        className="flex items-center justify-between rounded-xl bg-slate-50/90 px-4 py-3"
                      >
                        <span className="text-sm text-slate-600">{type}</span>
                        <span className="font-bold text-primary tabular-nums">
                          ₦{Number(amount || 0).toLocaleString()}
                        </span>
                      </div>
                    ))
                  )}
                  <div className="flex items-center justify-between rounded-xl bg-rose-50 px-4 py-3.5 border border-rose-200/70">
                    <span className="text-sm font-semibold text-rose-800">Total Expenses</span>
                    <span className="text-lg font-bold text-rose-700 tabular-nums">
                      ₦{Number(summary.expenseBreakdown?.total || 0).toLocaleString()}
                    </span>
                  </div>
                </CardContent>
              </Card>

              <Card className="md:col-span-2 overflow-hidden">
                <CardHeader>
                  <CardTitle className="text-base">Profit & Loss Statement</CardTitle>
                  <CardDescription>Cash-basis summary across all operations</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-4 md:grid-cols-3">
                    <div className="flex items-center justify-between rounded-xl border border-emerald-200/70 bg-emerald-50/60 p-4">
                      <div>
                        <p className="text-xs font-medium text-emerald-700/80">Total Received</p>
                        <p className="mt-1 text-2xl font-bold text-emerald-700 tabular-nums">
                          ₦{Number(summary.profitLoss?.totalReceived || 0).toLocaleString()}
                        </p>
                      </div>
                      <TrendingUp className="size-7 text-emerald-600" />
                    </div>

                    <div className="flex items-center justify-between rounded-xl border border-rose-200/70 bg-rose-50/60 p-4">
                      <div>
                        <p className="text-xs font-medium text-rose-700/80">Total Expenses</p>
                        <p className="mt-1 text-2xl font-bold text-rose-700 tabular-nums">
                          ₦{Number(summary.profitLoss?.totalExpenses || 0).toLocaleString()}
                        </p>
                      </div>
                      <TrendingDown className="size-7 text-rose-600" />
                    </div>

                    <div className="flex items-center justify-between rounded-xl bg-gradient-to-br from-[#032C4C] to-[#063E68] p-4 text-white">
                      <div>
                        <p className="text-xs font-medium text-white/75">Net Position</p>
                        <p className="mt-1 text-2xl font-bold text-accent tabular-nums">
                          ₦
                          {Number(
                            (summary.profitLoss?.profit || 0) +
                              (summary.profitLoss?.outstanding || 0)
                          ).toLocaleString()}
                        </p>
                      </div>
                      <DollarSign className="size-7 text-accent" />
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </TabsContent>
      </Tabs>

      <IncomeRecordForm open={incomeFormOpen} onOpenChange={setIncomeFormOpen} />
      <ExpenseRecordForm
        open={expenseFormOpen}
        onOpenChange={setExpenseFormOpen}
        onSuccess={() => fetchData()}
      />
    </div>
  )
}
