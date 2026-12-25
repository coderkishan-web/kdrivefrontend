import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle, Cloud, Database, Filter, FolderOpen, Gauge, Link2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/drive/PageHeader'
import { apiFetch, formatBytes } from '@/lib/api'
import { cn } from '@/lib/utils'

type StorageSummary = { totalBytes: string; usedBytes: string; availableBytes: string }
type ConnectedAccount = { id: string; email: string; displayName?: string | null; provider: string; status: string; storageAccount?: { totalBytes: string | null; usedBytes: string; availableBytes: string | null; lastSyncedAt: string | null } | null }
type RoutingMode = 'most_available' | 'round_robin' | 'priority'
type RoutingPolicy = { mode: RoutingMode; priorityAccountIds: string[]; roundRobinCursor: number }

function providerLabel(provider: string) {
  if (provider === 's3') return 'S3 Storage'
  return 'Google Drive'
}

function ProviderIcon({ provider }: { provider: string }) {
  const Icon = provider === 's3' ? Database : Cloud
  return <Icon className="h-6 w-6" />
}

function storageLimitLabel(account: ConnectedAccount) {
  if (account.provider === 's3' && account.storageAccount?.totalBytes === null) return 'Unlimited'
  return formatBytes(account.storageAccount?.totalBytes)
}

function availableLabel(account: ConnectedAccount) {
  if (account.provider === 's3' && account.storageAccount?.availableBytes === null) return 'Unlimited'
  return formatBytes(account.storageAccount?.availableBytes)
}

function pct(account: ConnectedAccount) {
  const total = Number(account.storageAccount?.totalBytes ?? 0)
  const used = Number(account.storageAccount?.usedBytes ?? 0)
  return total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0
}

function statusColor(percent: number) {
  if (percent >= 80) return 'bg-red-500 text-red-600'
  if (percent >= 50) return 'bg-yellow-400 text-yellow-600'
  return 'bg-emerald-500 text-emerald-600'
}

