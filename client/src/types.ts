export type Sport = 'soccer' | 'basketball' | 'hockey' | 'tennis';

export interface Scoreline {
  score: string;
  probability: number;
}

export interface RecommendedMarket {
  market: string;
  prediction: string;
  probability: number;
  confidence: 'Very High' | 'High' | 'Moderate';
  reasoning: string;
}

export interface Prediction {
  sport?: Sport;
  expectedGoals?: { home: number; away: number; total: number };
  expectedPoints?: { home: number; away: number; total: number };
  outcomeProbabilities?: {
    homeWin: number;
    draw: number;
    awayWin: number;
    over25?: number;
    under25?: number;
    bttsYes?: number;
    bttsNo?: number;
  };
  doubleChance?: { homeOrDraw: number; homeOrAway: number; drawOrAway: number };
  totals?: Record<string, number>;
  btts?: { yes: number; no: number };
  drawNoBet?: { homeDNB: number; awayDNB: number };
  cleanSheets?: {
    homeCleanSheet: number;
    awayCleanSheet: number;
    homeToScore: number;
    awayToScore: number;
  };
  halfTime?: {
    htHomeWin: number;
    htDraw: number;
    htAwayWin: number;
    htOver05: number;
    htUnder05: number;
  };
  topScorelines?: Scoreline[];
  // Basketball
  spreadPrediction?: {
    favoredTeam: string;
    projectedSpread: number;
    coverProbabilities: { homeCover: number; awayCover: number };
  };
  moneylineProbabilities?: { homeWin: number; awayWin: number };
  quarters?: { q1Expected: { home: number; away: number; total: number }; firstHalfExpected: { home: number; away: number; total: number } };
  // Hockey
  regulation60m?: { homeWin: number; draw: number; awayWin: number };
  moneylineOverall?: { homeWin: number; awayWin: number };
  puckLine?: { homeCover15: number; awayCover15: number };
  // Tennis
  matchWinner?: { player1Prob: number; player2Prob: number };
  setBetting?: { twoZero: number; twoOne: number; oneTwo: number; zeroTwo: number };
  totalGames?: { line: number; overProb: number; underProb: number };
  firstSetWinner?: { player1Prob: number; player2Prob: number };

  predictedWinner: string;
  confidenceRating: 'Very High' | 'High' | 'Moderate' | 'Low (Toss-up)';
  recommendedMarkets: RecommendedMarket[];
  keyInsights: string[];
}

export interface Lineup {
  formation: string;
  status: 'Confirmed' | 'Predicted';
  keyPlayers: string[];
  absentees: string[];
  tacticalStyle: string;
}

export interface MatchStats {
  homeForm: Array<'W' | 'D' | 'L'>;
  awayForm: Array<'W' | 'D' | 'L'>;
  homeAvgScored: number;
  homeAvgConceded: number;
  awayAvgScored: number;
  awayAvgConceded: number;
  homeCleanSheetPct: number;
  awayCleanSheetPct: number;
  h2hSummary: string;
}

