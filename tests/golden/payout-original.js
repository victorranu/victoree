// Extracted verbatim from payout @ 0515381, src/App.jsx. Do not edit: this is the reference that
// tests/golf-golden.test.ts compares the port against (R9, DEC-011).

const calculateTransactions = (data) => {
  // Deep copy to avoid mutating the caller's data
  let debtors = data
    .filter(p => p.totalMoney < -0.01)
    .map(p => ({ ...p, balance: p.totalMoney }))
    .sort((a, b) => a.balance - b.balance); // Ascending (Largest negative first)

  let creditors = data
    .filter(p => p.totalMoney > 0.01)
    .map(p => ({ ...p, balance: p.totalMoney }))
    .sort((a, b) => b.balance - a.balance); // Descending (Largest positive first)

  const txs = [];

  let i = 0; // creditor index
  let j = 0; // debtor index

  while (i < creditors.length && j < debtors.length) {
    let creditor = creditors[i];
    let debtor = debtors[j];

    // The amount to settle is the minimum of what the debtor owes or what the creditor is owed
    let amount = Math.min(Math.abs(debtor.balance), creditor.balance);

    // Round to 2 decimals to prevent floating point weirdness
    amount = Math.round(amount * 100) / 100;

    if (amount > 0) {
      txs.push({
        from: debtor.name,
        to: creditor.name,
        amount: amount
      });
    }

    // Adjust balances
    creditor.balance -= amount;
    debtor.balance += amount;

    // Move indices if settled (using a small epsilon for float comparison)
    if (creditor.balance < 0.01) i++;
    if (Math.abs(debtor.balance) < 0.01) j++;
  }

  return txs;
};

export function originalPayout({ players, unitPrice, snakeOwnerId, potTotal }) {
    const playerCount = players.length;

    // 1. Calculate Totals
    const totalWolfPoints = players.reduce((sum, p) => sum + p.wolfPoints, 0);
    const totalSkins = players.reduce((sum, p) => sum + p.skins, 0);

    // 2. Calculate Averages (The "Buy In")
    const averageWolf = playerCount > 0 ? totalWolfPoints / playerCount : 0;

    // 2b. Snake Logic (money, not points)
    // Bypass gracefully if "Nobody" owns the snake, there is no pot, or
    // there aren't enough players to split among.
    const ownerId = Number(snakeOwnerId);
    const hasSnake =
      snakeOwnerId !== 'nobody' &&
      playerCount >= 2 &&
      potTotal > 0 &&
      players.some(p => p.id === ownerId);

    // Winners = everyone except the owner. Round each share DOWN to the
    // nearest dollar; the owner is only penalized for what is actually
    // distributed so the ledger stays perfectly zeroed out.
    const winnerCount = playerCount - 1;
    const perWinner = hasSnake ? Math.floor(potTotal / winnerCount) : 0;
    const ownerPenalty = perWinner * winnerCount;

    // 3. Calculate Net Scores per Player
    const calculatedResults = players.map(p => {
      // Wolf Logic: Your Score - Average Score
      const wolfNet = p.wolfPoints - averageWolf;

      // Skins Logic: (Your Skins * PlayerCount) - TotalSkins
      const skinsNet = (p.skins * playerCount) - totalSkins;

      const totalNetPoints = wolfNet + skinsNet;

      // Snake money adjustment (already in dollars)
      let snakeMoney = 0;
      if (hasSnake) {
        snakeMoney = p.id === ownerId ? -ownerPenalty : perWinner;
      }

      const totalMoney = totalNetPoints * unitPrice + snakeMoney;

      return {
        ...p,
        wolfNet,
        skinsNet,
        snakeMoney,
        totalNetPoints,
        totalMoney
      };
    });

    // 4. Calculate Payouts (Settlement Algorithm)
    return {
      results: calculatedResults,
      transactions: calculateTransactions(calculatedResults),
      totals: { wolf: totalWolfPoints, skins: totalSkins }
    };
    // potTotal already captures snakePenalty * totalThreePutts.
}
