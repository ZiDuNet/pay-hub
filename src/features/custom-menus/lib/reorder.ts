/**
 * List helpers behind the drag-to-reorder editor.
 *
 * Kept pure so the ordering rules can be tested without mounting the editor:
 * the UI only decides *which* indices to swap, never how the array changes.
 */

/** Move one element, returning a new array. Out-of-range pairs are no-ops. */
export function moveItem<T>(
  list: readonly T[],
  from: number,
  to: number
): T[] {
  if (
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= list.length ||
    to >= list.length
  ) {
    return [...list]
  }

  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

/**
 * Renumber `order` after a drag.
 *
 * Groups are sorted by `order`, not by array position, so the array alone is not
 * enough: after moving a group the orders must be re-spread or the sidebar would
 * still render the old sequence.
 */
export function reindexOrders<T extends { order?: number }>(
  list: readonly T[],
  step = 10
): T[] {
  return list.map((item, index) => ({ ...item, order: (index + 1) * step }))
}