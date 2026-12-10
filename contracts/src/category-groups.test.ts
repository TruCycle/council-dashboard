// Contract 1.4 (review 5 BLK-A): the groups of categories and materials that
// link the outcomes table (by category) to the flows table (by material).
import { describe, expect, it } from 'vitest'
import { categoryGroups, CONTRACT_VERSION, type ExchangeFact } from './index'

const fact = (category: string, material: ExchangeFact['material'], channel: ExchangeFact['channel'], outcome: ExchangeFact['outcome'], count = 1): ExchangeFact => ({
  category,
  material,
  channel,
  outcome,
  count,
})

describe('contract 1.4: category groups', () => {
  it('is version 1.4.0', () => {
    expect(CONTRACT_VERSION).toBe('1.4.0')
  })

  it('gives one group for each connected part of the category and material pairs', () => {
    const groups = categoryGroups([
      fact('White goods', 'metal', 'p2p', 'C3', 3),
      fact('Furniture', 'wood', 'p2p', 'C3'),
      fact('Furniture', 'furniture', 'b2c', 'C8'),
      fact('Mattresses', 'textiles', 'p2p', 'C3'),
      // Other bulky and Small electricals share a material: one group.
      fact('Other bulky', 'mixed', 'p2p', 'C3'),
      fact('Small electricals', 'electricals', 'b2b', 'C8'),
      fact('Small electricals', 'mixed', 'recycling_point', 'C8'),
    ])
    expect(groups).toEqual([
      { categories: ['Furniture'], materials: ['furniture', 'wood'], links: ['handed_over', 'p2p', 'partner_channels'] },
      { categories: ['Mattresses'], materials: ['textiles'], links: ['handed_over', 'p2p', 'partner_channels'] },
      { categories: ['Other bulky', 'Small electricals'], materials: ['electricals', 'mixed'], links: ['handed_over', 'p2p', 'partner_channels'] },
      { categories: ['White goods'], materials: ['metal'], links: ['handed_over', 'p2p', 'partner_channels'] },
    ])
  })

  it('links the channels only when C3 is the p2p channel in the group', () => {
    const groups = categoryGroups([
      // A partner route by p2p: C8 but channel p2p.
      fact('Furniture', 'wood', 'p2p', 'C8', 2),
      fact('Mattresses', 'textiles', 'p2p', 'C3', 2),
    ])
    expect(groups).toEqual([
      { categories: ['Furniture'], materials: ['wood'], links: ['handed_over'] },
      { categories: ['Mattresses'], materials: ['textiles'], links: ['handed_over', 'p2p', 'partner_channels'] },
    ])
  })

  it('leaves out pairs with no exchange, and gives no group for no exchanges', () => {
    expect(categoryGroups([])).toEqual([])
    expect(categoryGroups([fact('Furniture', 'wood', 'p2p', 'C3', 0)])).toEqual([])
  })

  it('refuses a count that is not a whole number of 0 or more', () => {
    expect(() => categoryGroups([fact('Furniture', 'wood', 'p2p', 'C3', -1)])).toThrow(RangeError)
    expect(() => categoryGroups([fact('Furniture', 'wood', 'p2p', 'C3', 1.5)])).toThrow(RangeError)
  })
})
