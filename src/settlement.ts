// Settlement resolution: decide won / lost / void for a bet given the final score.
//
// The original endpoint compared the bet's outcome string against the 1X2 result,
// which silently marked every totals or BTTS bet as lost. Settlement now depends on
// the market, and anything we cannot interpret is voided (stake refunded) rather
// than booked as a loss.

export type SettlementStatus = 'won' | 'lost' | 'void';

export interface SettleInput {
  market?: string;
  outcome: string;
  homeGoals: number;
  awayGoals: number;
}

const ONE_X_TWO = /^(home win|draw|away win)$/i;

function normalise(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ');
}

/** Extract a goal line from an outcome label, e.g. "Over 2.5" -> 2.5 */
function goalLine(outcome: string): number | null {
  const m = outcome.match(/(\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : null;
}

/**
 * Resolve a bet against the final score.
 *
 * Returns 'void' when the market or outcome is not recognised, so an unknown
 * market can never destroy a bankroll by being assumed lost.
 */
export function resolveBet({ market, outcome, homeGoals, awayGoals }: SettleInput): SettlementStatus {
  const o = normalise(outcome);
  const totalGoals = homeGoals + awayGoals;
  const bothScored = homeGoals > 0 && awayGoals > 0;
  const outcome1x2: 'Home Win' | 'Draw' | 'Away Win' =
    homeGoals > awayGoals ? 'Home Win' : homeGoals < awayGoals ? 'Away Win' : 'Draw';

  // --- 1X2 / moneyline ---
  if (ONE_X_TWO.test(o)) {
    const label = o.replace(/\b\w/g, (c) => c.toUpperCase()) as 'Home Win' | 'Draw' | 'Away Win';
    return label === outcome1x2 ? 'won' : 'lost';
  }

  // --- Over / Under totals (any line) ---
  const overMatch = o.match(/^over (\d+(?:\.\d+)?)$/);
  const underMatch = o.match(/^under (\d+(?:\.\d+)?)$/);
  if (overMatch || underMatch) {
    const line = goalLine(o);
    if (line === null) return 'void';
    // A whole-number line can push (e.g. total 3 on a 3.0 line).
    if (totalGoals === line) return 'void';
    const over = totalGoals > line;
    if (overMatch) return over ? 'won' : 'lost';
    return over ? 'lost' : 'won';
  }

  // --- Both teams to score ---
  if (/^(btts|both teams to score)\b/.test(o)) {
    const wantsYes = !/no\b/.test(o);
    return bothScored === wantsYes ? 'won' : 'lost';
  }

  // --- Draw no bet: stake returned on a draw ---
  if (/^draw no bet\b/.test(o) || /\bdnb\b/.test(o)) {
    if (outcome1x2 === 'Draw') return 'void';
    const wantsHome = /home|1\b/.test(o) && !/away|2\b/.test(o);
    return (wantsHome ? 'Home Win' : 'Away Win') === outcome1x2 ? 'won' : 'lost';
  }

  // --- Explicit market hint with an unrecognised label ---
  // Fall through to void rather than asserting a loss.
  return 'void';
}
