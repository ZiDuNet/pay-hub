import { describe, expect, it } from 'vitest'

import { moveItem, reindexOrders } from '../reorder'

describe('moveItem', () => {
  it('moves an item forward to the target index', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a'])
  })

  it('moves an item backward to the target index', () => {
    expect(moveItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b'])
  })

  it('returns an equal copy when source and target are the same', () => {
    const source = ['a', 'b', 'c']
    const result = moveItem(source, 1, 1)

    expect(result).toEqual(source)
    expect(result).not.toBe(source)
  })

  it('ignores indices outside the list', () => {
    const source = ['a', 'b']

    expect(moveItem(source, -1, 1)).toEqual(source)
    expect(moveItem(source, 0, 5)).toEqual(source)
  })

  it('does not mutate the input array', () => {
    const source = ['a', 'b', 'c']
    moveItem(source, 0, 2)

    expect(source).toEqual(['a', 'b', 'c'])
  })
})

describe('reindexOrders', () => {
  it('renumbers order by the new array position', () => {
    const groups = [
      { id: 'b', order: 200 },
      { id: 'a', order: 100 },
    ]

    expect(reindexOrders(groups)).toEqual([
      { id: 'b', order: 10 },
      { id: 'a', order: 20 },
    ])
  })

  it('keeps other fields untouched', () => {
    const groups = [{ id: 'x', title: 'Tools', order: 500 }]

    const [first] = reindexOrders(groups)

    expect(first.title).toBe('Tools')
  })

  it('handles an empty list', () => {
    expect(reindexOrders([])).toEqual([])
  })
})