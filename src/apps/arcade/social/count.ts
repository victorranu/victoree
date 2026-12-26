const compact = new Intl.NumberFormat('en-US', { notation: 'compact' })

/** "999", "1.2K", "889K": never wide enough to push the buttons off a phone. */
export const formatCount = (count: number) => compact.format(count)
