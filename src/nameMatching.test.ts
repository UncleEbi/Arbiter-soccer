// Focused tests for team name matching: accents, umlauts, eszett, the
// '1. FC' style aliases, and the fallback to the baseline rating.
//
// Run with `npm test`, which builds with tsc and then runs this file.

import assert from 'assert';
import {
  BASELINE_RATING,
  DEFAULT_TEAM_RATINGS,
  canonicalTeamName,
  getTeamRatings,
  normalizeTeamName,
} from './model';
import { teamDisplayName } from './displayNames';

function runTests(): void {
  console.log('=== Team name matching tests ===\n');

  // Every stored key must resolve to itself, so a lookup never drifts.
  for (const key of Object.keys(DEFAULT_TEAM_RATINGS)) {
    assert(canonicalTeamName(key) === key, `Key '${key}' must resolve to itself, got '${canonicalTeamName(key)}'`);
  }

  // Accented Latin names lose their marks but keep the letters.
  assert(normalizeTeamName('Atlético Madrid') === 'atletico madrid', 'Accent should fold to plain letters');
  assert(canonicalTeamName('Atlético Madrid') === 'atletico madrid', 'Accented club must map to its stored key');

  // German umlauts: the written form and the plain form must match.
  assert(canonicalTeamName('Fortuna Düsseldorf') === 'fortuna dusseldorf', 'Umlaut must fold to plain letters');
  assert(canonicalTeamName('Fortuna Duesseldorf') === 'fortuna dusseldorf', 'ue digraph must match the umlaut spelling');
  assert(canonicalTeamName('Nürnberg') === 'nurnberg', 'Umlaut club must map to its stored key');
  assert(canonicalTeamName('Nuernberg') === 'nurnberg', 'ue digraph must map to the umlaut key');
  assert(canonicalTeamName('Südtirol') === 'sudtirol', 'Umlaut must fold in Südtirol');
  assert(canonicalTeamName('Preußen Münster') === 'preussen munster', 'Umlaut and eszett must fold together');

  // Eszett folds to 'ss' before any other step.
  assert(normalizeTeamName('Preußen') === 'preussen', 'Eszett must fold to ss');
  assert(
    canonicalTeamName('Preußen Münster') === canonicalTeamName('Preussen Munster'),
    'ss and ß spellings must share one key',
  );

  // '1. FC' style aliases point at the club that is already rated.
  assert(canonicalTeamName('1. FC Nürnberg') === 'nurnberg', '1. FC alias must map to the stored club');
  assert(canonicalTeamName('1. FC Köln') === 'koln', '1. FC alias must map to the stored club');
  assert(canonicalTeamName('SpVgg Greuther Fürth') === 'greuther furth', 'Club prefix alias must map to the stored club');
  assert(canonicalTeamName('SC Preußen Münster') === 'preussen munster', 'Club prefix alias must map to the stored club');
  assert(canonicalTeamName('AC Milan') === 'milan', 'Alias must not create a second Milan entry');

  // Matching must reach the real ratings, not a copy or a baseline.
  assert(
    getTeamRatings('Fortuna Düsseldorf') === DEFAULT_TEAM_RATINGS['fortuna dusseldorf'],
    'Accent lookup must return the stored ratings',
  );
  assert(getTeamRatings('1. FC Köln') === DEFAULT_TEAM_RATINGS['koln'], 'Alias lookup must return the stored ratings');
  assert(getTeamRatings('Atletico Madrid') === getTeamRatings('Atlético Madrid'), 'Plain and accented spellings must agree');

  // Unknown clubs fall back to the shared baseline, never to a random key.
  assert(getTeamRatings('Nonexistent Rovers') === BASELINE_RATING, 'Unknown club must fall back to baseline');
  assert(getTeamRatings('Nonexistent Rovers').matchesAnalyzed === 0, 'Baseline fallback must carry no matches');
  assert(canonicalTeamName('Nonexistent Rovers') === 'nonexistent rovers', 'Unknown club keeps a stable normalised key');

  // Display names change only what is read, never the key.
  assert(teamDisplayName('fortuna dusseldorf') === 'Fortuna Düsseldorf', 'Display name must restore the umlaut');
  assert(teamDisplayName('koln') === '1. FC Köln', 'Display name must restore the club prefix');
  assert(teamDisplayName('not a rated club') === 'Not A Rated Club', 'Unknown keys keep a title-cased name');

  console.log('  ✓ Accents, umlauts, eszett, 1. FC aliases and the baseline fallback all match');
  console.log('\n=== All Team Name Tests Passed ===');
}

try {
  runTests();
} catch (err) {
  console.error('\n❌ Team name test failed:', err);
  process.exit(1);
}
