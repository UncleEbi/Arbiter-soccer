// Adaptive Learning Engine
//
// Watches settled results market by market (1X2 straight wins, Over 1.5, Over 2.5,
// Over 3.5, BTTS / Go-Go). When the model is repeatedly wrong on a market, the
// observed hit rate falls below the predicted average. The engine turns that gap
// into a damped logit shift that corrects future predictions for that market.
//
// Corrections are computed from RAW model probabilities (before any shift), so
// applying the shift never double-counts previous corrections. Recently settled
// results carry the most weight because only the latest window is used.

import { SportType, PredictionResult, MarketAdjustments } from './model';

export type LearnedMarket = 'homeWin' | 'draw' | 'awayWin' | 'over15' | 'over25' | 'over35' | 'bttsYes';

export const LEARNED_MARKETS: LearnedMarket[] = [
  'homeWin',
  'draw',
  'awayWin',
  'over15',
  'over25',
  'over35',
  'bttsYes',
];

export const MARKET_LABELS: Record<LearnedMarket, string> = {
  homeWin: 'Home win (1)',
  draw: 'Draw (X)',
  awayWin: 'Away win (2)',
  over15: 'Over 1.5 goals',
  over25: 'Over 2.5 goals',
  over35: 'Over 3.5 goals',
  bttsYes: 'BTTS / Go-Go (GG)',
};

export interface MarketSample {
  market: LearnedMarket;
  sport: SportType;
  /** Raw model probability (%) when the match was predicted. */
  predictedProb: number;
  /** True when the predicted event actually happened. */
  actual: boolean;
  date: string;
}

export interface MarketLearningStatus {
  market: LearnedMarket;
  label: string;
  samples: number;
  hits: number;
  misses: number;
  predictedAvg: number;
  actualRate: number;
  /** actualRate - predictedAvg in percentage points (negative = overconfident). */
  bias: number;
  /** Logit shift applied to future predictions for this market. */
  adjustment: number;
  /** Effect of the shift at a 50% probability, in percentage points. */
  shiftAt50: number;
}

export interface LearningStatus {
  totalSamples: number;
  ready: boolean;
  markets: MarketLearningStatus[];
}

