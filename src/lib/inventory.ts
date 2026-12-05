/**
 * Simple inventory rule used by the products screens (Pressia-style "alertes
 * sous seuil"). No extra table/API: the threshold is a constant and the
 * quantity already lives on `products`.
 */
export const LOW_STOCK_THRESHOLD = 5;

export function isLowStock(
  quantity: number,
  threshold = LOW_STOCK_THRESHOLD
): boolean {
  return quantity <= threshold;
}
