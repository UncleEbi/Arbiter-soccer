// Display names for stored rating keys.
//
// DEFAULT_TEAM_RATINGS is keyed by folded names (lowercase, no accents), so a
// key like 'fortuna dusseldorf' is correct for lookups but wrong on screen.
// This map keeps the key untouched and only changes what the ratings page
// shows.

import { canonicalTeamName } from './model';

export const RATING_DISPLAY_NAMES: Record<string, string> = {
  'atletico madrid': 'Atlético Madrid',
  'milan': 'AC Milan',
  'hamburger sv': 'Hamburger SV',
  'rb leipzig': 'RB Leipzig',
  'lafc': 'LAFC',
  'sudtirol': 'Südtirol',
  'fortuna dusseldorf': 'Fortuna Düsseldorf',
  'koln': '1. FC Köln',
  'nurnberg': '1. FC Nürnberg',
  'greuther furth': 'SpVgg Greuther Fürth',
  'preussen munster': 'Preußen Münster',
  'karlsruher sc': 'Karlsruher SC',
  'hertha bsc': 'Hertha BSC',
  'vfl bochum': 'VfL Bochum',
  'brighton': 'Brighton & Hove Albion',
  'bournemouth': 'AFC Bournemouth',
  'coventry': 'Coventry City',
  'nottingham forest': 'Nottingham Forest',
  'leeds': 'Leeds United',
  'ipswich': 'Ipswich Town',
  'hull': 'Hull City',
  'sunderland': 'Sunderland',
  'tottenham': 'Tottenham Hotspur',
  'newcastle': 'Newcastle United',
  'manchester united': 'Manchester United',
  'manchester city': 'Manchester City',
};

/**
 * Name to show for a stored rating key. Known clubs get their proper spelling;
 * anything else falls back to a title-cased version of the key.
 */
export function teamDisplayName(key: string): string {
  const known = RATING_DISPLAY_NAMES[key] ?? RATING_DISPLAY_NAMES[canonicalTeamName(key)];
  if (known) return known;
  return key.split(' ').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}
