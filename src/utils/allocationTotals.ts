import type { PaymentAllocation } from '../services/pocketbase';

/**
 * Total allocated amount per delivery (or per service booking), in one pass.
 *
 * Use this instead of filtering the allocation list once per row: that costs
 * rows × allocations, which gets slow on sites with a long payment history.
 * Items with no allocations are absent from the Map, so read with `?? 0`.
 */
export function sumAllocationsBy(
  allocations: readonly (PaymentAllocation | null | undefined)[],
  key: 'delivery' | 'service_booking'
): Map<string | undefined, number> {
  const totals = new Map<string | undefined, number>();
  for (const allocation of allocations) {
    if (!allocation) continue;
    const id = allocation[key];
    totals.set(id, (totals.get(id) ?? 0) + allocation.allocated_amount);
  }
  return totals;
}
