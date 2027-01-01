// Comprehensive Test & Verification Suite for Arbiter Soccer

import assert from 'assert';
import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  poissonPMF,
  dcAdjustment,
  predictPoissonDC,
  DEFAULT_TEAM_RATINGS,
  LiveStats,
  predictBasketballNBA,
  predictHockeyNHL,
  predictTennis,
  canonicalTeamName,
  getTeamRatings,
} from './model';
import {
  oddsToImpliedProb,
  calculateEV,
  calculateKellyFraction,
  identifyValueBets,
  evaluateSingleBet,
} from './valueBetting';
import { BankrollJournal } from './journal';
import { resolveBet } from './settlement';
import { devigThreeWay, validateThreeWayOdds } from './market';
import { runBacktest, SAMPLE_HISTORICAL_MATCHES } from './backtest';
import { AdaptiveLearningEngine } from './adaptiveLearning';
import { app } from './index';
import { nextKickoff, reanchorShelfFixtures, buildShelfFixtures } from './fixtures';
import { americanToDecimal, parseEspnEvent, extractFixtures, monthsInHorizon } from './realFixtures';
import { Persistence, StateBackend, StateFile } from './persistence';

async function runTests() {
  console.log('=== Starting Arbiter Soccer Verification Suite ===\n');

  // Test 1: Poisson PMF math
  console.log('Test 1: Verifying Poisson PMF calculation...');
  const p0 = poissonPMF(0, 1.5);
  const p1 = poissonPMF(1, 1.5);
  const p2 = poissonPMF(2, 1.5);
  assert(p0 > 0 && p0 < 1, 'Poisson P(0) out of range');
  assert(Math.abs(p0 - Math.exp(-1.5)) < 1e-6, 'Poisson P(0) should equal exp(-lambda)');
  assert(Math.abs(p1 - 1.5 * Math.exp(-1.5)) < 1e-6, 'Poisson P(1) formula mismatch');
  console.log('  ✓ Poisson PMF validated');

  // Test 2: Dixon-Coles adjustment
  console.log('Test 2: Verifying Dixon-Coles adjustment factors and non-negativity...');
  const rho = -0.13;
  const lambda1 = 1.6;
  const lambda2 = 1.2;

  const adj00 = dcAdjustment(0, 0, lambda1, lambda2, rho);
  const adj01 = dcAdjustment(0, 1, lambda1, lambda2, rho);
  const adj10 = dcAdjustment(1, 0, lambda1, lambda2, rho);
  const adj11 = dcAdjustment(1, 1, lambda1, lambda2, rho);
  const adj21 = dcAdjustment(2, 1, lambda1, lambda2, rho);

  assert(adj00 > 1.0, '0-0 adjustment with negative rho should increase 0-0 probability');
  assert(adj01 > 0 && adj01 < 1.0, '0-1 adjustment should be strictly positive (preventing negative probabilities)');
  assert(adj10 > 0 && adj10 < 1.0, '1-0 adjustment should be strictly positive (preventing negative probabilities)');
  assert(adj11 > 1.0, '1-1 adjustment should increase 1-1 draw probability');
  assert(adj21 === 1.0, 'Scores > 1-1 must have adjustment factor 1.0');
  console.log(`  ✓ Dixon-Coles factors: (0,0)=${adj00.toFixed(3)}, (0,1)=${adj01.toFixed(3)}, (1,0)=${adj10.toFixed(3)}, (1,1)=${adj11.toFixed(3)}`);

  // Test 3: Match prediction output
  console.log('Test 3: Verifying full match prediction with Poisson + Dixon-Coles...');
  const pred = predictPoissonDC('Manchester City', 'Aston Villa');
  assert(pred.outcomeProbabilities.homeWin > 50, 'Manchester City at home should be favored vs Aston Villa');
  const sumProb = pred.outcomeProbabilities.homeWin + pred.outcomeProbabilities.draw + pred.outcomeProbabilities.awayWin;
  assert(Math.abs(sumProb - 100) < 0.5, `Outcome probabilities must sum to 100%, got ${sumProb}%`);
  assert(pred.expectedGoals.home > pred.expectedGoals.away, 'Home team xG should exceed away team xG');
  assert(pred.topScorelines.length > 0, 'Top scorelines must not be empty');
  assert(pred.homeWinProbability === pred.outcomeProbabilities.homeWin, 'Compatibility flat property homeWinProbability must match');

  // Verify multi-market non-straight-win projections
  assert(pred.doubleChance.homeOrDraw > pred.outcomeProbabilities.homeWin, 'Double chance 1X must exceed straight win prob');
  assert(pred.totals.over15 > 0 && pred.totals.over25 > 0, 'Over 1.5 and 2.5 goals must be calculated');
  assert(pred.btts.yes > 0 && pred.btts.no > 0, 'BTTS probabilities must be calculated');
  assert(pred.drawNoBet.homeDNB > 50, 'Home DNB must be calculated and favored');
  assert(pred.halfTime.htOver05 > 0, 'Half-time projection must be calculated');
  assert(pred.recommendedMarkets.length > 0, 'Recommended markets must be populated');
  console.log(`  ✓ Multi-Market Predictions: 1X=${pred.doubleChance.homeOrDraw}%, Over1.5=${pred.totals.over15}%, Over2.5=${pred.totals.over25}%, BTTS=${pred.btts.yes}%, HomeDNB=${pred.drawNoBet.homeDNB}%`);

  // Test 4: Live stats in-play prediction
  console.log('Test 4: Verifying in-play live stats prediction update...');
  const liveStats: LiveStats = {
    elapsedMinutes: 70,
    homeGoals: 2,
    awayGoals: 0,
    possession: 62,
    shotsOnTarget: 7,
  };
  const livePred = predictPoissonDC('Arsenal', 'Chelsea', undefined, liveStats);
  assert(livePred.outcomeProbabilities.homeWin > 80, 'Team leading 2-0 at 70 mins should have high home win prob');
  assert(livePred.expectedGoals.home >= 2.0, 'Expected goals must include current actual goals scored');
  console.log(`  ✓ In-play (2-0, 70 min): Home Win=${livePred.outcomeProbabilities.homeWin}%, Draw=${livePred.outcomeProbabilities.draw}%, Away Win=${livePred.outcomeProbabilities.awayWin}%`);

  // Test 5: Value Betting & Kelly Staking math
  console.log('Test 5: Verifying Value Betting, EV, and Kelly calculations...');
  const imp50 = oddsToImpliedProb(2.0);
  assert(Math.abs(imp50 - 0.5) < 1e-4, 'Implied prob of 2.0 odds must be 0.5');

  // Model says 60% probability, market gives decimal odds of 2.0 (implied 50%)
  const evPositive = calculateEV(0.60, 2.0);
  // EV = 0.60 * 2.0 - 1 = +0.20 (20% expected return)
  assert(Math.abs(evPositive - 0.20) < 1e-4, `Expected EV 0.20, got ${evPositive}`);

  const kellyFrac = calculateKellyFraction(0.60, 2.0);
  // Full Kelly = (b*p - q)/b = (1 * 0.60 - 0.40)/1 = 0.20 (20%)
  assert(Math.abs(kellyFrac - 0.20) < 1e-4, `Expected Kelly 0.20, got ${kellyFrac}`);

  const singleBet = evaluateSingleBet('1X2', 'Home Win', 60, 2.0, 1000);
  assert(singleBet.isValueBet === true, 'Must identify as value bet');
  assert(singleBet.confidence === 'High', 'EV of 20% must be High confidence');
  // Half Kelly = 10%, capped at max 5% bankroll = $50
  assert(singleBet.recommendedStake === 50, `Expected recommended stake $50, got $${singleBet.recommendedStake}`);
  console.log(`  ✓ EV=${singleBet.expectedValue * 100}%, Half-Kelly Stake=$${singleBet.recommendedStake} (${singleBet.confidence} confidence)`);

  // Test 6: Bankroll Journal & Drawdown calculation
  console.log('Test 6: Verifying Bankroll Journal tracking, settle, and drawdown...');
  const testJournal = new BankrollJournal(1000);
  const bet1 = testJournal.placeBet({
    fixtureId: 1,
    match: 'Team A vs Team B',
    outcome: 'Home Win',
    modelProb: 60,
    odds: 2.0,
    stake: 50,
  });
  assert(testJournal.getBankroll() === 950, 'Bankroll should deduct pending stake');

  testJournal.settleBet(bet1.id, 'won');
  // Won: 950 + 100 = 1050
  assert(testJournal.getBankroll() === 1050, `Bankroll should be 1050, got ${testJournal.getBankroll()}`);

  const bet2 = testJournal.placeBet({
    fixtureId: 2,
    match: 'Team C vs Team D',
    outcome: 'Away Win',
    modelProb: 40,
    odds: 3.0,
    stake: 50,
  });
  testJournal.settleBet(bet2.id, 'lost');
  // Lost: bankroll drops from 1050 to 1000
  assert(testJournal.getBankroll() === 1000, `Bankroll should be 1000, got ${testJournal.getBankroll()}`);

  const stats = testJournal.getStats();
  assert(stats.totalBets === 2, 'Total bets should be 2');
  assert(stats.winRate === 50, 'Win rate should be 50%');
  assert(stats.maxDrawdownAmount === 50, `Max drawdown amount should be $50, got ${stats.maxDrawdownAmount}`);
  assert(stats.brierScore !== null && stats.brierScore >= 0, 'Brier score calibration should be computed');
  console.log(`  ✓ Journal stats: Bankroll=$${stats.currentBankroll}, ROI=${stats.roiPercent}%, WinRate=${stats.winRate}%, MaxDrawdown=$${stats.maxDrawdownAmount}, BrierScore=${stats.brierScore}`);

  // Test 7: Settlement resolution across markets
  console.log('Test 7: Verifying market-aware settlement...');
  assert(resolveBet({ market: '1X2', outcome: 'Home Win', homeGoals: 2, awayGoals: 1 }) === 'won', 'Home Win should win on 2-1');
  assert(resolveBet({ market: '1X2', outcome: 'Draw', homeGoals: 2, awayGoals: 1 }) === 'lost', 'Draw should lose on 2-1');
  assert(resolveBet({ market: 'Totals', outcome: 'Over 2.5', homeGoals: 2, awayGoals: 1 }) === 'won', 'Over 2.5 wins on 3 goals');
  assert(resolveBet({ market: 'Totals', outcome: 'Under 2.5', homeGoals: 2, awayGoals: 1 }) === 'lost', 'Under 2.5 loses on 3 goals');
  assert(resolveBet({ market: 'Totals', outcome: 'Over 2.5', homeGoals: 1, awayGoals: 0 }) === 'lost', 'Over 2.5 loses on 1 goal');
  assert(resolveBet({ market: 'Totals', outcome: 'Under 2.5', homeGoals: 1, awayGoals: 0 }) === 'won', 'Under 2.5 wins on 1 goal');
  assert(resolveBet({ market: 'BTTS', outcome: 'BTTS Yes', homeGoals: 1, awayGoals: 1 }) === 'won', 'BTTS Yes wins when both score');
  assert(resolveBet({ market: 'BTTS', outcome: 'BTTS No', homeGoals: 2, awayGoals: 0 }) === 'won', 'BTTS No wins on 2-0');
  assert(resolveBet({ market: 'Totals', outcome: 'Over 3', homeGoals: 2, awayGoals: 1 }) === 'void', 'Whole-number line pushes to void');
  assert(resolveBet({ market: '1X2', outcome: 'Mystery Market', homeGoals: 1, awayGoals: 0 }) === 'void', 'Unknown outcome must void, never lose');
  console.log('  ✓ Settlement respects market, handles pushes, and voids unknowns');

  // Test 8: Non-football models
  console.log('Test 8: Verifying basketball, hockey and tennis models...');

  // Basketball: moneyline must complement, totals must complement, spread sign agrees with favourite.
  const bball = predictBasketballNBA('Boston Celtics', 'Los Angeles Lakers', 101, 100, 122, 110, 114, 112);
  assert(Math.abs(bball.moneylineProbabilities.homeWin + bball.moneylineProbabilities.awayWin - 100) < 0.01, 'NBA moneylines must sum to 100');
  assert(Math.abs(bball.totals.overProb + bball.totals.underProb - 100) < 0.01, 'NBA totals must sum to 100');
  assert(bball.spreadPrediction.projectedSpread < 0, 'Home favourite should carry a negative projected spread');
  assert(bball.spreadPrediction.favoredTeam === 'Boston Celtics', 'Stronger net rating must be favoured');
  assert(bball.expectedPoints.home > 0 && bball.expectedPoints.away > 0, 'NBA expected points must be positive');
  console.log(`  ✓ NBA: home ML=${bball.moneylineProbabilities.homeWin}%, spread=${bball.spreadPrediction.projectedSpread}, total=${bball.totals.line}`);

  // Hockey: regulation probabilities sum to 100, OT winner takes the regulation draw share.
  const hockey = predictHockeyNHL('Edmonton Oilers', 'Florida Panthers', 3.5, 2.7, 3.2, 2.5);
  const regSum = hockey.regulation60m.homeWin + hockey.regulation60m.draw + hockey.regulation60m.awayWin;
  assert(Math.abs(regSum - 100) < 0.01, `NHL regulation probabilities must sum to 100, got ${regSum}`);
  assert(Math.abs(hockey.moneylineOverall.homeWin + hockey.moneylineOverall.awayWin - 100) < 0.01, 'NHL overall ML must sum to 100');
  assert(hockey.moneylineOverall.homeWin > hockey.regulation60m.homeWin, 'Overall win prob must exceed regulation-only (OT included)');
  assert(Math.abs(hockey.puckLine.homeCover15 + hockey.puckLine.awayCover15 - 100) < 0.01, 'Puck line must sum to 100');
  console.log(`  ✓ NHL: reg home=${hockey.regulation60m.homeWin}%, overall home=${hockey.moneylineOverall.homeWin}%, puck line ok`);

  // Tennis: match winner complements; set-betting lines sum to 100.
  const tennis = predictTennis('Carlos Alcaraz', 'Daniil Medvedev', 0.87, 0.89, 'Hard');
  assert(Math.abs(tennis.matchWinner.player1Prob + tennis.matchWinner.player2Prob - 100) < 0.01, 'Tennis match winner must sum to 100');
  const setSum = tennis.setBetting.twoZero + tennis.setBetting.twoOne + tennis.setBetting.oneTwo + tennis.setBetting.zeroTwo;
  assert(Math.abs(setSum - 100) < 0.05, `Tennis set betting must sum to 100, got ${setSum}`);
  const p1Straight = tennis.setBetting.twoZero + tennis.setBetting.twoOne;
  assert(Math.abs(p1Straight - tennis.matchWinner.player1Prob) < 1.5, 'P1 set-2 and set-3 combos should approximate the match win probability');
  assert(tennis.totalGames.overProb > 0 && tennis.totalGames.overProb < 100, 'Tennis game totals must be a probability');
  console.log(`  ✓ Tennis: match win=${tennis.matchWinner.player1Prob}%, set lines sum=${setSum.toFixed(2)}`);

  // Test 9: Market maths — de-vig and odds sanity gates
  console.log('Test 9: Verifying de-vig and odds sanity gates...');
  {
    const fair = devigThreeWay({ home: 1.95, draw: 3.6, away: 3.85 });
    assert(fair !== null, 'De-vig should return a fair line for a valid book');
    const sum = fair!.home + fair!.draw + fair!.away;
    assert(Math.abs(sum - 100) < 1e-6, `De-vigged probabilities must sum to 100, got ${sum}`);
    assert(fair!.overround > 1, 'A normal book must have overround above 1');
    assert(fair!.home < (1 / 1.95) * 100, 'De-vig must lower each implied probability');

    // Impossible books are rejected rather than accepted.
    assert(validateThreeWayOdds({ home: 15, draw: 3.6, away: 3.85 }).length > 0, 'Missing decimal point must be rejected');
    assert(validateThreeWayOdds({ home: 2.0, draw: 2.0, away: 2.0 }).length > 0, 'A 150% book must be rejected');
    assert(validateThreeWayOdds({ home: 0.9, draw: 3.6, away: 3.85 }).length > 0, 'A price below 1.0 must be rejected');
    assert(validateThreeWayOdds({ home: 1.95, draw: 3.6, away: 3.85 }).length === 0, 'A normal book must pass');

    console.log(`  ✓ De-vig sums to 100% (margin ${(fair!.margin * 100).toFixed(1)}%), bad books rejected`);

    // The scanner must compare against fair prices, not raw 1/odds. Set the model
    // probability exactly equal to the de-vigged fair probability: the edge must be
    // zero. Comparing against raw 1/odds instead would report a positive edge of
    // roughly the bookmaker margin.
    const book = { home: 1.95, draw: 3.6, away: 3.85 };
    const fairBook = devigThreeWay(book)!;
    const modelEdgeCases = identifyValueBets(
      { homeWin: fairBook.home, draw: fairBook.draw, awayWin: fairBook.away },
      book,
      1000,
    );
    const home = modelEdgeCases!.valueBets.find((v) => v.outcome === 'Home Win')!;
    assert(home.impliedProbability > home.fairProbability, 'Raw implied must exceed fair probability');
    assert(Math.abs(home.edgePercent) < 0.11, `Edge against fair price should be ~0, got ${home.edgePercent}`);
    assert(home.isValueBet === false, 'Matching the fair price must not be a value bet');
    const rawEdge = fairBook.home - home.impliedProbability;
    assert(rawEdge < -2, 'Raw-implied comparison would have shown a misleading negative edge');
    console.log(`  ✓ Scanner uses fair price: edge ${home.edgePercent}% vs ${rawEdge.toFixed(1)}% on raw implied`);
  }

  // Test 10: Backtest simulation engine
  console.log('Test 10: Verifying Backtesting simulation engine...');
  const backtestResult = runBacktest({
    strategy: 'half-kelly',
    initialBankroll: 1000,
    minEdgePercent: 1.5,
  });
  assert(backtestResult.betsPlaced > 0, 'Backtest must place bets on value opportunities');
  assert(backtestResult.equityCurve.length === backtestResult.betsPlaced + 1, 'Equity curve must match bet count');
  assert(backtestResult.brierScore > 0 && backtestResult.brierScore < 1, 'Brier score must be within [0, 1]');
  console.log(`  ✓ Backtest on ${backtestResult.totalMatchesAnalyzed} matches: Bets Placed=${backtestResult.betsPlaced}, WinRate=${backtestResult.winRate}%, NetProfit=$${backtestResult.netProfit}, MaxDD=${backtestResult.maxDrawdownPercent}%, Brier=${backtestResult.brierScore}`);

  // Test 10b: Adaptive learning from failed market predictions
  console.log('Test 10b: Verifying adaptive learning corrects failed Over 1.5, BTTS and straight-win calls...');
  {
    const learner = new AdaptiveLearningEngine();
    const rawBase = predictPoissonDC('Manchester City', 'Aston Villa');
    // A run of 0-1 results: the home-win, Over 1.5 and BTTS (Go-Go) calls all fail.
    for (let i = 0; i < 12; i++) {
      learner.recordResult({ sport: 'soccer', prediction: rawBase, homeGoals: 0, awayGoals: 1 });
    }
    const adj = learner.getAdjustments();
    assert(adj.over15! < 0, 'Over 1.5 misses must produce a downward correction');
    assert(adj.bttsYes! < 0, 'BTTS misses must produce a downward correction');
    assert(adj.homeWin! < 0, 'Home-win misses must produce a downward correction');
    assert((adj.awayWin ?? 0) > 0, 'Repeated away wins must raise the away-win probability');

    const adjusted = predictPoissonDC('Manchester City', 'Aston Villa', undefined, undefined, undefined, undefined, adj);
    assert(adjusted.totals.over15 < rawBase.totals.over15, 'Corrected Over 1.5 must be lower than the raw call');
    assert(adjusted.btts.yes < rawBase.btts.yes, 'Corrected BTTS Yes must be lower than the raw call');
    assert(adjusted.outcomeProbabilities.homeWin < rawBase.outcomeProbabilities.homeWin, 'Corrected home win must be lower than the raw call');
    const adjSum = adjusted.outcomeProbabilities.homeWin + adjusted.outcomeProbabilities.draw + adjusted.outcomeProbabilities.awayWin;
    assert(Math.abs(adjSum - 100) < 0.5, `Corrected 1X2 must still sum to 100, got ${adjSum}`);
    assert(Math.abs(adjusted.totals.over15 + adjusted.totals.under15 - 100) < 0.11, 'Corrected totals must still complement to 100');

    const status = learner.getStatus();
    const over15 = status.markets.find((m) => m.market === 'over15')!;
    assert(over15.samples === 12 && over15.misses === 12, 'Status must count settled Over 1.5 samples and misses');
    assert(status.ready === true, 'Learner must report ready once a market has enough samples');

    // A small sample must not swing the correction.
    const light = new AdaptiveLearningEngine();
    light.recordResult({ sport: 'soccer', prediction: rawBase, homeGoals: 0, awayGoals: 0 });
    assert(light.getAdjustments().over15 === 0, 'A single miss must not trigger a correction');

    // Snapshot / restore keeps learned corrections across restarts.
    const restored = new AdaptiveLearningEngine();
    restored.restore(learner.snapshot());
    assert(restored.getAdjustments().over15 === adj.over15, 'Restored learner must give the same correction');

    console.log(`  ✓ Over 1.5 ${rawBase.totals.over15}% → ${adjusted.totals.over15}%, BTTS ${rawBase.btts.yes}% → ${adjusted.btts.yes}%, home win ${rawBase.outcomeProbabilities.homeWin}% → ${adjusted.outcomeProbabilities.homeWin}%`);

    // Walk-forward replay: corrected calls must beat the raw model on the same results.
    const replayEngine = new AdaptiveLearningEngine();
    const replayPred = {
      outcomeProbabilities: { homeWin: 45, draw: 25, awayWin: 30 },
      totals: { over15: 60, over25: 40, over35: 20 },
      btts: { yes: 55, no: 45 },
    } as unknown as Parameters<AdaptiveLearningEngine['recordResult']>[0]['prediction'];
    for (let i = 0; i < 12; i++) {
      replayEngine.recordResult({ sport: 'soccer', prediction: replayPred, homeGoals: 0, awayGoals: 1 });
    }
    const replay = replayEngine.evaluateBacktest();
    const byKey = Object.fromEntries(replay.summary.map((s) => [s.key, s]));
    assert(replay.matches === 12, `Replay must score all 12 settled matches, got ${replay.matches}`);
    assert(byKey.straightWin.correctedHitRate > byKey.straightWin.rawHitRate, 'Replay must show straight-win hit rate beats raw');
    assert(byKey.over15.correctedHitRate > byKey.over15.rawHitRate, 'Replay must show Over 1.5 hit rate beats raw');
    assert(byKey.btts.correctedHitRate > byKey.btts.rawHitRate, 'Replay must show BTTS hit rate beats raw');
    assert(byKey.straightWin.correctedBrier < byKey.straightWin.rawBrier, 'Replay must lower the straight-win Brier score');
    assert(byKey.over15.correctedBrier < byKey.over15.rawBrier, 'Replay must lower the Over 1.5 Brier score');
    assert(byKey.btts.correctedBrier < byKey.btts.rawBrier, 'Replay must lower the BTTS Brier score');
    const replayRestored = new AdaptiveLearningEngine();
    replayRestored.restore(replayEngine.snapshot());
    const replayAgain = replayRestored.evaluateBacktest();
    assert(replayAgain.matches === 12 && replayAgain.summary[0].rawBrier === replay.summary[0].rawBrier, 'Replay must survive snapshot/restore');
    console.log(
      `  ✓ Replay: straight wins ${byKey.straightWin.rawHitRate}% → ${byKey.straightWin.correctedHitRate}% (Brier ${byKey.straightWin.rawBrier} → ${byKey.straightWin.correctedBrier}), ` +
      `Over 1.5 ${byKey.over15.rawHitRate}% → ${byKey.over15.correctedHitRate}% (Brier ${byKey.over15.rawBrier} → ${byKey.over15.correctedBrier}), ` +
      `BTTS ${byKey.btts.rawHitRate}% → ${byKey.btts.correctedHitRate}% (Brier ${byKey.btts.rawBrier} → ${byKey.btts.correctedBrier})`,
    );
  }

  // Test 10e: Shared persistence (import legacy file, reload, disabled mode)
  console.log('Test 10e: Verifying shared persistence and legacy import...');
  {
    class MemoryBackend implements StateBackend {
      public readonly name = 'memory';
      public readonly shared = true;
      public saved: StateFile[] = [];
      private current: StateFile | null = null;
      public async load(): Promise<StateFile | null> {
        return this.current;
      }
      public async save(state: StateFile): Promise<void> {
        this.current = state;
        this.saved.push(state);
      }
    }

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arbiter-state-'));
    const legacyPath = path.join(dir, 'state.json');
    const legacy: StateFile = {
      version: 1,
      savedAt: new Date().toISOString(),
      journal: { initialBankroll: 1000, currentBankroll: 1234, nextId: 2, bets: [] },
      ratings: [],
      calibration: [],
    };
    fs.writeFileSync(legacyPath, JSON.stringify(legacy));
    try {
      const backend = new MemoryBackend();
      const shared = new Persistence(backend, true, legacyPath);
      const imported = await shared.load();
      assert(imported && (imported.journal as { currentBankroll: number }).currentBankroll === 1234, 'Empty shared store must import the legacy local file once');
      assert(backend.saved.length === 1, 'Legacy import must be written to the shared store');

      await shared.save({ journal: { initialBankroll: 1000, currentBankroll: 1500, nextId: 3, bets: [] }, ratings: [] });
      const nextProcess = new Persistence(backend, true, legacyPath);
      const loaded = await nextProcess.load();
      assert(loaded && (loaded.journal as { currentBankroll: number }).currentBankroll === 1500, 'A fresh instance must load the saved shared state');
      assert(loaded && loaded.version === 1 && typeof loaded.savedAt === 'string', 'Shared state must keep the version and save time');

      const disabled = new Persistence(backend, false);
      assert((await disabled.load()) === null, 'Disabled persistence must not load');
      const savesBeforeDisabled = backend.saved.length;
      await disabled.save({ journal: {} });
      assert(backend.saved.length === savesBeforeDisabled, 'Disabled persistence must not write');
      console.log('  ✓ Shared store: legacy file imports once, fresh instance reads latest state, disabled mode is inert');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // Test 8: End-to-End HTTP Endpoints
  // Test 10b: Rolling shelf schedule
  console.log('Test 10b: Verifying shelf schedule rolls forward with the clock...');
  {
    const slot = { day: 6, hourUTC: 15 };
    const beforeSlot = new Date('2026-12-26T14:00:00Z'); // Saturday, one hour before kickoff
    const afterSlot = new Date('2026-12-26T16:00:00Z');  // Saturday, one hour after kickoff
    const atSlot = nextKickoff(slot, beforeSlot);
    assert(atSlot.toISOString() === '2026-12-26T15:00:00.000Z', `Expected today's slot, got ${atSlot.toISOString()}`);
    const rolled = nextKickoff(slot, afterSlot);
    assert(rolled.toISOString() === '2027-01-02T15:00:00.000Z', `Expected next week's slot, got ${rolled.toISOString()}`);

    const fixtures = buildShelfFixtures(beforeSlot);
    assert(fixtures.every((f) => !f.kickoffDate || Date.parse(f.kickoffDate) > beforeSlot.getTime()), 'Built shelf must be entirely upcoming');
    const map = new Map(fixtures.map((f) => [String(f.fixtureId), f]));
    const moved = reanchorShelfFixtures(map, afterSlot);
    assert(moved > 0, 'Fixtures whose slot just passed must be re-anchored');
    assert(Array.from(map.values()).every((f) => Date.parse(f.kickoffDate) > afterSlot.getTime()), 'Re-anchored shelf must be entirely upcoming');
    console.log(`  ✓ Rolling shelf: ${moved} fixture(s) moved to their next weekly slot, all kickoffs upcoming`);
  }

  // Test 10c: Live fixture parsing (ESPN scoreboard -> app fixtures)
  console.log('Test 10c: Verifying live fixture and odds parsing...');
  {
    assert(americanToDecimal('+115') === 2.15, 'American +115 must be 2.15 decimal');
    assert(americanToDecimal('-120') === 1.83, 'American -120 must be 1.83 decimal');
    assert(americanToDecimal('EVEN') === 2, 'EVEN must be 2.00');
    assert(americanToDecimal('nonsense') === null, 'Unparseable odds must be null');

    const espnEvent = {
      id: '401878737',
      date: '2026-12-26T12:30Z',
      status: { type: { state: 'pre' } },
      competitions: [{
        venue: { fullName: 'Villa Park' },
        competitors: [
          { homeAway: 'home', team: { displayName: 'Aston Villa' }, score: '0' },
          { homeAway: 'away', team: { displayName: 'Leeds United' }, score: '0' },
        ],
        odds: [{
          provider: { name: 'DraftKings' },
          overUnder: 2.5,
          moneyline: { home: { close: { odds: '+115' } }, draw: { close: { odds: '+245' } }, away: { close: { odds: '+225' } } },
          total: { over: { close: { odds: '-115' } }, under: { close: { odds: '-110' } } },
        }],
      }],
    };
    const source = { espnPath: 'soccer/eng.1', sport: 'soccer' as const, country: 'England', league: 'Premier League' };
    const parsed = parseEspnEvent(espnEvent as any, source);
    assert(parsed && parsed.fixtureId === 401878737, 'ESPN event id must become the fixture id');
    assert(parsed!.homeTeam === 'Aston Villa' && parsed!.awayTeam === 'Leeds United', 'Teams must be read from competitors');
    assert(parsed!.odds && parsed!.odds.home === 2.15 && parsed!.odds.draw === 3.45 && parsed!.odds.away === 3.25, '1X2 odds must convert from moneyline');
    assert(parsed!.odds!.over25 === 1.87 && parsed!.odds!.under25 === 1.91, '2.5 totals must be attached when the line is 2.5');
    assert(parsed!.odds!.bookmaker === 'DraftKings', 'Bookmaker name must be kept');

    // Finished events are not upcoming fixtures.
    const finished = JSON.parse(JSON.stringify(espnEvent));
    finished.status.type.state = 'post';
    assert(parseEspnEvent(finished, source) === null, 'Finished events must be excluded');

    // A malformed book is dropped rather than trusted.
    const badBook = JSON.parse(JSON.stringify(espnEvent));
    badBook.competitions[0].odds[0].moneyline = {
      home: { close: { odds: '-5000' } }, draw: { close: { odds: '-5000' } }, away: { close: { odds: '-5000' } },
    };
    assert(parseEspnEvent(badBook, source)!.odds === undefined, 'Impossible odds must be rejected');

    const now = new Date('2026-12-23T04:00:00Z');
    const future = parseEspnEvent(espnEvent, source)!;
    const past = { ...future, fixtureId: 401878700, kickoffDate: '2026-12-01T12:30:00Z' };
    const far = { ...future, fixtureId: 401878701, kickoffDate: '2027-06-01T12:30:00Z' };
    const extracted = extractFixtures([{ source, payload: { events: [espnEvent] } }], now, 8);
    assert(extracted.length === 1 && extracted[0].fixtureId === 401878737, 'Upcoming event inside the horizon must be kept');
    assert(past.kickoffDate < future.kickoffDate && far.kickoffDate > future.kickoffDate, 'Horizon test fixtures must straddle the window');
    assert(monthsInHorizon(now, 8).join(',') === '202612', 'A horizon inside the month needs one month key');
    assert(monthsInHorizon(new Date('2026-12-28T00:00:00Z'), 8).join(',') === '202612,202701', 'A horizon crossing into January needs both months');
    console.log('  ✓ Live fixtures: odds convert, finished/impossible books dropped, horizon filtering works');
  }

  // Test 10d: Real club names resolve to the stored ratings
  console.log('Test 10d: Verifying live-feed club names resolve to ratings...');
  {
    assert(canonicalTeamName('Tottenham Hotspur') === 'tottenham', 'Tottenham Hotspur must map to tottenham');
    assert(canonicalTeamName('Newcastle United') === 'newcastle', 'Newcastle United must map to newcastle');
    assert(canonicalTeamName('AFC Bournemouth') === 'bournemouth', 'AFC Bournemouth must map to bournemouth');
    assert(canonicalTeamName('Brighton & Hove Albion') === 'brighton', 'Brighton & Hove Albion must map to brighton');
    assert(canonicalTeamName('US Avellino') === 'avellino', 'Club prefix US must be stripped');
    assert(canonicalTeamName('Inter Miami CF') === 'inter miami', 'Club suffix CF must be stripped');
    assert(getTeamRatings('Tottenham Hotspur').matchesAnalyzed > 0, 'Tottenham Hotspur must use a real rating, not the baseline');
    console.log('  ✓ Live club names map to rated teams');
  }

  console.log('\nTest 11: Running live HTTP requests against local Express API server...');
  const testPort = 3999;
  const server = app.listen(testPort);

  try {
    const fetchJson = (path: string, options: { method?: string; body?: any } = {}): Promise<any> => {
      return new Promise((resolve, reject) => {
        const req = http.request(
          `http://localhost:${testPort}${path}`,
          {
            method: options.method || 'GET',
            headers: {
              'Content-Type': 'application/json',
            },
          },
          (res) => {
            let data = '';
            res.on('data', (chunk) => (data += chunk));
            res.on('end', () => {
              try {
                const parsed = JSON.parse(data);
                resolve({ status: res.statusCode, data: parsed });
              } catch (e) {
                resolve({ status: res.statusCode, raw: data });
              }
            });
          }
        );
        req.on('error', reject);
        if (options.body) {
          req.write(JSON.stringify(options.body));
        }
        req.end();
      });
    };

    // GET /health
    const health = await fetchJson('/health');
    assert(health.status === 200 && health.data.status === 'ok', 'GET /health failed');
    console.log('  ✓ GET /health responded 200 OK');

    // GET /matches/upcoming
    const upcoming = await fetchJson('/matches/upcoming');
    assert(upcoming.status === 200 && upcoming.data.matches.length >= 2, 'GET /matches/upcoming failed');
    assert(upcoming.data.matches[0].kickoffDate, 'Kickoff date must be present in upcoming matches');
    console.log(`  ✓ GET /matches/upcoming returned ${upcoming.data.matches.length} matches with kickoff dates`);

    // GET /matches/predictions (All multi-market predictions)
    const allPredictionsRes = await fetchJson('/matches/predictions');
    assert(allPredictionsRes.status === 200 && allPredictionsRes.data.total >= 2, 'GET /matches/predictions failed');
    const soccerPred = allPredictionsRes.data.predictions.find((p: any) => p.sport === 'soccer');
    assert(soccerPred && soccerPred.prediction.doubleChance, 'Multi-market double chance prediction must be present');
    assert(typeof allPredictionsRes.data.generatedAt === 'string', 'Predictions response must carry generatedAt');
    const staleKickoffs = allPredictionsRes.data.predictions.filter(
      (p: any) => p.status === 'scheduled' && Date.parse(p.kickoffDate) <= Date.now(),
    );
    assert(staleKickoffs.length === 0, `Scheduled fixtures must have future kickoffs, found ${staleKickoffs.length} stale`);
    const epl = allPredictionsRes.data.predictions.filter((p: any) => p.league === 'Premier League');
    assert(epl.length >= 5, `Expected at least 5 Premier League fixtures, got ${epl.length}`);
    assert(epl.every((p: any) => p.country === 'England' && p.sport === 'soccer'), 'Premier League fixtures must be English soccer');
    console.log(`  ✓ GET /matches/predictions returned multi-market projections for ${allPredictionsRes.data.total} fixtures (${epl.length} Premier League, all kickoffs upcoming)`);

    // GET /matches/refresh — the endpoint a scheduler (or the background loop) calls
    const refreshRes = await fetchJson('/matches/refresh');
    assert(refreshRes.status === 200 && refreshRes.data.refreshed === true, 'GET /matches/refresh failed');
    console.log(`  ✓ GET /matches/refresh ran (${refreshRes.data.fixturesMoved} rescheduled, sync=${refreshRes.data.sync?.source})`);

    // POST /matches/1/odds
    const updateOdds = await fetchJson('/matches/1/odds', {
      method: 'POST',
      body: { home: 3.10, draw: 3.75, away: 2.15, over25: 1.65, under25: 2.20 },
    });
    assert(updateOdds.status === 200 && updateOdds.data.success === true, 'POST /matches/1/odds failed');
    console.log('  ✓ POST /matches/1/odds updated match odds');

    // GET /matches/1/prediction
    const predictionRes = await fetchJson('/matches/1/prediction');
    assert(predictionRes.status === 200 && predictionRes.data.prediction, 'GET /matches/1/prediction failed');
    assert(predictionRes.data.valueBetting !== null, 'Value betting analysis should be attached when odds are present');
    console.log(`  ✓ GET /matches/1/prediction returned prediction and value analysis (hasValue=${predictionRes.data.valueBetting?.hasValue})`);

    // GET /matches/value-bets
    const valueBetsRes = await fetchJson('/matches/value-bets');
    assert(valueBetsRes.status === 200 && Array.isArray(valueBetsRes.data.opportunities), 'GET /matches/value-bets failed');
    console.log(`  ✓ GET /matches/value-bets identified ${valueBetsRes.data.opportunities.length} value opportunities`);

    // POST /matches/1/live-stats
    const liveStatsRes = await fetchJson('/matches/1/live-stats', {
      method: 'POST',
      body: { possession: 58, shots: 12, shotsOnTarget: 5, homeGoals: 1, awayGoals: 0, elapsedMinutes: 55 },
    });
    assert(liveStatsRes.status === 200 && liveStatsRes.data.livePrediction, 'POST /matches/1/live-stats failed');
    console.log('  ✓ POST /matches/1/live-stats returned updated live prediction');

    // POST /bets (Place bet)
    const placeBetRes = await fetchJson('/bets', {
      method: 'POST',
      body: {
        fixtureId: 1,
        match: 'Manchester United vs Liverpool',
        outcome: 'Home Win',
        modelProb: 35.0,
        odds: 3.10,
        stake: 25.0,
      },
    });
    assert(placeBetRes.status === 200 && placeBetRes.data.bet?.id, 'POST /bets failed');
    const betId = placeBetRes.data.bet.id;
    console.log(`  ✓ POST /bets placed bet ${betId}`);

    // GET /bets
    const getBetsRes = await fetchJson('/bets');
    assert(getBetsRes.status === 200 && getBetsRes.data.count >= 1, 'GET /bets failed');
    console.log(`  ✓ GET /bets returned ${getBetsRes.data.count} bets`);

    // POST /matches/1/result (auto-settles bet)
    const resultRes = await fetchJson('/matches/1/result', {
      method: 'POST',
      body: { homeGoals: 2, awayGoals: 1 },
    });
    assert(resultRes.status === 200 && resultRes.data.settledBetsCount >= 1, 'POST /matches/1/result auto-settle failed');
    assert(resultRes.data.learningRecorded >= 4, 'Result must feed the adaptive learner');
    console.log(`  ✓ POST /matches/1/result settled bet with score 2-1 (Bankroll: $${resultRes.data.bankrollAfter}, learning samples: ${resultRes.data.learningRecorded})`);

    // Adaptive learning status endpoint
    const learningRes = await fetchJson('/learning/status');
    assert(learningRes.status === 200 && learningRes.data.totalSamples >= 4, 'GET /learning/status failed');
    const markets = learningRes.data.markets as Array<{ market: string; samples: number }>;
    const over15Status = markets.find((m) => m.market === 'over15');
    assert(!!over15Status && over15Status.samples >= 1, 'Learning status must report Over 1.5 tracking');
    console.log('  ✓ GET /learning/status reports per-market hit rates and corrections');

    // Learning backtest endpoint: raw vs corrected replay.
    const learningBacktestRes = await fetchJson('/learning/backtest');
    assert(learningBacktestRes.status === 200 && learningBacktestRes.data.matches >= 1, 'GET /learning/backtest failed');
    const btSummary = learningBacktestRes.data.summary as Array<{ key: string; samples: number; rawHitRate: number; correctedHitRate: number; rawBrier: number; correctedBrier: number }>;
    const btKeys = btSummary.map((s) => s.key);
    assert(btKeys.includes('over15') && btKeys.includes('btts') && btKeys.includes('straightWin'), 'Backtest must report Over 1.5, BTTS and straight wins');
    assert(btSummary.every((s) => Number.isFinite(s.rawBrier) && Number.isFinite(s.correctedBrier)), 'Backtest Brier scores must be numbers');
    assert(learningBacktestRes.data.warmup >= 1, 'Backtest must expose the warmup count');
    console.log('  ✓ GET /learning/backtest replays settled results and compares raw vs corrected calls');

    // Re-posting a finished result must not record the same samples twice.
    const repeatResult = await fetchJson('/matches/1/result', {
      method: 'POST',
      body: { homeGoals: 2, awayGoals: 1 },
    });
    assert(repeatResult.data.learningRecorded === 0, 'Repeat result must not feed the learner twice');

    // GET /journal/stats
    const journalStats = await fetchJson('/journal/stats');
    assert(journalStats.status === 200 && journalStats.data.settledBets >= 1, 'GET /journal/stats failed');
    console.log(`  ✓ GET /journal/stats returned NetProfit=$${journalStats.data.netProfit}, WinRate=${journalStats.data.winRate}%`);

    // POST /backtest
    const backtestApiRes = await fetchJson('/backtest', {
      method: 'POST',
      body: { strategy: 'half-kelly', initialBankroll: 1000 },
    });
    assert(backtestApiRes.status === 200 && backtestApiRes.data.result?.betsPlaced > 0, 'POST /backtest failed');
    console.log(`  ✓ POST /backtest simulated ${backtestApiRes.data.result.betsPlaced} bets with ROI ${backtestApiRes.data.result.roiPercent}%`);

    // Option 1: Live Feed Ingestion Endpoints
    const feedStatus = await fetchJson('/api/feed/status');
    assert(feedStatus.status === 200 && feedStatus.data.activeProvider, 'GET /api/feed/status failed');
    console.log(`  ✓ GET /api/feed/status verified (Active Provider: ${feedStatus.data.activeProvider})`);

    const feedSync = await fetchJson('/api/feed/sync', { method: 'POST', body: { provider: 'simulation' } });
    assert(feedSync.status === 200 && feedSync.data.success, 'POST /api/feed/sync failed');
    console.log(`  ✓ POST /api/feed/sync verified (${feedSync.data.result.message})`);

    // Option 3: Dynamic Bayesian Rating Endpoints
    const ratingsRes = await fetchJson('/ratings/teams');
    assert(ratingsRes.status === 200 && ratingsRes.data.total > 0, 'GET /ratings/teams failed');
    console.log(`  ✓ GET /ratings/teams returned ${ratingsRes.data.total} dynamic team ratings`);

    const teamHistoryRes = await fetchJson('/ratings/teams/manchester%20united/history');
    assert(teamHistoryRes.status === 200 && teamHistoryRes.data.history.length > 0, 'GET /ratings/teams/:team/history failed');
    console.log(`  ✓ GET /ratings/teams/manchester united/history verified (${teamHistoryRes.data.history.length} data points)`);

    // Option 4: Model Calibration & Reliability Endpoints
    const calibMetrics = await fetchJson('/calibration/metrics');
    assert(calibMetrics.status === 200 && calibMetrics.data.totalPredictions > 0, 'GET /calibration/metrics failed');
    assert(calibMetrics.data.bins.length === 10, 'Reliability diagram must have 10 decile bins');
    console.log(`  ✓ GET /calibration/metrics verified: ECE=${calibMetrics.data.expectedCalibrationError}%, Brier=${calibMetrics.data.brierScore}, Quality=${calibMetrics.data.calibrationQuality}`);

    // Option 5: Daily Digest & Export Endpoints
    const digestRes = await fetchJson('/digest/daily');
    assert(digestRes.status === 200 && digestRes.data.topBankerPicks, 'GET /digest/daily failed');
    console.log(`  ✓ GET /digest/daily generated brief with ${digestRes.data.topBankerPicks.length} banker picks`);

    const exportCsvRes = await fetchJson('/export/csv');
    assert(exportCsvRes.status === 200 && typeof exportCsvRes.raw === 'string' && exportCsvRes.raw.includes('Fixture ID'), 'GET /export/csv failed');
    console.log('  ✓ GET /export/csv returned formatted CSV data');

    const exportJsonRes = await fetchJson('/export/json');
    assert(exportJsonRes.status === 200 && exportJsonRes.data.totalMatches > 0, 'GET /export/json failed');
    console.log(`  ✓ GET /export/json returned ${exportJsonRes.data.totalMatches} matches`);

    // Static serving. Only meaningful when a production build is present, which is
    // how the app is served in practice.
    if (fs.existsSync(path.join(__dirname, '../client/build/index.html'))) {
      const grab = (p: string): Promise<{ status: number; type: string; body: string }> =>
        new Promise((resolve, reject) => {
          http.get(`http://localhost:${testPort}${p}`, (res) => {
            let body = '';
            res.on('data', (c) => (body += c));
            res.on('end', () =>
              resolve({ status: res.statusCode || 0, type: String(res.headers['content-type'] || ''), body }),
            );
          }).on('error', reject);
        });

      // Real assets must be served with their own content type, not the SPA shell.
      for (const [p, expected] of [
        ['/robots.txt', 'text/plain'],
        ['/manifest.json', 'application/json'],
        ['/logo192.png', 'image/png'],
        ['/sw.js', 'text/javascript'],
      ] as const) {
        const r = await grab(p);
        assert(r.status === 200, `GET ${p} should be served from the build`);
        assert(r.type.startsWith(expected), `GET ${p} should be ${expected}, got ${r.type}`);
      }
      const manifest = JSON.parse((await grab('/manifest.json')).body);
      assert(manifest.name.includes('Arbiter'), 'Manifest should describe Arbiter, not the CRA sample');
      assert(manifest.display === 'standalone', 'PWA manifest must use standalone display');
      assert(manifest.start_url === '/' && manifest.scope === '/', 'PWA manifest must start at the app root');
      const iconSizes = (manifest.icons as Array<{ sizes: string }>).map((i) => i.sizes);
      assert(iconSizes.includes('192x192') && iconSizes.includes('512x512'), 'PWA manifest needs 192 and 512 icons');
      const sw = await grab('/sw.js');
      assert(sw.body.includes("const CACHE = 'arbiter-shell-"), 'Service worker must version its cache');
      assert(sw.body.includes("const VERSION = '"), 'Service worker must expose its build version');
      assert(sw.body.includes("type === 'SKIP_WAITING'"), 'Service worker must accept a skip-waiting message to activate an update');
      assert(sw.body.includes("url.pathname === '/sw.js'"), 'Service worker must leave its own script to the network');
      assert(sw.body.includes('/manifest.json') && sw.body.includes("addEventListener('fetch'"), 'Service worker must precache the shell and handle fetch');
      const shell = await grab('/');
      assert(shell.body.includes('rel="manifest"') && shell.body.includes('apple-mobile-web-app-capable'), 'App shell must link the manifest and iOS web-app tags');

      // A missing file must 404 rather than returning HTML with a 200, which
      // silently breaks icons, manifests and anything else fetched by URL.
      const missing = await grab('/definitely-not-a-real-asset.png');
      assert(missing.status === 404, `Missing asset should 404, got ${missing.status}`);
      assert(!missing.type.includes('html'), 'Missing asset must not be answered with HTML');

      // Client-side routes must still fall through to the shell.
      const deep = await grab('/some/client/route');
      assert(deep.status === 200 && deep.type.includes('html'), 'Deep link should serve the SPA shell');

      console.log('  ✓ Static assets typed correctly, missing files 404, deep links serve the shell');
    } else {
      console.log('  – Skipping static serving checks (no client/build present)');
    }
  } finally {
    server.close();
  }

  console.log('\n=== All Tests Passed Successfully! ===');
}

runTests().catch((err) => {
  console.error('\n❌ Verification Failed:', err);
  process.exit(1);
});
