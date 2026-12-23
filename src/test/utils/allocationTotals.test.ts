import { describe, it, expect } from 'vitest'
import { sumAllocationsBy } from '../../utils/allocationTotals'
import { DeliveryPaymentCalculator } from '../../services/deliveryUtils'

const alloc = (fields: Record<string, unknown>) => fields as any

describe('sumAllocationsBy', () => {
  const allocations = [
    alloc({ delivery: 'd1', service_booking: '', allocated_amount: 100 }),
    alloc({ delivery: 'd2', service_booking: '', allocated_amount: 40 }),
    alloc({ delivery: 'd1', service_booking: '', allocated_amount: 25.5 }),
    alloc({ delivery: '', service_booking: 'b1', allocated_amount: 70 }),
  ]

  it('totals several allocations against the same delivery', () => {
    const totals = sumAllocationsBy(allocations, 'delivery')
    expect(totals.get('d1')).toBe(125.5)
    expect(totals.get('d2')).toBe(40)
  })

  it('keeps bookings and deliveries separate', () => {
    expect(sumAllocationsBy(allocations, 'service_booking').get('b1')).toBe(70)
    expect(sumAllocationsBy(allocations, 'delivery').has('b1')).toBe(false)
  })

  it('leaves items without allocations absent, and skips missing records', () => {
    expect(sumAllocationsBy([], 'delivery').size).toBe(0)
    expect(sumAllocationsBy([null, undefined, allocations[0]], 'delivery').get('d1')).toBe(100)
    expect(sumAllocationsBy(allocations, 'delivery').get('d3')).toBeUndefined()
  })
})

describe('enhanceDeliveriesWithPaymentStatus agrees with the per-delivery calculators', () => {
  const deliveries = [
    { id: 'unpaid', total_amount: 500 },
    { id: 'partial', total_amount: 500 },
    { id: 'paid', total_amount: 500 },
    { id: 'overpaid', total_amount: 500 },
    { id: 'free', total_amount: 0 },
  ] as any[]
  const allocations = [
    alloc({ delivery: 'partial', allocated_amount: 0.1 }),
    alloc({ delivery: 'partial', allocated_amount: 0.2 }),
    alloc({ delivery: 'paid', allocated_amount: 500 }),
    alloc({ delivery: 'overpaid', allocated_amount: 700 }),
  ]

  it.each([['with allocations', allocations], ['without allocations', []]])('%s', (_name, list) => {
    const rows = DeliveryPaymentCalculator.enhanceDeliveriesWithPaymentStatus(deliveries, list)
    rows.forEach((row, i) => {
      expect(row.payment_status).toBe(DeliveryPaymentCalculator.calculatePaymentStatus(deliveries[i], list))
      expect(row.outstanding).toBe(DeliveryPaymentCalculator.calculateOutstandingAmount(deliveries[i], list))
      expect(row.paid_amount).toBe(DeliveryPaymentCalculator.calculatePaidAmount(deliveries[i], list))
    })
  })
})
