// Regression tests for payment, subscription and data-loading races, run against the
// real services and stores with an in-memory PocketBase.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { effectScope, nextTick } from 'vue'
import { setActivePinia, createPinia } from 'pinia'
const h = vi.hoisted(() => {
  const db: Record<string, any[]> = {}
  const ctl: any = { gate: null, failCreate: null, n: 0, denyDelete: null }
  const match = (r: any, f?: string) => !f || f.split('&&').every(p => { const m = p.trim().match(/^(\w+)\s*=\s*"?([^"]*)"?$/); return !m || String(r[m[1]]) === m[2] })
  const col = (name: string) => {
    const t = () => (db[name] ??= [])
    const wait = async (op: string, a?: any) => { if (ctl.gate) await ctl.gate(name, op, a) }
    return {
      async getFullList(o: any = {}) { const r = t().filter(x => match(x, o.filter)).map(x => ({ ...x })); await wait('list', o); return r },
      async getFirstListItem(f: string) { await wait('first', f); const r = t().find(x => match(x, f)); if (!r) throw new Error('404'); return { ...r } },
      async getOne(id: string) { const r = t().find(x => x.id === id); await wait('one', id); if (!r) throw new Error('404'); return { ...r } },
      async create(d: any) { await wait('create', d); if (ctl.failCreate === name) throw new Error('boom'); const r = { ...d, id: 'r' + ++ctl.n }; t().push(r); return { ...r } },
      async update(id: string, d: any) { await wait('update', d); const r = t().find(x => x.id === id); Object.assign(r, d); return { ...r } },
      async delete(id: string) { if (ctl.denyDelete === name) throw new Error('403'); const i = t().findIndex(x => x.id === id); t().splice(i, 1); return true },
    }
  }
  class PB { authStore = { isValid: true, model: { id: 'u1' }, record: { id: 'u1' } }; autoCancellation() {} collection(n: string) { return col(n) } }
  return { db, ctl, PB }
})
vi.mock('pocketbase', () => ({ default: h.PB }))
const { db, ctl } = h
const flush = async () => { for (let i = 0; i < 60; i++) await Promise.resolve(); await nextTick(); for (let i = 0; i < 60; i++) await Promise.resolve() }
const defer = () => { let r: any; const p = new Promise<void>(x => (r = x)); return { p, r } }
const pay = (o: any = {}) => ({ vendor: 'v', account: 'acc', amount: 100, payment_date: '2026-01-01', credit_note_allocations: { cn: { amount: 100, state: 'checked' } }, delivery_allocations: { d: { amount: 100 } }, ...o })
let S: any
beforeEach(async () => {
  for (const k of Object.keys(db)) delete db[k]
  Object.assign(ctl, { gate: null, failCreate: null, denyDelete: null })
  localStorage.clear()
  vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'log').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {})
  setActivePinia(createPinia())
  S = await import('../../services/pocketbase')
  S.setCurrentSiteId('A'); S.setCurrentUserRole('owner')
  db.vendor_credit_notes = [{ id: 'cn', site: 'A', vendor: 'v', credit_amount: 100, balance: 100, status: 'active', issue_date: '2026-01-01' }]
  db.vendors = [{ id: 'v', site: 'A' }]
  db.accounts = [{ id: 'acc', site: 'A', opening_balance: 1000, current_balance: 1000 }]
})
afterEach(() => { vi.restoreAllMocks() })

describe('payments', () => {
  it('makes credit notes spendable again when payment creation fails', async () => {
    ctl.failCreate = 'payment_allocations'
    await expect(S.paymentService.create(pay())).rejects.toThrow('boom')
    expect(db.payments).toHaveLength(0)
    expect(db.credit_note_usage).toHaveLength(0)
    expect(db.vendor_credit_notes[0].status).toBe('active')
    expect(await S.vendorCreditNoteService.getByVendor('v')).toHaveLength(1)
  })

  it.each([[100, 'fully_used'], [60, 'active']])('releases a credit note used for %i when its payment is deleted', async (amount, statusWhilePaid) => {
    await S.paymentService.create(pay({ amount, credit_note_allocations: { cn: { amount, state: 'partial' } }, delivery_allocations: {} }))
    expect(db.vendor_credit_notes[0].status).toBe(statusWhilePaid)
    await S.paymentService.delete(db.payments[0].id)
    expect(db.vendor_credit_notes[0].status).toBe('active')
    expect(db.credit_note_usage).toHaveLength(0)
  })

  it('does not reactivate cancelled credit notes', async () => {
    db.vendor_credit_notes[0].status = 'cancelled'
    await S.vendorCreditNoteService.reactivateIfAvailable('cn')
    expect(db.vendor_credit_notes[0].status).toBe('cancelled')
  })

  it('restores the account balance when a payment is deleted', async () => {
    await S.paymentService.create(pay({ credit_note_allocations: undefined, delivery_allocations: {} }))
    expect(db.accounts[0].current_balance).toBe(900)
    await S.paymentService.delete(db.payments[0].id)
    expect(db.account_transactions).toHaveLength(0)
    expect(db.accounts[0].current_balance).toBe(1000)
  })

  it('keeps the payment when its debit cannot be deleted', async () => {
    await S.paymentService.create(pay({ credit_note_allocations: undefined, delivery_allocations: {} }))
    ctl.denyDelete = 'account_transactions'
    await expect(S.paymentService.delete(db.payments[0].id)).rejects.toThrow('403')
    expect(db.payments).toHaveLength(1)
  })
})