export interface Odds {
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

export interface Match {
  fixtureId: number;
  sport: Sport;
  country: string;
  homeTeam: string;
  awayTeam: string;
  kickoffDate: string;
  league: string;
  venue: string;
  round?: string;
  status: 'scheduled' | 'live' | 'finished';
  lineupInfo?: { home: Lineup; away: Lineup };
  stats?: MatchStats;
  odds?: Odds;
}

export interface PredictionRow extends Match {
  prediction: Prediction;
}

export interface ValueBet {
  market: '1X2' | 'Totals' | 'BTTS';
  outcome: string;
  modelProbability: number;
  odds: number;
  impliedProbability: number;
  /** Market probability with the bookmaker margin removed. */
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

export interface ValueAnalysis {
  valueBets: ValueBet[];
  bestValueBet: ValueBet | null;
  hasValue: boolean;
  summary: { totalEvaluated: number; valueOpportunitiesFound: number; bankroll: number };
}

export interface ValueOpportunity {
  fixtureId: number;
  match: string;
  kickoffDate: string;
  league: string;
  status: string;
  prediction: Prediction;
  valueAnalysis: ValueAnalysis;
}

export interface FeedStatus {
  activeProvider: string;
  autoSyncEnabled: boolean;
  autoSyncIntervalSec: number;
  lastSyncTimestamp: string | null;
  lastSyncResult: { source: string; fixturesAdded: number; fixturesUpdated: number; message: string } | null;
  totalManagedFixtures: number;
  availableProviders: Array<{ id: string; name: string; requiresKey: boolean; hasKeyConfigured: boolean }>;
}

export interface RatingItem {
  team: string;
  normalizedName: string;
  sport: Sport;
  homeAttack: number;
  awayAttack: number;
  homeDefence: number;
  awayDefence: number;
  homeAdvantage: number;
  matchesAnalyzed: number;
  lastUpdated: string;
  formTrend: 'improving' | 'declining' | 'stable';
  history: Array<{
    date: string;
    opponent: string;
    venue: 'home' | 'away';
    score: string;
    attackRating: number;
    defenceRating: number;
  }>;
}

export interface CalibrationBin {
  binIndex: number;
  range: string;
  minProb: number;
  maxProb: number;
  sampleCount: number;
  predictedAvg: number;
  empiricalWinRate: number;
  calibrationGap: number;
  status: 'well-calibrated' | 'overconfident' | 'underconfident' | 'sparse';
}

export interface CalibrationMetrics {
  totalPredictions: number;
  brierScore: number;
  brierSkillScore: number;
  expectedCalibrationError: number;
  maxCalibrationError: number;
  logLoss: number;
  calibrationQuality: 'Exceptional' | 'Strong' | 'Moderate' | 'Needs Tuning';
  bins: CalibrationBin[];
  bySport: Record<string, { count: number; brierScore: number; ece: number }>;
}

export interface MarketLearningStatus {
  market: string;
  label: string;
  samples: number;
  hits: number;
  misses: number;
  predictedAvg: number;
  actualRate: number;
  bias: number;
  adjustment: number;
  shiftAt50: number;
}

export interface LearningStatus {
  totalSamples: number;
  ready: boolean;
  markets: MarketLearningStatus[];
}

export interface ReplayMarketResult {
  market: string;
  label: string;
  samples: number;
  rawHitRate: number;
  correctedHitRate: number;
  rawBrier: number;
  correctedBrier: number;
  rawAvgProb: number;
  correctedAvgProb: number;
}

export interface ReplayHeadlineResult {
  key: string;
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
  warmup: number;
  markets: ReplayMarketResult[];
  summary: ReplayHeadlineResult[];
}

export interface Bet {
  id: string;
  fixtureId: number;
  match: string;
  market: string;
  outcome: string;
  modelProb: number;
  odds: number;
  impliedProb: number;
  edgePercent: number;
  expectedValue: number;
  stake: number;
  stakePercent: number;
  status: 'pending' | 'won' | 'lost' | 'void';
  pnl: number;
  placedAt: string;
  settledAt?: string;
  actualScore?: string;
}

export interface JournalStats {
  initialBankroll: number;
  currentBankroll: number;
  netProfit: number;
  roiPercent: number;
  totalBets: number;
  pendingBets: number;
  settledBets: number;
  wonBets: number;
  lostBets: number;
  voidBets: number;
  winRate: number;
  totalStaked: number;
  totalReturned: number;
  maxDrawdownPercent: number;
  maxDrawdownAmount: number;
  brierScore: number | null;
  equityCurve: Array<{ betId: string; bankroll: number; pnl: number; timestamp: string }>;
}

export interface BacktestBet {
  fixtureId: number;
  match: string;
  chosenOutcome: string;
  actualResult: string;
  score: string;
  modelProb: number;
  odds: number;
  edgePercent: number;
  expectedValue: number;
  stake: number;
  won: boolean;
  pnl: number;
  bankrollAfter: number;
}

export interface BacktestResult {
  initialBankroll: number;
  finalBankroll: number;
  netProfit: number;
  roiPercent: number;
  totalMatchesAnalyzed: number;
  betsPlaced: number;
  betsWon: number;
  betsLost: number;
  winRate: number;
  maxDrawdownPercent: number;
  maxDrawdownAmount: number;
  brierScore: number;
  strategyUsed: string;
  equityCurve: Array<{ step: number; bankroll: number; pnl: number }>;
  bets: BacktestBet[];
}

export interface Digest {
  generatedAt: string;
  targetDate: string;
  totalMatchesAnalyzed: number;
  sportsIncluded: Sport[];
  topBankerPicks: Array<{
    fixtureId: number;
    match: string;
    sport: Sport;
    league: string;
    kickoffDate: string;
    market: string;
    prediction: string;
    probability: number;
    confidence: string;
    reasoning: string;
  }>;
  topValueAnomalies: Array<{
    fixtureId: number;
    match: string;
    sport: Sport;
    league: string;
    prediction: string;
    modelProb: number;
    marketOdds: number;
    impliedProb: number;
    edgePercent: number;
  }>;
  tacticalKeyAlerts: Array<{ match: string; alert: string }>;
  markdownBrief: string;
}
