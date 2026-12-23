import { describe, it, expect } from 'vitest'
import schema from '../../../external_services/pocketbase/pb_schema.json'

const collections = schema as any[]
const RULES = ['listRule', 'viewRule', 'createRule', 'updateRule', 'deleteRule']
const rules = collections.flatMap(c => RULES.map(rule => ({ name: `${c.name}.${rule}`, rule, value: c[rule] as string | null })))
  .filter((r): r is { name: string; rule: string; value: string } => r.value !== null)

describe('PocketBase schema rules', () => {
  it('only lets the public read subscription plans', () => {
    const open = rules.filter(r => !r.value.includes('@request.auth.id')).map(r => r.name)
    expect(open).toEqual(['subscription_plans.listRule', 'subscription_plans.viewRule'])
  })

  it('compares memberships with ?= ("=" requires every membership in the database to match)', () => {
    const strict = rules.filter(r => /@collection\.site_users(:\w+)?\.\w+ = /.test(r.value)).map(r => r.name)
    expect(strict).toEqual([])
  })

  it('ties every membership check to a site, the current user and an active membership', () => {
    const incomplete = rules
      .filter(r => r.value.includes('@collection.site_users'))
      .filter(r => !['site', 'user', 'is_active'].every(f => new RegExp(`@collection\\.site_users(:\\w+)?\\.${f} \\?=`).test(r.value)))
      .map(r => r.name)
    expect(incomplete).toEqual([])
  })

  it('does not let users add themselves to a site', () => {
    const siteUsers = collections.find(c => c.name === 'site_users')
    expect(siteUsers.createRule).toContain("role ?= 'owner'")
    expect(siteUsers.updateRule).toContain('@request.body.site:changed = false')
  })
})
