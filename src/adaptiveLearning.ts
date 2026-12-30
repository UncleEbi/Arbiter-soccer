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

import { SportType, PredictionResult, MarketAdjustments, applyLogitShift } from './model';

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

/** One settled match, kept so the learner can be replayed walk-forward. */
export interface SettledMatchRecord {
  sport: SportType;
  date: string;
  homeGoals: number;
  awayGoals: number;
  /** Raw (unadjusted) pre-match probabilities, in percent. */
  homeWin: number;
  draw: number;
  awayWin: number;
  over15: number;
  over25: number;
  over35: number;
  bttsYes: number;
}

export interface ReplayMarketResult {
  market: LearnedMarket;
  label: string;
  samples: number;
  /** Share of calls that matched the result (%) for raw vs corrected. */
  rawHitRate: number;
  correctedHitRate: number;
  /** Brier score on the raw vs corrected probability (lower is better). */
  rawBrier: number;
  correctedBrier: number;
  /** Average probability (%) assigned to the called side. */
  rawAvgProb: number;
  correctedAvgProb: number;
}

export interface ReplayHeadlineResult {
  key: 'over15' | 'btts' | 'straightWin';
  label: string;
  samples: number;
  rawHitRate: number;
  correctedHitRate: number;
  rawBrier: number;
  correctedBrier: number;
  rawAvgProb: number;
  correctedAvgProb: number;
}

export interface LearningBacktestResult {
  matches: number;
  ready: boolean;
  /** Results that must pass before a correction starts. */
  warmup: number;
  markets: ReplayMarketResult[];
  summary: ReplayHeadlineResult[];
}

export interface LearningSnapshot {
  samples: MarketSample[];
  history: SettledMatchRecord[];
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
  private history: SettledMatchRecord[] = [];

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