describe('subscription follows the current site', () => {
  const load = async () => {
    db.site_subscriptions = ['A', 'B'].map(s => ({ id: 'sub' + s, site: s, status: 'active', expand: { subscription_plan: { id: 'p', features: { max_items: s === 'A' ? -1 : 0 } } } }))
    vi.resetModules()
    const { setActivePinia: activate, createPinia: create } = await import('pinia')
    activate(create())
    S = await import('../../services/pocketbase')
    S.setCurrentSiteId('A')
    const { useSiteStore } = await import('../../stores/site')
    const { useSubscription } = await import('../../composables/useSubscription')
    const site = useSiteStore()
    const sub = useSubscription()
    await flush()
    return { site, sub }
  }

  it('reloads on a site switch and cancels only that site', async () => {
    const { site, sub } = await load()
    expect(sub.currentSubscription.value?.id).toBe('subA')
    await site.selectSite({ id: 'B', name: 'B' } as any, 'owner')
    await flush()
    expect(sub.currentSubscription.value?.id).toBe('subB')
    expect(sub.checkCreateLimit('items')).toBe(false)
    await sub.cancelSubscription()
    expect(db.site_subscriptions.map(x => x.status)).toEqual(['active', 'cancelled'])
  })

  it('does not keep the previous subscription when the new one fails to load', async () => {
    const { site, sub } = await load()
    db.site_subscriptions.pop()
    await site.selectSite({ id: 'B', name: 'B' } as any, 'owner')
    await flush()
    expect(sub.currentSubscription.value).toBeNull()
    await expect(sub.cancelSubscription()).rejects.toThrow('No subscription to cancel')
    await expect(sub.upgradeSubscription('p')).rejects.toThrow('No subscription to upgrade')
  })

  it('ignores a slow response for the previous site', async () => {
    const { site, sub } = await load()
    const slow = defer()
    ctl.gate = async (n: string, _op: string, f: any) => { if (n === 'site_subscriptions' && String(f).includes('"A"')) await slow.p }
    const stale = sub.loadSubscription()
    await site.selectSite({ id: 'B', name: 'B' } as any, 'owner')
    await flush()
    slow.r()
    await stale
    expect(sub.currentSubscription.value?.id).toBe('subB')
  })
})

describe('site data loading', () => {
  it('discards an in-flight load when the site is cleared', async () => {
    const { useSiteStore } = await import('../../stores/site')
    const { useSiteData } = await import('../../composables/useSiteData')
    const site = useSiteStore()
    await site.selectSite({ id: 'A2' } as any, 'owner')
    const g = defer()
    const scope = effectScope()
    const d = scope.run(() => useSiteData(async s => { await g.p; return s }))!
    await site.clearCurrentSite()
    await flush()
    g.r()
    await flush()
    expect(d.data.value).toBeNull()
    expect(d.loading.value).toBe(false)
    scope.stop()
  })

  it('loads every remaining row after one is removed, then stops', async () => {
    const { useSiteStore } = await import('../../stores/site')
    const { useInfiniteSiteData } = await import('../../composables/useInfiniteSiteData')
    await useSiteStore().selectSite({ id: 'A3' } as any, 'owner')
    let rows = ['1', '2', '3', '4'].map(id => ({ id }))
    const loadPage = vi.fn(async (_s: string, p: number, n: number) => ({ items: rows.slice((p - 1) * n, p * n), totalItems: rows.length }))
    const scope = effectScope()
    const d = scope.run(() => useInfiniteSiteData(loadPage, { perPage: 2 }))!
    await flush()
    rows = rows.filter(r => r.id !== '1')
    d.removeItem('1')
    await d.loadMore() // a single trigger must be enough: the scroll sentinel may not fire again
    expect(d.items.value.map(x => x.id)).toEqual(['2', '3', '4'])
    expect(d.hasMore.value).toBe(false)
    expect(loadPage.mock.calls.length).toBeLessThanOrEqual(3)
    scope.stop()
  })
})
