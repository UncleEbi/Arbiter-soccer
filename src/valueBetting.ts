// Value Betting & Kelly Staking Engine

import { OutcomeProbabilities } from './model';
import { devigThreeWay } from './market';

export interface MarketOdds {
  home: number;
  draw: number;
  away: number;
  over25?: number;
  under25?: number;
  bttsYes?: number;
  bttsNo?: number;
  bookmaker?: string;
  lastUpdated?: string;
}

export interface ValueBet {
  market: '1X2' | 'Totals' | 'BTTS';
  outcome: string;
  modelProbability: number;
  odds: number;
  impliedProbability: number;
  /** Market probability after removing the bookmaker margin. Equals impliedProbability when no fair line was supplied. */
  fairProbability: number;
  edgePercent: number;
  expectedValue: number;
  kellyFraction: number;
  kellyHalfFraction: number;
  kellyQuarterFraction: number;
  isValueBet: boolean;
  confidence: 'High' | 'Medium' | 'Low' | 'None';
  recommendedStake: number;
  recommendedStakePercent: number;
}

export interface ValueBetAnalysis {
  valueBets: ValueBet[];
  bestValueBet: ValueBet | null;
  hasValue: boolean;
  summary: {
    totalEvaluated: number;
    valueOpportunitiesFound: number;
    bankroll: number;
  };
}

export function oddsToImpliedProb(odds: number): number {
  if (odds <= 1.0) return 1.0;
  return 1 / odds;
}

export function calculateEV(modelProb: number, odds: number): number {
  if (odds <= 1.0 || modelProb <= 0) return -1;
  // EV = (prob * (odds - 1)) - ((1 - prob) * 1) = prob * odds - 1
  return modelProb * odds - 1;
}

export function calculateKellyFraction(modelProb: number, odds: number): number {
  if (odds <= 1.0 || modelProb <= 0) return 0;
  const b = odds - 1; // net fractional odds
  const p = modelProb;
  const q = 1 - modelProb;
  const f = (b * p - q) / b;
  if (f <= 0) return 0;
  return Math.min(f, 0.25); // Cap full Kelly at 25% max for prudent risk ceiling
}

export function evaluateSingleBet(
  market: '1X2' | 'Totals' | 'BTTS',
  outcome: string,
  modelProbPercent: number,
  odds: number,
  bankroll: number = 1000,
  maxBankrollStakePct: number = 0.05,
  fairProbPercent?: number
): ValueBet {
  const modelProb = modelProbPercent / 100;
  const implied = oddsToImpliedProb(odds);
  // Edge is measured against the margin-free price when one is supplied.
  // Raw 1/odds includes the bookmaker's overround, which understates the market's
  // true view and inflates every edge by roughly the margin.
  const referenceProb = fairProbPercent !== undefined ? fairProbPercent / 100 : implied;
  const edge = modelProb - referenceProb;
  const ev = calculateEV(modelProb, odds);
  const kelly = calculateKellyFraction(modelProb, odds);
  const kellyHalf = kelly * 0.5;
  const kellyQuarter = kelly * 0.25;

  const isValueBet = ev >= 0.015 && edge >= 0.01; // Minimum 1.5% EV and 1% edge

  let confidence: 'High' | 'Medium' | 'Low' | 'None' = 'None';
  if (isValueBet) {
    if (ev >= 0.06 && edge >= 0.04) {
      confidence = 'High';
    } else if (ev >= 0.03 && edge >= 0.02) {
      confidence = 'Medium';
    } else {
      confidence = 'Low';
    }
  }

  // Recommended stake: Half-Kelly with maximum bankroll stake cap (e.g. 5%)
  const cappedFraction = Math.min(kellyHalf, maxBankrollStakePct);
  const recommendedStake = isValueBet
    ? Math.max(1, parseFloat((bankroll * cappedFraction).toFixed(2)))
    : 0;

  return {
    market,
    outcome,
    modelProbability: parseFloat(modelProbPercent.toFixed(2)),
    odds: parseFloat(odds.toFixed(2)),
    impliedProbability: parseFloat((implied * 100).toFixed(2)),
    fairProbability: parseFloat((referenceProb * 100).toFixed(2)),
    edgePercent: parseFloat((edge * 100).toFixed(2)),
    expectedValue: parseFloat(ev.toFixed(4)),
    kellyFraction: parseFloat((kelly * 100).toFixed(2)),
    kellyHalfFraction: parseFloat((kellyHalf * 100).toFixed(2)),
    kellyQuarterFraction: parseFloat((kellyQuarter * 100).toFixed(2)),
    isValueBet,
    confidence,
    recommendedStake,
    recommendedStakePercent: parseFloat((cappedFraction * 100).toFixed(2)),
  };
}