    if (
      oc &&
      totals &&
      btts &&
      [oc.homeWin, oc.draw, oc.awayWin, totals.over15, totals.over25, totals.over35, btts.yes].every(
        (v) => typeof v === 'number' && Number.isFinite(v),
      )
    ) {
      this.history.push({
        sport,
        date,
        homeGoals,
        awayGoals,
        homeWin: oc.homeWin,
        draw: oc.draw,
        awayWin: oc.awayWin,
        over15: totals.over15,
        over25: totals.over25,
        over35: totals.over35,
        bttsYes: btts.yes,
      });
      if (this.history.length > MAX_STORED) this.history = this.history.slice(-MAX_STORED);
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

  /**
   * Walk-forward replay of settled matches. For each match, the corrected view
   * is built only from earlier matches, scored against the result, and only
   * then is the result learned. Raw and corrected numbers use the same matches.
   */
  public evaluateBacktest(): LearningBacktestResult {
    const engine = new AdaptiveLearningEngine();
    type Bucket = { n: number; rawHits: number; corrHits: number; rawBrier: number; corrBrier: number; rawP: number; corrP: number };
    const empty = (): Bucket => ({ n: 0, rawHits: 0, corrHits: 0, rawBrier: 0, corrBrier: 0, rawP: 0, corrP: 0 });
    const buckets = new Map<LearnedMarket, Bucket>(LEARNED_MARKETS.map((m) => [m, empty()]));
    const straight = empty();

    const addBinary = (b: Bucket, rawPct: number, corrPct: number, actual: boolean) => {
      const rawP = rawPct / 100;
      const corrP = corrPct / 100;
      const y = actual ? 1 : 0;
      b.n += 1;
      if ((rawPct >= 50) === actual) b.rawHits += 1;
      if ((corrPct >= 50) === actual) b.corrHits += 1;
      b.rawBrier += (rawP - y) ** 2;
      b.corrBrier += (corrP - y) ** 2;
      b.rawP += rawPct;
      b.corrP += corrPct;
    };

    type Outcome = 'homeWin' | 'draw' | 'awayWin';
    const pick = (home: number, draw: number, away: number): Outcome =>
      home >= away && home >= draw ? 'homeWin' : away >= home && away >= draw ? 'awayWin' : 'draw';

    for (const rec of this.history) {
      const adj = engine.getAdjustments();
      const sHome = applyLogitShift(rec.homeWin, adj.homeWin ?? 0);
      const sDraw = applyLogitShift(rec.draw, adj.draw ?? 0);
      const sAway = applyLogitShift(rec.awayWin, adj.awayWin ?? 0);
      const sSum = sHome + sDraw + sAway;
      const corrected = {
        homeWin: sSum > 0 ? (sHome / sSum) * 100 : rec.homeWin,
        draw: sSum > 0 ? (sDraw / sSum) * 100 : rec.draw,
        awayWin: sSum > 0 ? (sAway / sSum) * 100 : rec.awayWin,
        over15: applyLogitShift(rec.over15, adj.over15 ?? 0),
        over25: applyLogitShift(rec.over25, adj.over25 ?? 0),
        over35: applyLogitShift(rec.over35, adj.over35 ?? 0),
        bttsYes: applyLogitShift(rec.bttsYes, adj.bttsYes ?? 0),
      };
      const raw: Record<LearnedMarket, number> = {
        homeWin: rec.homeWin,
        draw: rec.draw,
        awayWin: rec.awayWin,
        over15: rec.over15,
        over25: rec.over25,
        over35: rec.over35,
        bttsYes: rec.bttsYes,
      };
      const totalGoals = rec.homeGoals + rec.awayGoals;
      const actualOutcome: Outcome =
        rec.homeGoals > rec.awayGoals ? 'homeWin' : rec.homeGoals < rec.awayGoals ? 'awayWin' : 'draw';
      const actual: Record<LearnedMarket, boolean> = {
        homeWin: actualOutcome === 'homeWin',
        draw: actualOutcome === 'draw',
        awayWin: actualOutcome === 'awayWin',
        over15: totalGoals > 1.5,
        over25: totalGoals > 2.5,
        over35: totalGoals > 3.5,
        bttsYes: rec.homeGoals > 0 && rec.awayGoals > 0,
      };

      for (const market of LEARNED_MARKETS) {
        addBinary(buckets.get(market)!, raw[market], corrected[market], actual[market]);
      }

      // Straight win: the 1X2 pick. Brier is averaged over the three outcomes.
      const rawPick = pick(rec.homeWin, rec.draw, rec.awayWin);
      const corrPick = pick(corrected.homeWin, corrected.draw, corrected.awayWin);
      const oneHot = (o: Outcome): [number, number, number] =>
        o === 'homeWin' ? [1, 0, 0] : o === 'draw' ? [0, 1, 0] : [0, 0, 1];
      const y3 = oneHot(actualOutcome);
      const raw3 = [rec.homeWin / 100, rec.draw / 100, rec.awayWin / 100];
      const corr3 = [corrected.homeWin / 100, corrected.draw / 100, corrected.awayWin / 100];
      straight.n += 1;
      if (rawPick === actualOutcome) straight.rawHits += 1;
      if (corrPick === actualOutcome) straight.corrHits += 1;
      straight.rawBrier += raw3.reduce((sum, p, i) => sum + (p - y3[i]) ** 2, 0) / 3;
      straight.corrBrier += corr3.reduce((sum, p, i) => sum + (p - y3[i]) ** 2, 0) / 3;
      straight.rawP += raw3[rawPick === 'homeWin' ? 0 : rawPick === 'draw' ? 1 : 2] * 100;
      straight.corrP += corr3[corrPick === 'homeWin' ? 0 : corrPick === 'draw' ? 1 : 2] * 100;

      // Teach the learner only after this match has been scored.
      const prediction = {
        outcomeProbabilities: { homeWin: rec.homeWin, draw: rec.draw, awayWin: rec.awayWin },
        totals: { over15: rec.over15, over25: rec.over25, over35: rec.over35 },
        btts: { yes: rec.bttsYes, no: 100 - rec.bttsYes },
      } as unknown as PredictionResult;
      engine.recordResult({
        sport: rec.sport,
        prediction,
        homeGoals: rec.homeGoals,
        awayGoals: rec.awayGoals,
        date: rec.date,
      });
    }

    const finish = (b: Bucket) => ({
      samples: b.n,
      rawHitRate: b.n > 0 ? parseFloat(((b.rawHits / b.n) * 100).toFixed(1)) : 0,
      correctedHitRate: b.n > 0 ? parseFloat(((b.corrHits / b.n) * 100).toFixed(1)) : 0,
      rawBrier: b.n > 0 ? parseFloat((b.rawBrier / b.n).toFixed(4)) : 0,
      correctedBrier: b.n > 0 ? parseFloat((b.corrBrier / b.n).toFixed(4)) : 0,
      rawAvgProb: b.n > 0 ? parseFloat((b.rawP / b.n).toFixed(1)) : 0,
      correctedAvgProb: b.n > 0 ? parseFloat((b.corrP / b.n).toFixed(1)) : 0,
    });

    const markets: ReplayMarketResult[] = LEARNED_MARKETS.map((market) => ({
      market,
      label: MARKET_LABELS[market],
      ...finish(buckets.get(market)!),
    }));
    const marketBy = new Map(markets.map((m) => [m.market, m]));
    const fromMarket = (market: LearnedMarket, key: ReplayHeadlineResult['key'], label: string): ReplayHeadlineResult => {
      const m = marketBy.get(market)!;
      return {
        key,
        label,
        samples: m.samples,
        rawHitRate: m.rawHitRate,
        correctedHitRate: m.correctedHitRate,
        rawBrier: m.rawBrier,
        correctedBrier: m.correctedBrier,
        rawAvgProb: m.rawAvgProb,
        correctedAvgProb: m.correctedAvgProb,
      };
    };

    return {
      matches: this.history.length,
      ready: this.history.length > MIN_SAMPLES,
      warmup: MIN_SAMPLES,
      markets,
      summary: [
        fromMarket('over15', 'over15', 'Over 1.5 goals'),
        fromMarket('bttsYes', 'btts', 'BTTS / Go-Go (GG)'),
        { key: 'straightWin', label: 'Straight wins (1X2 pick)', ...finish(straight) },
      ],
    };
  }

  public snapshot(): LearningSnapshot {
    return {
      samples: this.samples.map((s) => ({ ...s })),
      history: this.history.map((h) => ({ ...h })),
    };
  }

  public restore(data: unknown): void {
    // Accept the legacy array form (samples only) and the current object form.
    const rawSamples = Array.isArray(data) ? data : data && typeof data === 'object' ? (data as LearningSnapshot).samples : undefined;
    const rawHistory = !Array.isArray(data) && data && typeof data === 'object' ? (data as LearningSnapshot).history : undefined;

    if (Array.isArray(rawSamples)) {
      const valid = rawSamples.filter(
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

    if (Array.isArray(rawHistory)) {
      const valid = rawHistory.filter(
        (h): h is SettledMatchRecord =>
          !!h &&
          typeof h.homeGoals === 'number' &&
          typeof h.awayGoals === 'number' &&
          [h.homeWin, h.draw, h.awayWin, h.over15, h.over25, h.over35, h.bttsYes].every(
            (v) => typeof v === 'number' && Number.isFinite(v),
          ),
      );
      if (valid.length > 0) {
        this.history = valid.map((h) => ({
          sport: h.sport || 'soccer',
          date: h.date || new Date().toISOString(),
          homeGoals: h.homeGoals,
          awayGoals: h.awayGoals,
          homeWin: h.homeWin,
          draw: h.draw,
          awayWin: h.awayWin,
          over15: h.over15,
          over25: h.over25,
          over35: h.over35,
          bttsYes: h.bttsYes,
        })).slice(-MAX_STORED);
      }
    }
  }
}

export const adaptiveLearningEngine = new AdaptiveLearningEngine();
