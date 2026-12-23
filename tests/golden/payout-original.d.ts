interface OriginalPlayer {
  id: number
  name: string
  wolfPoints: number
  skins: number
}
export function originalPayout(input: {
  players: OriginalPlayer[]
  unitPrice: number
  snakeOwnerId: number | 'nobody'
  potTotal: number
}): {
  results: (OriginalPlayer & { totalMoney: number; snakeMoney: number })[]
  transactions: { from: string; to: string; amount: number }[]
}