// Tunables. Chosen to correct clear drift without overreacting to small samples.
const RECENT_WINDOW = 60; // results considered per market
const MIN_SAMPLES = 5; // no correction before this many results
const PRIOR_WEIGHT = 8; // pseudo-counts pulling the observed rate toward the model
const MAX_SHIFT = 0.7; // strongest allowed logit shift (~17 pts at 50%)
const MAX_STORED = 400; // samples kept per market for persistence

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function logit(p: number): number {
  const c = clamp(p, 0.01, 0.99);
  return Math.log(c / (1 - c));
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

export class AdaptiveLearningEngine {
  private samples: MarketSample[] = [];

  /**
   * Learn from a settled match. Pass the RAW (unadjusted) pre-match prediction so
   * the stored probabilities are always the base model's view.
   */
  public recordResult(input: {
    sport: SportType;
    prediction: PredictionResult;
    homeGoals: number;
    awayGoals: number;
    date?: string;
  }): MarketSample[] {
    const { sport, prediction, homeGoals, awayGoals } = input;
    const oc = prediction.outcomeProbabilities;
    const totals = prediction.totals;
    const btts = prediction.btts;
    const date = input.date || new Date().toISOString();
    const totalGoals = homeGoals + awayGoals;

    const rows: Array<[LearnedMarket, number | undefined, boolean]> = [
      ['homeWin', oc?.homeWin, homeGoals > awayGoals],
      ['draw', oc?.draw, homeGoals === awayGoals],
      ['awayWin', oc?.awayWin, homeGoals < awayGoals],
      ['over15', totals?.over15, totalGoals > 1.5],
      ['over25', totals?.over25, totalGoals > 2.5],
      ['over35', totals?.over35, totalGoals > 3.5],
      ['bttsYes', btts?.yes, homeGoals > 0 && awayGoals > 0],
    ];

    const added: MarketSample[] = [];
    for (const [market, prob, actual] of rows) {
      if (typeof prob !== 'number' || !Number.isFinite(prob)) continue;
      const sample: MarketSample = {
        market,
        sport,
        predictedProb: parseFloat(clamp(prob, 0.1, 99.9).toFixed(2)),
        actual,
        date,
      };
      this.samples.push(sample);
      added.push(sample);
    }

    this.prune();
    return added;
  }

  private prune(): void {
    const counts = new Map<LearnedMarket, number>();
    for (const s of this.samples) counts.set(s.market, (counts.get(s.market) || 0) + 1);
    const excess = new Map<LearnedMarket, number>();
    for (const [market, count] of counts) {
      if (count > MAX_STORED) excess.set(market, count - MAX_STORED);
    }
    if (excess.size === 0) return;
    this.samples = this.samples.filter((s) => {
      const left = excess.get(s.market) || 0;
      if (left > 0) {
        excess.set(s.market, left - 1);
        return false;
      }
      return true;
    });
  }

  private recentSamples(market: LearnedMarket): MarketSample[] {
    return this.samples.filter((s) => s.market === market).slice(-RECENT_WINDOW);
  }

  /** Damped logit shift that moves the predicted average toward the observed rate. */
  private computeShift(samples: MarketSample[]): number {
    const n = samples.length;
    if (n < MIN_SAMPLES) return 0;

    const predictedAvg = samples.reduce((sum, s) => sum + s.predictedProb, 0) / n / 100;
    const wins = samples.reduce((sum, s) => sum + (s.actual ? 1 : 0), 0);

    const avgClamped = clamp(predictedAvg, 0.01, 0.99);
    // Shrink the observed hit rate toward the model's average so a short unlucky
    // run pulls the correction only part of the way.
    const targetRate = clamp((wins + PRIOR_WEIGHT * avgClamped) / (n + PRIOR_WEIGHT), 0.01, 0.99);
    const rawShift = logit(targetRate) - logit(avgClamped);
    const reliability = n / (n + PRIOR_WEIGHT);
    return clamp(rawShift * reliability, -MAX_SHIFT, MAX_SHIFT);
  }

  /** Logit offsets to apply to the next raw prediction, keyed by market. */
  public getAdjustments(): MarketAdjustments {
    const adjustments: MarketAdjustments = {};
    for (const market of LEARNED_MARKETS) {
      const shift = this.computeShift(this.recentSamples(market));
      adjustments[market] = parseFloat(shift.toFixed(4));
    }
    return adjustments;
  }

  public getStatus(): LearningStatus {
    const markets: MarketLearningStatus[] = LEARNED_MARKETS.map((market) => {
      const samples = this.recentSamples(market);
      const n = samples.length;
      const shift = this.computeShift(samples);
      const predictedAvg = n > 0 ? samples.reduce((sum, s) => sum + s.predictedProb, 0) / n : 0;
      const hits = samples.reduce((sum, s) => sum + (s.actual ? 1 : 0), 0);
      const actualRate = n > 0 ? (hits / n) * 100 : 0;
      const p50 = sigmoid(shift) * 100;
      return {
        market,
        label: MARKET_LABELS[market],
        samples: n,
        hits,
        misses: n - hits,
        predictedAvg: parseFloat(predictedAvg.toFixed(1)),
        actualRate: parseFloat(actualRate.toFixed(1)),
        bias: parseFloat((actualRate - predictedAvg).toFixed(1)),
        adjustment: parseFloat(shift.toFixed(4)),
        shiftAt50: parseFloat((p50 - 50).toFixed(1)),
      };
    });

    return {
      totalSamples: this.samples.length,
      ready: markets.some((m) => m.samples >= MIN_SAMPLES),
      markets,
    };
  }

  public snapshot(): MarketSample[] {
    return this.samples.map((s) => ({ ...s }));
  }

  public restore(data: unknown): void {
    if (!Array.isArray(data)) return;
    const valid = data.filter(
      (s): s is MarketSample =>
        !!s &&
        typeof s.market === 'string' &&
        (LEARNED_MARKETS as string[]).includes(s.market) &&
        typeof s.predictedProb === 'number' &&
        typeof s.actual === 'boolean',
    );
    if (valid.length > 0) {
      this.samples = valid.map((s) => ({
        market: s.market,
        sport: s.sport || 'soccer',
        predictedProb: clamp(s.predictedProb, 0.1, 99.9),
        actual: s.actual,
        date: s.date || new Date().toISOString(),
      }));
      this.prune();
    }
  }
}

export const adaptiveLearningEngine = new AdaptiveLearningEngine();