export function QuotaTrackerPage() {
  const [summary, setSummary] = useState<StorageSummary | null>(null)
  const [accounts, setAccounts] = useState<ConnectedAccount[]>([])
  const [routingPolicy, setRoutingPolicy] = useState<RoutingPolicy>({ mode: 'most_available', priorityAccountIds: [], roundRobinCursor: 0 })
  const [message, setMessage] = useState('')
  const [autoRefresh, setAutoRefresh] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [syncingAccountId, setSyncingAccountId] = useState<string | null>(null)

  async function load() {
    const [summaryData, accountData, policyData] = await Promise.all([
      apiFetch<StorageSummary>('/storage/summary'),
      apiFetch<{ accounts: ConnectedAccount[] }>('/connected-accounts'),
      apiFetch<{ policy: RoutingPolicy }>('/storage/routing-policy'),
    ])
    setSummary(summaryData)
    setAccounts(accountData.accounts)
    setRoutingPolicy(policyData.policy)
  }

  async function refresh() {
    setRefreshing(true)
    try {
      await load()
    } finally {
      setRefreshing(false)
    }
  }

  useEffect(() => {
    load().catch((error) => setMessage(error instanceof Error ? error.message : 'Failed to load quota tracker'))
  }, [])

  useEffect(() => {
    if (!autoRefresh) return
    const timer = window.setInterval(() => load().catch(() => undefined), 35_000)
    return () => window.clearInterval(timer)
  }, [autoRefresh])

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin || event.data?.type !== 'GOOGLE_CONNECTED') return
      setMessage(event.data.status === 'success' ? 'Google Drive connected.' : 'Google Drive connection failed.')
      load().catch(() => undefined)
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  async function connectDrive() {
    const popup = window.open('', 'google-drive-connect', 'width=540,height=720')
    if (popup) {
      popup.document.write('<html><head><title>Connecting...</title><style>body{font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;background:#f8fafc;color:#64748b;}</style></head><body><div style="text-align:center;"><h2>Connecting to Google...</h2><p>Please wait while we redirect you.</p></div></body></html>')
    }
    try {
      const data = await apiFetch<{ url: string }>('/connected-accounts/google/connect-url')
      if (popup) {
        popup.location.href = data.url
      } else {
        window.location.href = data.url
      }
    } catch (e) {
      if (popup) popup.close()
      console.error('Failed to start Google Drive connection from Quota Tracker', e)
    }
  }

  async function sync(accountId: string) {
    setSyncingAccountId(accountId)
    try {
      await apiFetch(`/connected-accounts/${accountId}/sync-quota`, { method: 'POST' })
      await load()
    } finally {
      setSyncingAccountId(null)
    }
  }

  async function saveRoutingPolicy(nextPolicy: RoutingPolicy) {
    setRoutingPolicy(nextPolicy)
    const data = await apiFetch<{ policy: RoutingPolicy }>('/storage/routing-policy', { method: 'PATCH', body: JSON.stringify({ mode: nextPolicy.mode, priorityAccountIds: nextPolicy.priorityAccountIds }) })
    setRoutingPolicy(data.policy)
    setMessage('Upload routing policy updated.')
  }

  function orderedAccounts() {
    const byId = new Map(accounts.map((account) => [account.id, account]))
    const ordered = routingPolicy.priorityAccountIds.map((id) => byId.get(id)).filter((account): account is ConnectedAccount => Boolean(account))
    const orderedIds = new Set(ordered.map((account) => account.id))
    return [...ordered, ...accounts.filter((account) => !orderedIds.has(account.id))]
  }

  function moveAccount(accountId: string, direction: -1 | 1) {
    const ids = orderedAccounts().map((account) => account.id)
    const index = ids.indexOf(accountId)
    const target = index + direction
    if (index < 0 || target < 0 || target >= ids.length) return
    const nextIds = [...ids]
    const [item] = nextIds.splice(index, 1)
    nextIds.splice(target, 0, item)
    saveRoutingPolicy({ ...routingPolicy, priorityAccountIds: nextIds }).catch((error) => setMessage(error instanceof Error ? error.message : 'Failed to update routing policy'))
  }

  return (
    <>
      <PageHeader
        title="Quota Tracker"
        description="Track and manage connected provider storage limits."
        actions={
          <div className="grid w-full grid-cols-3 gap-1.5 sm:flex sm:w-auto sm:gap-2">
            <Button size="sm" variant="outline" className="w-full justify-center px-2 text-[11px] sm:w-auto sm:px-3 sm:text-xs" onClick={() => setAutoRefresh(!autoRefresh)}>
              <CheckCircle className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Auto {autoRefresh ? 'On' : 'Off'}</span>
            </Button>
            <Button size="sm" variant="outline" className="w-full justify-center px-2 text-[11px] sm:w-auto sm:px-3 sm:text-xs" onClick={refresh} disabled={refreshing}>
              <RefreshCw className={refreshing ? 'h-3.5 w-3.5 shrink-0 animate-spin' : 'h-3.5 w-3.5 shrink-0'} />
              <span className="truncate">{refreshing ? 'Syncing' : 'Refresh'}</span>
            </Button>
            <Button size="sm" className="w-full justify-center px-2 text-[11px] sm:w-auto sm:px-3 sm:text-xs" onClick={connectDrive}>
              <Link2 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Connect</span>
            </Button>
          </div>
        }
      />
      {message ? <p className="mt-4 rounded-xl bg-blue-50 p-3 text-xs sm:text-sm text-blue-700">{message}</p> : null}

      <div className="mt-5 grid grid-cols-2 gap-2.5 sm:mt-8 sm:gap-4 md:grid-cols-4">
        <Card className="p-3.5 sm:p-5"><p className="text-xs text-slate-500 sm:text-sm">Total Storage</p><p className="mt-1 text-lg font-extrabold sm:mt-2 sm:text-2xl">{formatBytes(summary?.totalBytes)}</p></Card>
        <Card className="p-3.5 sm:p-5"><p className="text-xs text-slate-500 sm:text-sm">Used Storage</p><p className="mt-1 text-lg font-extrabold sm:mt-2 sm:text-2xl">{formatBytes(summary?.usedBytes)}</p></Card>
        <Card className="p-3.5 sm:p-5"><p className="text-xs text-slate-500 sm:text-sm">Available</p><p className="mt-1 text-lg font-extrabold sm:mt-2 sm:text-2xl">{formatBytes(summary?.availableBytes)}</p></Card>
        <Card className="p-3.5 sm:p-5"><p className="text-xs text-slate-500 sm:text-sm">Accounts</p><p className="mt-1 text-lg font-extrabold sm:mt-2 sm:text-2xl">{accounts.length}</p></Card>
      </div>

      <div className="mt-5 grid grid-cols-3 gap-1.5 sm:mt-8 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
        <Button size="sm" variant="outline" className="w-full justify-center px-2 text-[11px] sm:w-auto sm:px-3 sm:text-xs"><Filter className="h-3.5 w-3.5 shrink-0" /><span className="truncate">Providers</span></Button>
        <Button size="sm" variant="outline" className="w-full justify-center px-2 text-[11px] sm:w-auto sm:px-3 sm:text-xs"><span className="truncate">All Accounts</span></Button>
        <Button size="sm" variant="soft" className="w-full justify-center px-2 text-[11px] sm:w-auto sm:px-3 sm:text-xs"><Gauge className="h-3.5 w-3.5 shrink-0" /><span className="truncate">Most free</span></Button>
      </div>

      <Card className="mt-5 p-4 sm:mt-6 sm:p-5">
        <div className="flex flex-col gap-3 sm:gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h2 className="text-base font-extrabold sm:text-lg">Upload Routing</h2>
            <p className="mt-1 text-xs text-slate-500 sm:text-sm">Choose how new uploads pick connected storage accounts.</p>
          </div>
          <label className="grid gap-1.5 text-xs font-semibold sm:text-sm lg:w-64">Routing mode<select className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs sm:h-11 sm:text-sm" value={routingPolicy.mode} onChange={(event) => saveRoutingPolicy({ ...routingPolicy, mode: event.target.value as RoutingMode }).catch((error) => setMessage(error instanceof Error ? error.message : 'Failed to update routing policy'))}><option value="most_available">Most available</option><option value="round_robin">Round robin</option><option value="priority">Priority order</option></select></label>
        </div>
        <div className="mt-4 grid gap-3">
          {orderedAccounts().map((account, index) => <div key={account.id} className="flex flex-col gap-3 rounded-xl bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-blue-600"><ProviderIcon provider={account.provider} /></div>
              <div><p className="font-semibold">{account.displayName || account.email}</p><p className="text-sm text-slate-500">{providerLabel(account.provider)} · {formatBytes(account.storageAccount?.usedBytes)} used · {availableLabel(account)} free</p></div>
            </div>
            <div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => moveAccount(account.id, -1)} disabled={index === 0}>Up</Button><Button variant="outline" size="sm" onClick={() => moveAccount(account.id, 1)} disabled={index === accounts.length - 1}>Down</Button></div>
          </div>)}
          {accounts.length === 0 ? <p className="text-sm text-slate-500">Connect storage accounts to configure routing.</p> : null}
        </div>
      </Card>

      <div className="mt-6 grid gap-5 md:grid-cols-2">
        {accounts.length === 0 ? (
          <Card className="col-span-full p-8 text-center">
            <Cloud className="mx-auto h-10 w-10 text-blue-600" />
            <h2 className="mt-4 text-xl font-extrabold">No connected drives</h2>
            <p className="mt-2 text-sm text-slate-500">Connect Google Drive or S3-compatible storage to start tracking quota.</p>
            <Button className="mt-5" onClick={connectDrive}><Link2 className="h-4 w-4" />Connect Drive</Button>
          </Card>
        ) : accounts.map((account) => {
          const percent = pct(account)
          const color = statusColor(percent)
          return (
            <Card key={account.id} className="overflow-hidden p-5">
              <div className="flex items-start justify-between gap-4">
                <Link to={`/all-files?accountId=${account.id}`} className="flex min-w-0 items-center gap-3 group">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white"><ProviderIcon provider={account.provider} /></div>
                  <div className="min-w-0"><h2 className="font-extrabold group-hover:text-blue-500 transition-colors">{providerLabel(account.provider)}</h2><p className="truncate text-sm text-slate-500">{account.email}</p></div>
                </Link>
                <div className="flex shrink-0 gap-2">
                  <Link to={`/all-files?accountId=${account.id}`} className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 px-2.5 text-xs font-semibold hover:border-blue-500/40 dark:border-slate-800">
                    <FolderOpen className="h-3.5 w-3.5" />Files
                  </Link>
                  <Button variant="outline" size="icon" onClick={() => sync(account.id)} disabled={syncingAccountId === account.id}><RefreshCw className={syncingAccountId === account.id ? 'h-5 w-5 animate-spin' : 'h-5 w-5'} /></Button>
                </div>
              </div>
              <div className="mt-6">
                <div className="mb-2 flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2 font-semibold"><span className={cn('h-3 w-3 rounded-full', color.split(' ')[0])} />storage</span>
                  <span className="font-bold">{percent}%</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100"><div className={cn('h-full rounded-full', color.split(' ')[0])} style={{ width: `${percent}%` }} /></div>
                <div className="mt-3 flex items-center justify-between text-sm text-slate-500"><span>{formatBytes(account.storageAccount?.usedBytes)} / {storageLimitLabel(account)}</span><span>Available {availableLabel(account)}</span></div>
              </div>
            </Card>
          )
        })}
      </div>
    </>
  )
}
