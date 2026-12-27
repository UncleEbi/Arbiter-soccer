// Team ratings table used by the soccer model.
// Kept in its own module so model.ts stays small; re-exported from model.ts.

export interface TeamRatings {
  homeAttack: number;
  awayAttack: number;
  homeDefence: number;
  awayDefence: number;
  homeAdvantage: number;
  matchesAnalyzed: number;
}

// Built-in calibrated ratings across top leagues worldwide
export const DEFAULT_TEAM_RATINGS: Record<string, TeamRatings> = {
  // England: Premier League
  'manchester city': { homeAttack: 1.55, awayAttack: 1.40, homeDefence: 0.65, awayDefence: 0.75, homeAdvantage: 1.15, matchesAnalyzed: 38 },
  'arsenal': { homeAttack: 1.48, awayAttack: 1.35, homeDefence: 0.62, awayDefence: 0.70, homeAdvantage: 1.14, matchesAnalyzed: 38 },
  'liverpool': { homeAttack: 1.52, awayAttack: 1.32, homeDefence: 0.70, awayDefence: 0.80, homeAdvantage: 1.18, matchesAnalyzed: 38 },
  'aston villa': { homeAttack: 1.30, awayAttack: 1.12, homeDefence: 0.88, awayDefence: 1.02, homeAdvantage: 1.15, matchesAnalyzed: 38 },
  'tottenham': { homeAttack: 1.32, awayAttack: 1.15, homeDefence: 0.95, awayDefence: 1.08, homeAdvantage: 1.12, matchesAnalyzed: 38 },
  'chelsea': { homeAttack: 1.28, awayAttack: 1.14, homeDefence: 0.92, awayDefence: 1.04, homeAdvantage: 1.12, matchesAnalyzed: 38 },
  'manchester united': { homeAttack: 1.20, awayAttack: 1.05, homeDefence: 0.95, awayDefence: 1.08, homeAdvantage: 1.14, matchesAnalyzed: 38 },
  'newcastle': { homeAttack: 1.35, awayAttack: 1.05, homeDefence: 0.85, awayDefence: 1.10, homeAdvantage: 1.20, matchesAnalyzed: 38 },
  'nottingham forest': { homeAttack: 1.20, awayAttack: 1.00, homeDefence: 0.88, awayDefence: 1.00, homeAdvantage: 1.14, matchesAnalyzed: 38 },
  'brighton': { homeAttack: 1.28, awayAttack: 1.12, homeDefence: 0.92, awayDefence: 1.02, homeAdvantage: 1.13, matchesAnalyzed: 38 },
  'crystal palace': { homeAttack: 1.18, awayAttack: 1.05, homeDefence: 0.90, awayDefence: 1.02, homeAdvantage: 1.14, matchesAnalyzed: 38 },
  'bournemouth': { homeAttack: 1.22, awayAttack: 1.08, homeDefence: 0.95, awayDefence: 1.05, homeAdvantage: 1.13, matchesAnalyzed: 38 },
  'brentford': { homeAttack: 1.25, awayAttack: 1.10, homeDefence: 0.95, awayDefence: 1.05, homeAdvantage: 1.14, matchesAnalyzed: 38 },
  'fulham': { homeAttack: 1.22, awayAttack: 1.08, homeDefence: 0.98, awayDefence: 1.08, homeAdvantage: 1.13, matchesAnalyzed: 38 },
  'everton': { homeAttack: 1.08, awayAttack: 0.92, homeDefence: 0.92, awayDefence: 1.02, homeAdvantage: 1.15, matchesAnalyzed: 38 },
  'leeds': { homeAttack: 1.15, awayAttack: 1.02, homeDefence: 1.00, awayDefence: 1.10, homeAdvantage: 1.14, matchesAnalyzed: 38 },
  'sunderland': { homeAttack: 1.18, awayAttack: 1.02, homeDefence: 0.95, awayDefence: 1.05, homeAdvantage: 1.16, matchesAnalyzed: 38 },
  'ipswich': { homeAttack: 1.05, awayAttack: 0.92, homeDefence: 1.08, awayDefence: 1.16, homeAdvantage: 1.14, matchesAnalyzed: 38 },
  'coventry': { homeAttack: 1.10, awayAttack: 0.96, homeDefence: 1.05, awayDefence: 1.13, homeAdvantage: 1.14, matchesAnalyzed: 38 },
  'hull': { homeAttack: 1.02, awayAttack: 0.90, homeDefence: 1.10, awayDefence: 1.18, homeAdvantage: 1.14, matchesAnalyzed: 38 },

  // Spain: La Liga
  'real madrid': { homeAttack: 1.58, awayAttack: 1.38, homeDefence: 0.58, awayDefence: 0.68, homeAdvantage: 1.16, matchesAnalyzed: 38 },
  'barcelona': { homeAttack: 1.50, awayAttack: 1.35, homeDefence: 0.68, awayDefence: 0.78, homeAdvantage: 1.15, matchesAnalyzed: 38 },
  'atletico madrid': { homeAttack: 1.35, awayAttack: 1.12, homeDefence: 0.70, awayDefence: 0.82, homeAdvantage: 1.18, matchesAnalyzed: 38 },
  'girona': { homeAttack: 1.38, awayAttack: 1.18, homeDefence: 0.90, awayDefence: 1.05, homeAdvantage: 1.14, matchesAnalyzed: 38 },

  // Italy: Serie A
  'inter': { homeAttack: 1.52, awayAttack: 1.35, homeDefence: 0.55, awayDefence: 0.65, homeAdvantage: 1.14, matchesAnalyzed: 38 },
  'milan': { homeAttack: 1.32, awayAttack: 1.18, homeDefence: 0.82, awayDefence: 0.94, homeAdvantage: 1.12, matchesAnalyzed: 38 },
  'juventus': { homeAttack: 1.25, awayAttack: 1.08, homeDefence: 0.65, awayDefence: 0.75, homeAdvantage: 1.15, matchesAnalyzed: 38 },
  'napoli': { homeAttack: 1.35, awayAttack: 1.20, homeDefence: 0.75, awayDefence: 0.85, homeAdvantage: 1.16, matchesAnalyzed: 38 },
  'roma': { homeAttack: 1.22, awayAttack: 1.05, homeDefence: 0.85, awayDefence: 0.95, homeAdvantage: 1.15, matchesAnalyzed: 38 },

  // Germany: Bundesliga
  'bayern munich': { homeAttack: 1.65, awayAttack: 1.45, homeDefence: 0.72, awayDefence: 0.85, homeAdvantage: 1.16, matchesAnalyzed: 34 },
  'bayer leverkusen': { homeAttack: 1.55, awayAttack: 1.40, homeDefence: 0.60, awayDefence: 0.68, homeAdvantage: 1.15, matchesAnalyzed: 34 },
  'borussia dortmund': { homeAttack: 1.38, awayAttack: 1.18, homeDefence: 0.85, awayDefence: 0.98, homeAdvantage: 1.18, matchesAnalyzed: 34 },
  'rb leipzig': { homeAttack: 1.35, awayAttack: 1.20, homeDefence: 0.80, awayDefence: 0.92, homeAdvantage: 1.14, matchesAnalyzed: 34 },

  // France: Ligue 1
  'paris saint-germain': { homeAttack: 1.62, awayAttack: 1.42, homeDefence: 0.65, awayDefence: 0.75, homeAdvantage: 1.14, matchesAnalyzed: 34 },
  'marseille': { homeAttack: 1.30, awayAttack: 1.12, homeDefence: 0.85, awayDefence: 0.98, homeAdvantage: 1.18, matchesAnalyzed: 34 },
  'monaco': { homeAttack: 1.38, awayAttack: 1.22, homeDefence: 0.88, awayDefence: 1.02, homeAdvantage: 1.12, matchesAnalyzed: 34 },

  // USA: Major League Soccer (MLS)
  'inter miami': { homeAttack: 1.45, awayAttack: 1.28, homeDefence: 0.95, awayDefence: 1.10, homeAdvantage: 1.15, matchesAnalyzed: 34 },
  'lafc': { homeAttack: 1.38, awayAttack: 1.20, homeDefence: 0.88, awayDefence: 1.02, homeAdvantage: 1.18, matchesAnalyzed: 34 },
  'columbus crew': { homeAttack: 1.35, awayAttack: 1.18, homeDefence: 0.85, awayDefence: 0.98, homeAdvantage: 1.15, matchesAnalyzed: 34 },

  // Saudi Arabia: Saudi Pro League
  'al-hilal': { homeAttack: 1.60, awayAttack: 1.45, homeDefence: 0.60, awayDefence: 0.70, homeAdvantage: 1.15, matchesAnalyzed: 34 },
  'al-nassr': { homeAttack: 1.50, awayAttack: 1.35, homeDefence: 0.78, awayDefence: 0.88, homeAdvantage: 1.14, matchesAnalyzed: 34 },
  'al-ittihad': { homeAttack: 1.35, awayAttack: 1.20, homeDefence: 0.82, awayDefence: 0.95, homeAdvantage: 1.14, matchesAnalyzed: 34 },

  // Brazil: Brasileirão
  'flamengo': { homeAttack: 1.40, awayAttack: 1.22, homeDefence: 0.75, awayDefence: 0.88, homeAdvantage: 1.18, matchesAnalyzed: 38 },
  'palmeiras': { homeAttack: 1.38, awayAttack: 1.25, homeDefence: 0.70, awayDefence: 0.82, homeAdvantage: 1.16, matchesAnalyzed: 38 },

  // Italy: Serie A (title and European chasers)
  'atalanta': { homeAttack: 1.42, awayAttack: 1.26, homeDefence: 0.80, awayDefence: 0.92, homeAdvantage: 1.14, matchesAnalyzed: 38 },
  'lazio': { homeAttack: 1.30, awayAttack: 1.12, homeDefence: 0.80, awayDefence: 0.92, homeAdvantage: 1.15, matchesAnalyzed: 38 },
  'fiorentina': { homeAttack: 1.28, awayAttack: 1.10, homeDefence: 0.88, awayDefence: 1.00, homeAdvantage: 1.13, matchesAnalyzed: 38 },
  'bologna': { homeAttack: 1.22, awayAttack: 1.05, homeDefence: 0.82, awayDefence: 0.94, homeAdvantage: 1.14, matchesAnalyzed: 38 },

  // Germany: Bundesliga
  'stuttgart': { homeAttack: 1.40, awayAttack: 1.20, homeDefence: 0.92, awayDefence: 1.05, homeAdvantage: 1.15, matchesAnalyzed: 34 },
  'eintracht frankfurt': { homeAttack: 1.42, awayAttack: 1.24, homeDefence: 0.95, awayDefence: 1.08, homeAdvantage: 1.14, matchesAnalyzed: 34 },
  'wolfsburg': { homeAttack: 1.20, awayAttack: 1.02, homeDefence: 1.02, awayDefence: 1.15, homeAdvantage: 1.13, matchesAnalyzed: 34 },

  // Australia: A-League Men
  'melbourne city': { homeAttack: 1.35, awayAttack: 1.15, homeDefence: 0.95, awayDefence: 1.08, homeAdvantage: 1.16, matchesAnalyzed: 26 },
  'sydney fc': { homeAttack: 1.28, awayAttack: 1.10, homeDefence: 0.98, awayDefence: 1.10, homeAdvantage: 1.14, matchesAnalyzed: 26 },
  'melbourne victory': { homeAttack: 1.24, awayAttack: 1.05, homeDefence: 1.00, awayDefence: 1.12, homeAdvantage: 1.16, matchesAnalyzed: 26 },
  'central coast mariners': { homeAttack: 1.22, awayAttack: 1.08, homeDefence: 1.05, awayDefence: 1.16, homeAdvantage: 1.13, matchesAnalyzed: 26 },

  // Asia: J1 League / K League 1
  'urawa red diamonds': { homeAttack: 1.20, awayAttack: 1.02, homeDefence: 0.88, awayDefence: 1.00, homeAdvantage: 1.15, matchesAnalyzed: 34 },
  'kawasaki frontale': { homeAttack: 1.32, awayAttack: 1.15, homeDefence: 0.90, awayDefence: 1.02, homeAdvantage: 1.14, matchesAnalyzed: 34 },
  'vissel kobe': { homeAttack: 1.30, awayAttack: 1.14, homeDefence: 0.84, awayDefence: 0.96, homeAdvantage: 1.14, matchesAnalyzed: 34 },
  'ulsan hd': { homeAttack: 1.28, awayAttack: 1.10, homeDefence: 0.85, awayDefence: 0.98, homeAdvantage: 1.16, matchesAnalyzed: 38 },
  'jeonbuk motors': { homeAttack: 1.24, awayAttack: 1.06, homeDefence: 0.95, awayDefence: 1.08, homeAdvantage: 1.15, matchesAnalyzed: 38 },

  // Italy: Serie B. The best side here (1.22 attack) only draws level with the
  // weakest Serie A attack above (1.22), and every defence is 0.92 or worse,
  // where Serie A's run from 0.55 to 0.95.
  'palermo': { homeAttack: 1.22, awayAttack: 1.04, homeDefence: 0.92, awayDefence: 1.04, homeAdvantage: 1.16, matchesAnalyzed: 26 },
  'monza': { homeAttack: 1.21, awayAttack: 1.03, homeDefence: 0.93, awayDefence: 1.05, homeAdvantage: 1.15, matchesAnalyzed: 26 },
  'catanzaro': { homeAttack: 1.20, awayAttack: 1.02, homeDefence: 0.94, awayDefence: 1.06, homeAdvantage: 1.16, matchesAnalyzed: 26 },
  'venezia': { homeAttack: 1.19, awayAttack: 1.01, homeDefence: 0.95, awayDefence: 1.07, homeAdvantage: 1.16, matchesAnalyzed: 26 },
  'sampdoria': { homeAttack: 1.18, awayAttack: 1.00, homeDefence: 0.95, awayDefence: 1.07, homeAdvantage: 1.15, matchesAnalyzed: 26 },
  'spezia': { homeAttack: 1.18, awayAttack: 1.00, homeDefence: 0.96, awayDefence: 1.08, homeAdvantage: 1.15, matchesAnalyzed: 26 },
  'empoli': { homeAttack: 1.17, awayAttack: 0.99, homeDefence: 0.96, awayDefence: 1.08, homeAdvantage: 1.15, matchesAnalyzed: 26 },
  'cesena': { homeAttack: 1.16, awayAttack: 0.98, homeDefence: 0.98, awayDefence: 1.10, homeAdvantage: 1.15, matchesAnalyzed: 26 },
  'frosinone': { homeAttack: 1.15, awayAttack: 0.97, homeDefence: 0.99, awayDefence: 1.11, homeAdvantage: 1.14, matchesAnalyzed: 26 },
  'avellino': { homeAttack: 1.15, awayAttack: 0.97, homeDefence: 0.97, awayDefence: 1.09, homeAdvantage: 1.17, matchesAnalyzed: 26 },
  'juve stabia': { homeAttack: 1.14, awayAttack: 0.96, homeDefence: 0.99, awayDefence: 1.11, homeAdvantage: 1.16, matchesAnalyzed: 26 },
  'bari': { homeAttack: 1.14, awayAttack: 0.96, homeDefence: 0.98, awayDefence: 1.10, homeAdvantage: 1.15, matchesAnalyzed: 26 },
  'modena': { homeAttack: 1.13, awayAttack: 0.95, homeDefence: 1.00, awayDefence: 1.12, homeAdvantage: 1.15, matchesAnalyzed: 26 },
  'brescia': { homeAttack: 1.12, awayAttack: 0.94, homeDefence: 1.01, awayDefence: 1.13, homeAdvantage: 1.14, matchesAnalyzed: 26 },
  'reggiana': { homeAttack: 1.12, awayAttack: 0.94, homeDefence: 1.00, awayDefence: 1.12, homeAdvantage: 1.15, matchesAnalyzed: 26 },
  'mantova': { homeAttack: 1.12, awayAttack: 0.94, homeDefence: 1.02, awayDefence: 1.14, homeAdvantage: 1.15, matchesAnalyzed: 26 },
  'pescara': { homeAttack: 1.12, awayAttack: 0.95, homeDefence: 1.01, awayDefence: 1.13, homeAdvantage: 1.16, matchesAnalyzed: 26 },
  'padova': { homeAttack: 1.11, awayAttack: 0.93, homeDefence: 1.03, awayDefence: 1.15, homeAdvantage: 1.14, matchesAnalyzed: 26 },
  'carrarese': { homeAttack: 1.11, awayAttack: 0.93, homeDefence: 1.03, awayDefence: 1.15, homeAdvantage: 1.15, matchesAnalyzed: 26 },
  'sudtirol': { homeAttack: 1.10, awayAttack: 0.92, homeDefence: 1.02, awayDefence: 1.14, homeAdvantage: 1.15, matchesAnalyzed: 26 },
  'virtus entella': { homeAttack: 1.10, awayAttack: 0.92, homeDefence: 1.04, awayDefence: 1.16, homeAdvantage: 1.14, matchesAnalyzed: 26 },

  // Germany: 2. Bundesliga. Overlaps the weaker end of the Bundesliga above,
  // whose last side is 1.20 attack / 1.02 defence, but never reaches its top.
  'hamburger sv': { homeAttack: 1.28, awayAttack: 1.08, homeDefence: 0.95, awayDefence: 1.07, homeAdvantage: 1.18, matchesAnalyzed: 26 },
  'schalke 04': { homeAttack: 1.26, awayAttack: 1.08, homeDefence: 0.96, awayDefence: 1.08, homeAdvantage: 1.18, matchesAnalyzed: 26 },
  'magdeburg': { homeAttack: 1.24, awayAttack: 1.06, homeDefence: 0.97, awayDefence: 1.09, homeAdvantage: 1.17, matchesAnalyzed: 26 },
  'hannover 96': { homeAttack: 1.23, awayAttack: 1.05, homeDefence: 0.96, awayDefence: 1.08, homeAdvantage: 1.16, matchesAnalyzed: 26 },
  'fortuna dusseldorf': { homeAttack: 1.23, awayAttack: 1.05, homeDefence: 0.96, awayDefence: 1.08, homeAdvantage: 1.16, matchesAnalyzed: 26 },
  'paderborn': { homeAttack: 1.22, awayAttack: 1.04, homeDefence: 0.96, awayDefence: 1.08, homeAdvantage: 1.16, matchesAnalyzed: 26 },
  'kaiserslautern': { homeAttack: 1.22, awayAttack: 1.04, homeDefence: 0.97, awayDefence: 1.09, homeAdvantage: 1.17, matchesAnalyzed: 26 },
  'koln': { homeAttack: 1.22, awayAttack: 1.04, homeDefence: 0.97, awayDefence: 1.09, homeAdvantage: 1.16, matchesAnalyzed: 26 },
  'karlsruher sc': { homeAttack: 1.21, awayAttack: 1.03, homeDefence: 0.98, awayDefence: 1.10, homeAdvantage: 1.16, matchesAnalyzed: 26 },
  'nurnberg': { homeAttack: 1.21, awayAttack: 1.03, homeDefence: 0.98, awayDefence: 1.10, homeAdvantage: 1.16, matchesAnalyzed: 26 },
  'hertha bsc': { homeAttack: 1.20, awayAttack: 1.03, homeDefence: 1.00, awayDefence: 1.12, homeAdvantage: 1.14, matchesAnalyzed: 26 },
  'holstein kiel': { homeAttack: 1.20, awayAttack: 1.02, homeDefence: 0.97, awayDefence: 1.09, homeAdvantage: 1.15, matchesAnalyzed: 26 },
  'elversberg': { homeAttack: 1.19, awayAttack: 1.01, homeDefence: 1.00, awayDefence: 1.12, homeAdvantage: 1.14, matchesAnalyzed: 26 },
  'darmstadt 98': { homeAttack: 1.19, awayAttack: 1.01, homeDefence: 1.00, awayDefence: 1.12, homeAdvantage: 1.15, matchesAnalyzed: 26 },
  'vfl bochum': { homeAttack: 1.18, awayAttack: 1.00, homeDefence: 0.99, awayDefence: 1.11, homeAdvantage: 1.15, matchesAnalyzed: 26 },
  'greuther furth': { homeAttack: 1.17, awayAttack: 0.99, homeDefence: 1.00, awayDefence: 1.12, homeAdvantage: 1.14, matchesAnalyzed: 26 },
  'dynamo dresden': { homeAttack: 1.17, awayAttack: 0.99, homeDefence: 1.00, awayDefence: 1.12, homeAdvantage: 1.18, matchesAnalyzed: 26 },
  'arminia bielefeld': { homeAttack: 1.16, awayAttack: 0.98, homeDefence: 1.01, awayDefence: 1.13, homeAdvantage: 1.16, matchesAnalyzed: 26 },
  'preussen munster': { homeAttack: 1.15, awayAttack: 0.97, homeDefence: 1.02, awayDefence: 1.14, homeAdvantage: 1.15, matchesAnalyzed: 26 },

  // Asia: AFC Champions League Elite
  'al-ain': { homeAttack: 1.30, awayAttack: 1.12, homeDefence: 0.88, awayDefence: 1.00, homeAdvantage: 1.16, matchesAnalyzed: 12 },
  'yokohama f. marinos': { homeAttack: 1.28, awayAttack: 1.12, homeDefence: 0.92, awayDefence: 1.04, homeAdvantage: 1.14, matchesAnalyzed: 12 },
};

