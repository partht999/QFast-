import { Prisma } from '@prisma/client';

type Dec = Prisma.Decimal;
const D = (value: Prisma.Decimal.Value) => new Prisma.Decimal(value);

/** Quantities are stored with 3 decimals (grams, millilitres, pieces). */
export function qty(value: Prisma.Decimal.Value): Dec {
  const parsed = D(value);
  if (!parsed.isFinite()) throw new Error('Quantity is not a number.');
  return parsed.toDecimalPlaces(3, Prisma.Decimal.ROUND_HALF_UP);
}

/**
 * Weighted-average cost after receiving stock. Negative on-hand stock (sold
 * before the purchase was recorded) contributes no value, so a late delivery
 * does not drag the cost toward zero.
 */
export function weightedAverageCost(input: { onHand: Dec; currentCost: Dec; received: Dec; receivedCost: Dec }): Dec {
  const onHand = Prisma.Decimal.max(input.onHand, 0);
  const total = onHand.add(input.received);
  if (total.lte(0)) return input.receivedCost.toDecimalPlaces(4);
  return onHand
    .mul(input.currentCost)
    .add(input.received.mul(input.receivedCost))
    .div(total)
    .toDecimalPlaces(4, Prisma.Decimal.ROUND_HALF_UP);
}

/** Aggregate recipe usage for a set of sold lines: inventoryItemId -> total quantity. */
export function recipeUsage(
  lines: Array<{ quantity: number; recipe: Array<{ inventoryItemId: string; quantity: Prisma.Decimal.Value }> }>,
): Map<string, Dec> {
  const usage = new Map<string, Dec>();
  for (const line of lines) {
    for (const part of line.recipe) {
      const used = qty(D(part.quantity).mul(line.quantity));
      usage.set(part.inventoryItemId, (usage.get(part.inventoryItemId) || D(0)).add(used));
    }
  }
  return usage;
}

export function isLowStock(item: { currentStock: Prisma.Decimal.Value; reorderLevel: Prisma.Decimal.Value | null }) {
  if (item.reorderLevel === null || item.reorderLevel === undefined) return false;
  return D(item.currentStock).lte(D(item.reorderLevel));
}
