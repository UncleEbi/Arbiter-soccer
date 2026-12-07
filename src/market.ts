// Market price maths shared by value betting, the digest and the API.
//
// A bookmaker's decimal prices are not probabilities: they sum to more than 100%
// because of the margin (overround). Comparing a model against raw 1/odds therefore
// understates the true implied probability and manufactures edges. Everything here
// removes the margin first.

export interface ThreeWayOdds {
  home: number;
  draw: number;
  away: number;
}

export interface FairPrices {
  home: number;
  draw: number;
  away: number;
  /** Total implied probability before removal, e.g. 1.06 for a 6% margin. */
  overround: number;
  /** Margin as a fraction of the overround, e.g. 0.0566 for 6%. */
  margin: number;
}

/**
 * Remove the bookmaker margin proportionally.
 *
 * Proportional (a.k.a. basic/multiplicative) de-vigging divides each implied
 * probability by their sum. It is the standard, transparent method and is exact
 * for balanced books; the documented limitation is that it assumes the margin is
 * spread evenly, which slightly overstates longshots.
 */
export function devigThreeWay(odds: ThreeWayOdds): FairPrices | null {
  if (!(odds.home > 1) || !(odds.draw > 1) || !(odds.away > 1)) return null;

  const rawHome = 1 / odds.home;
  const rawDraw = 1 / odds.draw;
  const rawAway = 1 / odds.away;
  const overround = rawHome + rawDraw + rawAway;

  if (!Number.isFinite(overround) || overround <= 0) return null;

  return {
    home: (rawHome / overround) * 100,
    draw: (rawDraw / overround) * 100,
    away: (rawAway / overround) * 100,
    overround,
    margin: overround - 1,
  };
}

/** Fair decimal price implied by a probability in percent. */
export function probabilityToFairOdds(probPercent: number): number | null {
  if (!(probPercent > 0) || !(probPercent < 100)) return null;
  return 100 / probPercent;
}

export interface OddsSanityIssue {
  field: string;
  message: string;
}

/**
 * Reject prices that cannot be real. Guarding here stops a typo (a missing
 * decimal point, two prices swapped) from producing fake value across the app.
 */
export function validateThreeWayOdds(odds: ThreeWayOdds, maxOverround = 1.25): OddsSanityIssue[] {
  const issues: OddsSanityIssue[] = [];

  for (const [field, value] of Object.entries(odds)) {
    if (!Number.isFinite(value) || value <= 1) {
      issues.push({ field, message: `${field} price must be greater than 1.0` });
    } else if (value > 1000) {
      issues.push({ field, message: `${field} price of ${value} is implausibly long` });
    }
  }
  if (issues.length > 0) return issues;

  const overround = 1 / odds.home + 1 / odds.draw + 1 / odds.away;
  // A fair book sits near 1.00-1.10. Below 1.00 is an arbitrage that does not
  // exist in practice; well above 1.25 means a price is missing a digit.
  if (overround < 1.0) {
    issues.push({ field: 'overround', message: `Prices sum to ${(overround * 100).toFixed(1)}% — below 100%, impossible for a book` });
  } else if (overround > maxOverround) {
    issues.push({ field: 'overround', message: `Prices sum to ${(overround * 100).toFixed(1)}% — margin too large, likely a typo` });
  }
  return issues;
}