/**
 * Alternate spellings that feeds use for a club that is already listed above.
 * Each entry points at an existing key, so a club is never rated twice. Keys
 * must be written in normalised form (lowercase, no accents).
 */
export const RATING_ALIASES: Record<string, string> = {
  '1. fc nurnberg': 'nurnberg',
  '1. fc koln': 'koln',
  'sc preussen munster': 'preussen munster',
  'spvgg greuther furth': 'greuther furth',
  'hsv': 'hamburger sv',
  'inter milan': 'inter',
  'ac milan': 'milan',
  'as roma': 'roma',
  'ssc napoli': 'napoli',
  'man city': 'manchester city',
  'man united': 'manchester united',
  'man utd': 'manchester united',
  'bayern': 'bayern munich',
  'dortmund': 'borussia dortmund',
  'leverkusen': 'bayer leverkusen',
  'leipzig': 'rb leipzig',
  'psg': 'paris saint-germain',
  'atletico': 'atletico madrid',
  // Live feeds use full registered club names; map them to the stored keys.
  'tottenham hotspur': 'tottenham',
  'newcastle united': 'newcastle',
  'brighton & hove albion': 'brighton',
  'brighton and hove albion': 'brighton',
  'afc bournemouth': 'bournemouth',
  'coventry city': 'coventry',
  'leeds united': 'leeds',
  'ipswich town': 'ipswich',
  'hull city': 'hull',
  'paris saint germain': 'paris saint-germain',
  'inter miami cf': 'inter miami',
  'us avellino': 'avellino',
};

export const BASELINE_RATING: TeamRatings = {
  homeAttack: 1.15,
  awayAttack: 1.00,
  homeDefence: 0.95,
  awayDefence: 1.05,
  homeAdvantage: 1.12,
  matchesAnalyzed: 0,
};