export function identifyValueBets(
  modelProbs: OutcomeProbabilities,
  odds?: MarketOdds,
  bankroll: number = 1000
): ValueBetAnalysis | null {
  if (!odds || odds.home <= 1 || odds.draw <= 1 || odds.away <= 1) {
    return null;
  }

  const evaluations: ValueBet[] = [];

  // Remove the bookmaker margin before comparing. Without this, a 5% overround
  // makes every selection look ~5% better than the market really believes.
  const fair = devigThreeWay({ home: odds.home, draw: odds.draw, away: odds.away });

  // 1X2 Market
  evaluations.push(evaluateSingleBet('1X2', 'Home Win', modelProbs.homeWin, odds.home, bankroll, 0.05, fair?.home));
  evaluations.push(evaluateSingleBet('1X2', 'Draw', modelProbs.draw, odds.draw, bankroll, 0.05, fair?.draw));
  evaluations.push(evaluateSingleBet('1X2', 'Away Win', modelProbs.awayWin, odds.away, bankroll, 0.05, fair?.away));

  // Over/Under 2.5: the pair is its own two-way book, so de-vig it as one.
  const totalsFair =
    odds.over25 && odds.under25 && odds.over25 > 1 && odds.under25 > 1
      ? (() => {
          const o = 1 / odds.over25;
          const u = 1 / odds.under25;
          const sum = o + u;
          return { over: (o / sum) * 100, under: (u / sum) * 100 };
        })()
      : null;
  if (odds.over25 && odds.over25 > 1 && modelProbs.over25 !== undefined) {
    evaluations.push(evaluateSingleBet('Totals', 'Over 2.5', modelProbs.over25, odds.over25, bankroll, 0.05, totalsFair?.over));
  }
  if (odds.under25 && odds.under25 > 1 && modelProbs.under25 !== undefined) {
    evaluations.push(evaluateSingleBet('Totals', 'Under 2.5', modelProbs.under25, odds.under25, bankroll, 0.05, totalsFair?.under));
  }

  // BTTS, likewise a two-way book.
  const bttsFair =
    odds.bttsYes && odds.bttsNo && odds.bttsYes > 1 && odds.bttsNo > 1
      ? (() => {
          const y = 1 / odds.bttsYes;
          const n = 1 / odds.bttsNo;
          const sum = y + n;
          return { yes: (y / sum) * 100, no: (n / sum) * 100 };
        })()
      : null;
  if (odds.bttsYes && odds.bttsYes > 1 && modelProbs.bttsYes !== undefined) {
    evaluations.push(evaluateSingleBet('BTTS', 'BTTS Yes', modelProbs.bttsYes, odds.bttsYes, bankroll, 0.05, bttsFair?.yes));
  }
  if (odds.bttsNo && odds.bttsNo > 1 && modelProbs.bttsNo !== undefined) {
    evaluations.push(evaluateSingleBet('BTTS', 'BTTS No', modelProbs.bttsNo, odds.bttsNo, bankroll, 0.05, bttsFair?.no));
  }

  const valueBets = evaluations.filter((v) => v.isValueBet).sort((a, b) => b.expectedValue - a.expectedValue);
  const bestValueBet = valueBets.length > 0 ? valueBets[0] : null;

  return {
    valueBets: evaluations,
    bestValueBet,
    hasValue: valueBets.length > 0,
    summary: {
      totalEvaluated: evaluations.length,
      valueOpportunitiesFound: valueBets.length,
      bankroll,
    },
  };
}
