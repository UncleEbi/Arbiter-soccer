// Local-First Shelf Fixtures Repository
// Pre-populated with realistic fixtures across Football, Basketball (NBA), Ice Hockey (NHL), and Tennis (ATP).

import { SportType, LiveStats } from './model';
import { MarketOdds } from './valueBetting';

export interface TeamLineupInfo {
  formation: string;
  status: 'Confirmed' | 'Predicted';
  keyPlayers: string[];
  absentees: string[];
  tacticalStyle: string;
}

export interface MatchStatsInfo {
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

export interface MatchData {
  fixtureId: number;
  sport: SportType;
  country: string;
  homeTeam: string;
  awayTeam: string;
  kickoffDate: string;
  league: string;
  venue: string;
  round?: string;
  homeGoals?: number;
  awayGoals?: number;
  status: 'scheduled' | 'live' | 'finished';
  liveStats?: LiveStats;
  lineupInfo?: {
    home: TeamLineupInfo;
    away: TeamLineupInfo;
  };
  stats?: MatchStatsInfo;
  odds?: MarketOdds;
  sportSpecificStats?: Record<string, any>;
}

// Kickoffs are anchored to when the module loads, not to a fixed calendar date.
// A hardcoded schedule goes stale: every fixture eventually sits in the past while
// still being labelled "scheduled". These offsets keep the shelf always upcoming.
function upcomingKickoff(hoursFromNow: number): string {
  return new Date(Date.now() + hoursFromNow * 3600_000).toISOString();
}

export const DEFAULT_SHELF_FIXTURES: MatchData[] = [
  // 1. England: Premier League (Soccer)
  {
    fixtureId: 1,
    sport: 'soccer',
    country: 'England',
    homeTeam: 'Manchester United',
    awayTeam: 'Liverpool',
    kickoffDate: upcomingKickoff(26),
    league: 'Premier League',
    venue: 'Old Trafford, Manchester',
    round: 'Matchday 12',
    status: 'scheduled',
    lineupInfo: {
      home: {
        formation: '4-2-3-1',
        status: 'Confirmed',
        keyPlayers: ['Bruno Fernandes', 'Marcus Rashford', 'Kobbie Mainoo'],
        absentees: ['Luke Shaw (Hamstring)', 'Lisandro Martínez (Doubtful)'],
        tacticalStyle: 'Direct transition with rapid wing counters',
      },
      away: {
        formation: '4-3-3',
        status: 'Confirmed',
        keyPlayers: ['Mohamed Salah', 'Alexis Mac Allister', 'Virgil van Dijk'],
        absentees: ['Alisson Becker (Hamstring)'],
        tacticalStyle: 'High-intensity counter-pressing and fluid wide rotation',
      },
    },
    stats: {
      homeForm: ['W', 'D', 'W', 'L', 'W'],
      awayForm: ['W', 'W', 'W', 'D', 'W'],
      homeAvgScored: 1.7,
      homeAvgConceded: 1.3,
      awayAvgScored: 2.3,
      awayAvgConceded: 0.9,
      homeCleanSheetPct: 30,
      awayCleanSheetPct: 50,
      h2hSummary: 'Last 5 H2H: Liverpool 3 wins, Man Utd 1 win, 1 draw (avg 3.4 goals/game)',
    },
    odds: {
      home: 3.20,
      draw: 3.80,
      away: 2.10,
      over25: 1.65,
      under25: 2.25,
      bttsYes: 1.55,
      bttsNo: 2.40,
      bookmaker: 'BetFair Exchange',
    },
  },

  // 2. Spain: La Liga (Soccer)
  {
    fixtureId: 2,
    sport: 'soccer',
    country: 'Spain',
    homeTeam: 'Real Madrid',
    awayTeam: 'Barcelona',
    kickoffDate: upcomingKickoff(51),
    league: 'La Liga',
    venue: 'Santiago Bernabéu, Madrid',
    round: 'Matchday 11 (El Clásico)',
    status: 'scheduled',
    lineupInfo: {
      home: {
        formation: '4-3-1-2',
        status: 'Predicted',
        keyPlayers: ['Vinicius Jr', 'Jude Bellingham', 'Kylian Mbappé', 'Fede Valverde'],
        absentees: ['David Alaba (Knee)', 'Courtois (Adductor)'],
        tacticalStyle: 'Direct vertical attacks and dynamic half-space overloads',
      },
      away: {
        formation: '4-2-3-1',
        status: 'Predicted',
        keyPlayers: ['Lamine Yamal', 'Robert Lewandowski', 'Raphinha', 'Pedri'],
        absentees: ['Ter Stegen (Knee)', 'Araújo (Hamstring)'],
        tacticalStyle: 'High defensive line, aggressive offside trap, and vertical possession',
      },
    },
    stats: {
      homeForm: ['W', 'W', 'W', 'D', 'W'],
      awayForm: ['W', 'W', 'W', 'W', 'L'],
      homeAvgScored: 2.4,
      homeAvgConceded: 0.8,
      awayAvgScored: 2.8,
      awayAvgConceded: 1.1,
      homeCleanSheetPct: 55,
      awayCleanSheetPct: 45,
      h2hSummary: 'Last 5 H2H: Real Madrid 3 wins, Barcelona 2 wins (avg 3.8 goals/game)',
    },
    odds: {
      home: 2.05,
      draw: 3.75,
      away: 3.40,
      over25: 1.50,
      under25: 2.50,
      bttsYes: 1.48,
      bttsNo: 2.60,
      bookmaker: 'Pinnacle',
    },
  },

  // 3. Italy: Serie A (Soccer)
  {
    fixtureId: 3,
    sport: 'soccer',
    country: 'Italy',
    homeTeam: 'Inter',
    awayTeam: 'Milan',
    kickoffDate: upcomingKickoff(73),
    league: 'Serie A',
    venue: 'San Siro, Milan',
    round: 'Derby della Madonnina',
    status: 'scheduled',
    lineupInfo: {
      home: {
        formation: '3-5-2',
        status: 'Confirmed',
        keyPlayers: ['Lautaro Martínez', 'Marcus Thuram', 'Nicolò Barella'],
        absentees: ['Hakan Çalhanoğlu (Doubtful)'],
        tacticalStyle: 'Wing-back overloads and structured defensive solidity',
      },
      away: {
        formation: '4-2-3-1',
        status: 'Confirmed',
        keyPlayers: ['Rafael Leão', 'Christian Pulisic', 'Théo Hernandez'],
        absentees: ['Ismaël Bennacer (Calf)'],
        tacticalStyle: 'Left-wing isolation and explosive transition speed',
      },
    },
    stats: {
      homeForm: ['W', 'W', 'W', 'D', 'W'],
      awayForm: ['W', 'L', 'W', 'W', 'D'],
      homeAvgScored: 2.2,
      homeAvgConceded: 0.7,
      awayAvgScored: 1.8,
      awayAvgConceded: 1.2,
      homeCleanSheetPct: 55,
      awayCleanSheetPct: 35,
      h2hSummary: 'Last 5 H2H: Inter 4 wins, Milan 1 win (avg 2.8 goals/game)',
    },
    odds: {
      home: 1.95,
      draw: 3.60,
      away: 3.85,
      over25: 1.75,
      under25: 2.05,
      bookmaker: 'Bet365',
    },
  },

  // 4. Germany: Bundesliga (Soccer)
  {
    fixtureId: 4,
    sport: 'soccer',
    country: 'Germany',
    homeTeam: 'Bayern Munich',
    awayTeam: 'Borussia Dortmund',
    kickoffDate: upcomingKickoff(99),
    league: 'Bundesliga',
    venue: 'Allianz Arena, Munich',
    round: 'Matchday 11 (Der Klassiker)',
    status: 'scheduled',
    lineupInfo: {
      home: {
        formation: '4-2-3-1',
        status: 'Predicted',
        keyPlayers: ['Harry Kane', 'Jamal Musiala', 'Michael Olise'],
        absentees: ['Hiroki Ito (Metatarsal)'],
        tacticalStyle: 'High counter-press and relentless wing overloads',
      },
      away: {
        formation: '4-3-3',
        status: 'Predicted',
        keyPlayers: ['Serhou Guirassy', 'Julian Brandt', 'Nico Schlotterbeck'],
        absentees: ['Karim Adeyemi (Muscle)'],
        tacticalStyle: 'Rapid vertical wing breaks and physical presence',
      },
    },
    stats: {
      homeForm: ['W', 'W', 'W', 'W', 'D'],
      awayForm: ['L', 'W', 'L', 'W', 'D'],
      homeAvgScored: 3.1,
      homeAvgConceded: 1.0,
      awayAvgScored: 1.9,
      awayAvgConceded: 1.7,
      homeCleanSheetPct: 40,
      awayCleanSheetPct: 20,
      h2hSummary: 'Last 5 H2H: Bayern 3 wins, Dortmund 1 win, 1 draw (avg 4.2 goals/game)',
    },
    odds: {
      home: 1.50,
      draw: 4.80,
      away: 5.80,
      over25: 1.40,
      under25: 3.00,
      bookmaker: 'Pinnacle',
    },
  },

  // 5. USA: Major League Soccer (Soccer)
  {
    fixtureId: 5,
    sport: 'soccer',
    country: 'USA',
    homeTeam: 'Inter Miami',
    awayTeam: 'LAFC',
    kickoffDate: upcomingKickoff(120),
    league: 'Major League Soccer (MLS)',
    venue: 'Chase Stadium, Fort Lauderdale',
    round: 'MLS Cup Playoff',
    status: 'scheduled',
    lineupInfo: {
      home: {
        formation: '4-3-3',
        status: 'Confirmed',
        keyPlayers: ['Lionel Messi', 'Luis Suárez', 'Sergio Busquets', 'Jordi Alba'],
        absentees: ['Facundo Farías (ACL)'],
        tacticalStyle: 'Centrally anchored playmaking with Messi roaming',
      },
      away: {
        formation: '4-3-3',
        status: 'Confirmed',
        keyPlayers: ['Denis Bouanga', 'Olivier Giroud', 'Mateusz Bogusz'],
        absentees: ['Cristian Olivera (Suspended)'],
        tacticalStyle: 'Direct wing speed and target forward hold-up play',
      },
    },
    stats: {
      homeForm: ['W', 'W', 'W', 'W', 'D'],
      awayForm: ['W', 'W', 'D', 'W', 'L'],
      homeAvgScored: 2.6,
      homeAvgConceded: 1.4,
      awayAvgScored: 2.1,
      awayAvgConceded: 1.3,
      homeCleanSheetPct: 25,
      awayCleanSheetPct: 30,
      h2hSummary: 'Last 3 H2H: Inter Miami 2 wins, LAFC 1 win (avg 3.7 goals/game)',
    },
    odds: {
      home: 1.85,
      draw: 3.90,
      away: 3.70,
      over25: 1.48,
      under25: 2.60,
      bookmaker: 'DraftKings',
    },
  },

  // 6. USA: Basketball (NBA)
  {
    fixtureId: 6,
    sport: 'basketball',
    country: 'USA',
    homeTeam: 'Boston Celtics',
    awayTeam: 'Los Angeles Lakers',
    kickoffDate: upcomingKickoff(140),
    league: 'NBA',
    venue: 'TD Garden, Boston',
    round: 'Regular Season',
    status: 'scheduled',
    lineupInfo: {
      home: {
        formation: 'Starting 5',
        status: 'Confirmed',
        keyPlayers: ['Jayson Tatum', 'Jaylen Brown', 'Derrick White', 'Jrue Holiday', 'Kristaps Porzingis'],
        absentees: ['None'],
        tacticalStyle: 'Five-out perimeter shooting and switch-heavy perimeter defense',
      },
      away: {
        formation: 'Starting 5',
        status: 'Confirmed',
        keyPlayers: ['LeBron James', 'Anthony Davis', 'Austin Reaves', "D'Angelo Russell"],
        absentees: ['Jarred Vanderbilt (Foot)'],
        tacticalStyle: 'Paint dominance, pick-and-roll creation, and interior rim protection',
      },
    },
    sportSpecificStats: {
      homePace: 101.4,
      awayPace: 100.8,
      homeORtg: 122.5,
      homeDRtg: 109.8,
      awayORtg: 115.2,
      awayDRtg: 114.1,
    },
    stats: {
      homeForm: ['W', 'W', 'W', 'W', 'L'],
      awayForm: ['W', 'L', 'W', 'L', 'W'],
      homeAvgScored: 120.4,
      homeAvgConceded: 109.2,
      awayAvgScored: 114.5,
      awayAvgConceded: 113.8,
      homeCleanSheetPct: 0,
      awayCleanSheetPct: 0,
      h2hSummary: 'Last 5 H2H: Celtics 4 wins, Lakers 1 win (Avg total 231.4 pts)',
    },
  },

  // 7. USA/Canada: Ice Hockey (NHL)
  {
    fixtureId: 7,
    sport: 'hockey',
    country: 'USA',
    homeTeam: 'Edmonton Oilers',
    awayTeam: 'Florida Panthers',
    kickoffDate: upcomingKickoff(163),
    league: 'NHL',
    venue: 'Rogers Place, Edmonton',
    round: 'Stanley Cup Rematch',
    status: 'scheduled',
    lineupInfo: {
      home: {
        formation: 'Lines 1-4 + Goalie',
        status: 'Confirmed',
        keyPlayers: ['Connor McDavid', 'Leon Draisaitl', 'Stuart Skinner (Starting G)'],
        absentees: ['Evander Kane (Hip)'],
        tacticalStyle: 'Elite rush offense and generational power play unit',
      },
      away: {
        formation: 'Lines 1-4 + Goalie',
        status: 'Confirmed',
        keyPlayers: ['Aleksander Barkov', 'Matthew Tkachuk', 'Sergei Bobrovsky (Starting G)'],
        absentees: ['None'],
        tacticalStyle: 'Relentless forecheck, physical neutral-zone trap, and clutch goaltending',
      },
    },
    sportSpecificStats: {
      homeAttack: 3.5,
      homeGAA: 2.7,
      awayAttack: 3.2,
      awayGAA: 2.5,
    },
    stats: {
      homeForm: ['W', 'W', 'L', 'W', 'W'],
      awayForm: ['W', 'W', 'W', 'L', 'W'],
      homeAvgScored: 3.6,
      homeAvgConceded: 2.8,
      awayAvgScored: 3.4,
      awayAvgConceded: 2.6,
      homeCleanSheetPct: 15,
      awayCleanSheetPct: 20,
      h2hSummary: 'Stanley Cup Final rematch; Florida won series 4-3',
    },
  },

  // 8. International: Tennis (ATP)
  {
    fixtureId: 8,
    sport: 'tennis',
    country: 'International',
    homeTeam: 'Carlos Alcaraz',
    awayTeam: 'Jannik Sinner',
    kickoffDate: upcomingKickoff(188),
    league: 'ATP Masters 1000',
    venue: 'Centre Court, Indoor Hard',
    round: 'Final',
    status: 'scheduled',
    lineupInfo: {
      home: {
        formation: 'Singles',
        status: 'Confirmed',
        keyPlayers: ['Carlos Alcaraz (World No. 2)'],
        absentees: ['Full Fitness'],
        tacticalStyle: 'All-court aggression, heavy topspin forehand, and drop-shot variety',
      },
      away: {
        formation: 'Singles',
        status: 'Confirmed',
        keyPlayers: ['Jannik Sinner (World No. 1)'],
        absentees: ['Full Fitness'],
        tacticalStyle: 'Blistering baseline velocity, explosive backhand, and improved first serve',
      },
    },
    sportSpecificStats: {
      player1Hold: 0.87,
      player2Hold: 0.89,
      surface: 'Hard',
    },
    stats: {
      homeForm: ['W', 'W', 'W', 'W', 'W'],
      awayForm: ['W', 'W', 'W', 'W', 'W'],
      homeAvgScored: 2.1,
      homeAvgConceded: 0.4,
      awayAvgScored: 2.3,
      awayAvgConceded: 0.3,
      homeCleanSheetPct: 70,
      awayCleanSheetPct: 75,
      h2hSummary: 'H2H Tied 6-6 (all-time great rivalry)',
    },
  },

  // 9. Italy: Serie A (Soccer)
  {
    fixtureId: 9,
    sport: 'soccer',
    country: 'Italy',
    homeTeam: 'Napoli',
    awayTeam: 'Juventus',
    kickoffDate: upcomingKickoff(212),
    league: 'Serie A',
    venue: 'Stadio Diego Armando Maradona, Naples',
    round: 'Matchday 14',
    status: 'scheduled',
    lineupInfo: {
      home: {
        formation: '4-3-3',
        status: 'Confirmed',
        keyPlayers: ['Romelu Lukaku', 'Khvicha Kvaratskhelia', 'Stanislav Lobotka'],
        absentees: ['Matteo Politano (Thigh)'],
        tacticalStyle: 'Patient build-up with quick switches into the left half-space',
      },
      away: {
        formation: '3-5-2',
        status: 'Predicted',
        keyPlayers: ['Dušan Vlahović', 'Kenan Yıldız', 'Manuel Locatelli'],
        absentees: ['Gleison Bremer (Knee)'],
        tacticalStyle: 'Compact mid-block and direct vertical transitions',
      },
    },
    stats: {
      homeForm: ['W', 'W', 'D', 'W', 'W'],
      awayForm: ['W', 'D', 'W', 'L', 'D'],
      homeAvgScored: 1.9,
      homeAvgConceded: 0.8,
      awayAvgScored: 1.4,
      awayAvgConceded: 0.9,
      homeCleanSheetPct: 45,
      awayCleanSheetPct: 40,
      h2hSummary: 'Last 5 H2H: Napoli 2 wins, Juventus 2 wins, 1 draw (avg 2.4 goals/game)',
    },
    odds: {
      home: 2.10,
      draw: 3.40,
      away: 3.60,
      over25: 2.00,
      under25: 1.85,
      bttsYes: 1.90,
      bttsNo: 1.90,
      bookmaker: 'Bet365',
    },
  },

  // 10. Germany: Bundesliga (Soccer)
  {
    fixtureId: 10,
    sport: 'soccer',
    country: 'Germany',
    homeTeam: 'Bayer Leverkusen',
    awayTeam: 'RB Leipzig',
    kickoffDate: upcomingKickoff(236),
    league: 'Bundesliga',
    venue: 'BayArena, Leverkusen',
    round: 'Matchday 12',
    status: 'scheduled',
    lineupInfo: {
      home: {
        formation: '3-4-2-1',
        status: 'Confirmed',
        keyPlayers: ['Florian Wirtz', 'Patrik Schick', 'Alejandro Grimaldo'],
        absentees: ['Jeremie Frimpong (Ankle)'],
        tacticalStyle: 'Positional rotations with aggressive wing-back overlaps',
      },
      away: {
        formation: '4-2-2-2',
        status: 'Predicted',
        keyPlayers: ['Lois Openda', 'Xavi Simons', 'David Raum'],
        absentees: ['Dani Olmo (Calf)'],
        tacticalStyle: 'High-pressing vertical breaks through the half-spaces',
      },
    },
    stats: {
      homeForm: ['W', 'W', 'W', 'D', 'W'],
      awayForm: ['W', 'L', 'W', 'W', 'D'],
      homeAvgScored: 2.4,
      homeAvgConceded: 1.0,
      awayAvgScored: 2.0,
      awayAvgConceded: 1.2,
      homeCleanSheetPct: 35,
      awayCleanSheetPct: 30,
      h2hSummary: 'Last 5 H2H: Leverkusen 2 wins, Leipzig 2 wins, 1 draw (avg 3.6 goals/game)',
    },
    odds: {
      home: 2.25,
      draw: 3.55,
      away: 3.00,
      over25: 1.50,
      under25: 2.55,
      bttsYes: 1.55,
      bttsNo: 2.40,
      bookmaker: 'Pinnacle',
    },
  },

  // 11. Australia: A-League Men (Soccer)
  {
    fixtureId: 11,
    sport: 'soccer',
    country: 'Australia',
    homeTeam: 'Melbourne City',
    awayTeam: 'Sydney FC',
    kickoffDate: upcomingKickoff(260),
    league: 'A-League Men',
    venue: 'AAMI Park, Melbourne',
    round: 'Regular Season - Round 8',
    status: 'scheduled',
    lineupInfo: {
      home: {
        formation: '4-3-3',
        status: 'Predicted',
        keyPlayers: ['Jamie Maclaren', 'Mathew Leckie', 'Steven Ugarković'],
        absentees: ['Andrew Nabbout (Hamstring)'],
        tacticalStyle: 'Fast wing isolation and early crosses into the box',
      },
      away: {
        formation: '4-2-3-1',
        status: 'Predicted',
        keyPlayers: ['Joe Lolley', 'Patryk Klimala', 'Anthony Caceres'],
        absentees: ['Jack Rodwell (Suspended)'],
        tacticalStyle: 'Possession-heavy build-up with inverted wingers',
      },
    },
    stats: {
      homeForm: ['W', 'D', 'W', 'L', 'W'],
      awayForm: ['W', 'W', 'D', 'L', 'D'],
      homeAvgScored: 2.0,
      homeAvgConceded: 1.4,
      awayAvgScored: 1.7,
      awayAvgConceded: 1.3,
      homeCleanSheetPct: 25,
      awayCleanSheetPct: 20,
      h2hSummary: 'Last 5 H2H: Melbourne City 3 wins, Sydney FC 1 win, 1 draw (avg 3.1 goals/game)',
    },
    odds: {
      home: 2.05,
      draw: 3.60,
      away: 3.40,
      over25: 1.62,
      under25: 2.30,
      bttsYes: 1.60,
      bttsNo: 2.30,
      bookmaker: 'Sportsbet',
    },
  },

  // 12. Japan: J1 League (Soccer)
  {
    fixtureId: 12,
    sport: 'soccer',
    country: 'Japan',
    homeTeam: 'Urawa Red Diamonds',
    awayTeam: 'Kawasaki Frontale',
    kickoffDate: upcomingKickoff(284),
    league: 'J1 League',
    venue: 'Saitama Stadium 2002, Saitama',
    round: 'Matchday 34',
    status: 'scheduled',
    lineupInfo: {
      home: {
        formation: '4-4-2',
        status: 'Predicted',
        keyPlayers: ['Thiago Santana', 'Atsuki Ito', 'Hiroki Sakai'],
        absentees: ['Tomoaki Okubo (Knee)'],
        tacticalStyle: 'Organised pressing lines and quick wide combinations',
      },
      away: {
        formation: '4-3-3',
        status: 'Predicted',
        keyPlayers: ['Akihiro Ienaga', 'Shin Yamada', 'Miki Yamane'],
        absentees: ['Jung Sung-ryong (Calf)'],
        tacticalStyle: 'Rhythmic possession and third-man runs behind the defence',
      },
    },
    stats: {
      homeForm: ['W', 'D', 'L', 'W', 'D'],
      awayForm: ['W', 'W', 'D', 'W', 'L'],
      homeAvgScored: 1.6,
      homeAvgConceded: 1.2,
      awayAvgScored: 1.8,
      awayAvgConceded: 1.1,
      homeCleanSheetPct: 30,
      awayCleanSheetPct: 35,
      h2hSummary: 'Last 5 H2H: Kawasaki 3 wins, Urawa 1 win, 1 draw (avg 2.9 goals/game)',
    },
    odds: {
      home: 2.60,
      draw: 3.30,
      away: 2.65,
      over25: 1.80,
      under25: 2.00,
      bttsYes: 1.72,
      bttsNo: 2.10,
      bookmaker: 'Bet365',
    },
  },

  // 13. South Korea: K League 1 (Soccer)
  {
    fixtureId: 13,
    sport: 'soccer',
    country: 'South Korea',
    homeTeam: 'Ulsan HD',
    awayTeam: 'Jeonbuk Motors',
    kickoffDate: upcomingKickoff(308),
    league: 'K League 1',
    venue: 'Ulsan Munsu Football Stadium, Ulsan',
    round: 'Final Round - Matchday 38',
    status: 'scheduled',
    lineupInfo: {
      home: {
        formation: '4-1-4-1',
        status: 'Predicted',
        keyPlayers: ['Joo Min-kyu', 'Gustav Ludwigson', 'Lee Chung-yong'],
        absentees: ['Kim Young-gwon (Hamstring)'],
        tacticalStyle: 'Mid-block discipline with direct service into the striker',
      },
      away: {
        formation: '4-4-2',
        status: 'Predicted',
        keyPlayers: ['Song Min-kyu', 'Tiago Orobó', 'Hong Jeong-ho'],
        absentees: ['Ryu Jae-moon (Suspended)'],
        tacticalStyle: 'Physical duels and rapid counter-attacks down the flanks',
      },
    },
    stats: {
      homeForm: ['W', 'W', 'D', 'W', 'L'],
      awayForm: ['D', 'W', 'L', 'D', 'W'],
      homeAvgScored: 1.8,
      homeAvgConceded: 1.1,
      awayAvgScored: 1.5,
      awayAvgConceded: 1.4,
      homeCleanSheetPct: 30,
      awayCleanSheetPct: 25,
      h2hSummary: 'Last 5 H2H: Ulsan 2 wins, Jeonbuk 2 wins, 1 draw (avg 2.6 goals/game)',
    },
    odds: {
      home: 2.20,
      draw: 3.30,
      away: 3.20,
      over25: 1.95,
      under25: 1.85,
      bttsYes: 1.85,
      bttsNo: 1.95,
      bookmaker: 'Pinnacle',
    },
  },

  // 14. Saudi Arabia: Saudi Pro League (Soccer)
  {
    fixtureId: 14,
    sport: 'soccer',
    country: 'Saudi Arabia',
    homeTeam: 'Al-Hilal',
    awayTeam: 'Al-Nassr',
    kickoffDate: upcomingKickoff(332),
    league: 'Saudi Pro League',
    venue: 'Kingdom Arena, Riyadh',
    round: 'Riyadh Derby - Matchday 15',
    status: 'scheduled',
    lineupInfo: {
      home: {
        formation: '4-2-3-1',
        status: 'Confirmed',
        keyPlayers: ['Aleksandar Mitrović', 'Rúben Neves', 'Salem Al-Dawsari'],
        absentees: ['Kalidou Koulibaly (Thigh)'],
        tacticalStyle: 'Controlled possession with aggressive full-back overlaps',
      },
      away: {
        formation: '4-3-3',
        status: 'Confirmed',
        keyPlayers: ['Cristiano Ronaldo', 'Sadio Mané', 'Otávio'],
        absentees: ['Aymeric Laporte (Muscle)'],
        tacticalStyle: 'Direct service to the striker and fast wide transitions',
      },
    },
    stats: {
      homeForm: ['W', 'W', 'W', 'D', 'W'],
      awayForm: ['W', 'W', 'L', 'W', 'W'],
      homeAvgScored: 2.6,
      homeAvgConceded: 0.9,
      awayAvgScored: 2.4,
      awayAvgConceded: 1.1,
      homeCleanSheetPct: 45,
      awayCleanSheetPct: 35,
      h2hSummary: 'Last 5 H2H: Al-Hilal 3 wins, Al-Nassr 1 win, 1 draw (avg 3.5 goals/game)',
    },
    odds: {
      home: 2.30,
      draw: 3.50,
      away: 2.95,
      over25: 1.45,
      under25: 2.70,
      bttsYes: 1.50,
      bttsNo: 2.50,
      bookmaker: 'Bet365',
    },
  },

  // 15. Italy: Serie B (Soccer)
  {
    fixtureId: 15,
    sport: 'soccer',
    country: 'Italy',
    homeTeam: 'Palermo',
    awayTeam: 'Sampdoria',
    kickoffDate: upcomingKickoff(356),
    league: 'Serie B',
    venue: 'Stadio Renzo Barbera, Palermo',
    round: 'Matchday 16',
    status: 'scheduled',
    lineupInfo: {
      home: {
        formation: '4-3-3',
        status: 'Predicted',
        keyPlayers: ['Matteo Brunori', 'Jacopo Segre', 'Claudio Gomes'],
        absentees: ['None'],
        tacticalStyle: 'Direct wing play with quick vertical transitions',
      },
      away: {
        formation: '4-2-3-1',
        status: 'Predicted',
        keyPlayers: ['Manolo Gabbiadini', 'Fabio Depaoli', 'Tommaso Augello'],
        absentees: ['Ignacio Pussetto (Hamstring)'],
        tacticalStyle: 'Patient build-up with emphasis on left-flank overloads',
      },
    },
    stats: {
      homeForm: ['W', 'D', 'W', 'W', 'L'],
      awayForm: ['D', 'W', 'L', 'D', 'W'],
      homeAvgScored: 1.7,
      homeAvgConceded: 1.0,
      awayAvgScored: 1.4,
      awayAvgConceded: 1.2,
      homeCleanSheetPct: 35,
      awayCleanSheetPct: 30,
      h2hSummary: 'Last 5 H2H: Palermo 2 wins, Sampdoria 2 wins, 1 draw (avg 2.5 goals/game)',
    },
    odds: {
      home: 2.00,
      draw: 3.30,
      away: 3.60,
      over25: 1.85,
      under25: 1.95,
      bttsYes: 1.80,
      bttsNo: 2.00,
      bookmaker: 'Bet365',
    },
  },

  // 16. Germany: 2. Bundesliga (Soccer)
  {
    fixtureId: 16,
    sport: 'soccer',
    country: 'Germany',
    homeTeam: 'Hamburger SV',
    awayTeam: 'Hertha BSC',
    kickoffDate: upcomingKickoff(380),
    league: '2. Bundesliga',
    venue: 'Volksparkstadion, Hamburg',
    round: 'Matchday 13',
    status: 'scheduled',
    lineupInfo: {
      home: {
        formation: '4-3-3',
        status: 'Predicted',
        keyPlayers: ['Robert Glatzel', 'László Bénes', 'Jonas Meffert'],
        absentees: ['Bakery Jatta (Suspended)'],
        tacticalStyle: 'High pressing with rapid wide transitions',
      },
      away: {
        formation: '4-2-3-1',
        status: 'Predicted',
        keyPlayers: ['Haris Tabaković', 'Fabian Reese', 'Jonjoe Kenny'],
        absentees: ['Deyovaisio Zeefuik (Calf)'],
        tacticalStyle: 'Possession-heavy build-up with inverted wingers',
      },
    },
    stats: {
      homeForm: ['W', 'W', 'D', 'W', 'L'],
      awayForm: ['D', 'L', 'W', 'D', 'W'],
      homeAvgScored: 2.0,
      homeAvgConceded: 1.2,
      awayAvgScored: 1.5,
      awayAvgConceded: 1.4,
      homeCleanSheetPct: 30,
      awayCleanSheetPct: 25,
      h2hSummary: 'Last 5 H2H: Hamburg 3 wins, Hertha 1 win, 1 draw (avg 3.0 goals/game)',
    },
    odds: {
      home: 2.10,
      draw: 3.40,
      away: 3.30,
      over25: 1.70,
      under25: 2.15,
      bttsYes: 1.65,
      bttsNo: 2.20,
      bookmaker: 'Pinnacle',
    },
  },

  // 17. Asia: AFC Champions League Elite (Soccer)
  {
    fixtureId: 17,
    sport: 'soccer',
    country: 'United Arab Emirates',
    homeTeam: 'Al-Ain',
    awayTeam: 'Yokohama F. Marinos',
    kickoffDate: upcomingKickoff(404),
    league: 'AFC Champions League Elite',
    venue: 'Hazza bin Zayed Stadium, Al Ain',
    round: 'League Stage - Matchday 5',
    status: 'scheduled',
    lineupInfo: {
      home: {
        formation: '4-2-3-1',
        status: 'Predicted',
        keyPlayers: ['Kodjo Laba', 'Soufiane Rahimi', 'Kaku'],
        absentees: ['None'],
        tacticalStyle: 'Direct service into the striker with fast wide breaks',
      },
      away: {
        formation: '4-3-3',
        status: 'Predicted',
        keyPlayers: ['Anderson Lopes', 'Yan Matheus', 'Takuma Nishimura'],
        absentees: ['Takuya Kida (Suspended)'],
        tacticalStyle: 'Rhythmic possession with third-man runs behind the defence',
      },
    },
    stats: {
      homeForm: ['W', 'W', 'D', 'W', 'W'],
      awayForm: ['W', 'D', 'W', 'L', 'D'],
      homeAvgScored: 2.1,
      homeAvgConceded: 1.0,
      awayAvgScored: 1.8,
      awayAvgConceded: 1.3,
      homeCleanSheetPct: 40,
      awayCleanSheetPct: 30,
      h2hSummary: 'Last 3 H2H: Al-Ain 1 win, Yokohama 1 win, 1 draw (avg 3.2 goals/game)',
    },
    odds: {
      home: 2.30,
      draw: 3.20,
      away: 3.00,
      over25: 1.60,
      under25: 2.30,
      bttsYes: 1.62,
      bttsNo: 2.25,
      bookmaker: 'Bet365',
    },
  },

  // 18. Italy: Serie B (Soccer)
  {
    fixtureId: 18,
    sport: 'soccer',
    country: 'Italy',
    homeTeam: 'Monza',
    awayTeam: 'Venezia',
    kickoffDate: upcomingKickoff(428),
    league: 'Serie B',
    venue: 'Stadio Brianteo, Monza',
    round: 'Matchday 16',
    status: 'scheduled',
    lineupInfo: {
      home: {
        formation: '3-4-2-1',
        status: 'Predicted',
        keyPlayers: ['Dany Mota', 'Andrea Colpani', 'Pedro Pereira'],
        absentees: ['Samuele Birindelli (Knee)'],
        tacticalStyle: 'Compact three-at-the-back shape with quick counter-attacks',
      },
      away: {
        formation: '4-2-3-1',
        status: 'Predicted',
        keyPlayers: ['Joel Pohjanpalo', 'Nicholas Pierini', 'Hans Nicolussi Caviglia'],
        absentees: ['Gianluca Busio (Thigh)'],
        tacticalStyle: 'Short passing build-up with a focus on central overloads',
      },
    },
    stats: {
      homeForm: ['W', 'W', 'D', 'L', 'W'],
      awayForm: ['L', 'D', 'W', 'L', 'D'],
      homeAvgScored: 1.8,
      homeAvgConceded: 0.9,
      awayAvgScored: 1.3,
      awayAvgConceded: 1.5,
      homeCleanSheetPct: 40,
      awayCleanSheetPct: 20,
      h2hSummary: 'Last 5 H2H: Monza 2 wins, Venezia 2 wins, 1 draw (avg 2.4 goals/game)',
    },
    odds: {
      home: 1.95,
      draw: 3.35,
      away: 3.80,
      over25: 1.90,
      under25: 1.90,
      bttsYes: 1.85,
      bttsNo: 1.95,
      bookmaker: 'Pinnacle',
    },
  },

  // 19. Germany: 2. Bundesliga (Soccer)
  {
    fixtureId: 19,
    sport: 'soccer',
    country: 'Germany',
    homeTeam: 'Fortuna Düsseldorf',
    awayTeam: 'Nürnberg',
    kickoffDate: upcomingKickoff(452),
    league: '2. Bundesliga',
    venue: 'Merkur Spiel-Arena, Düsseldorf',
    round: 'Matchday 13',
    status: 'scheduled',
    lineupInfo: {
      home: {
        formation: '4-2-3-1',
        status: 'Predicted',
        keyPlayers: ['Vincent Vermeij', 'Isak Johannesson', 'Tim Oberdorf'],
        absentees: ['Dzenan Pejcinovic (Ankle)'],
        tacticalStyle: 'Patient possession with early crosses from the flanks',
      },
      away: {
        formation: '4-3-3',
        status: 'Predicted',
        keyPlayers: ['Stefanos Tzimas', 'Julian Justvan', 'Robin Knoche'],
        absentees: ['Tim Handwerker (Suspended)'],
        tacticalStyle: 'High line with aggressive pressing in the middle third',
      },
    },
    stats: {
      homeForm: ['W', 'D', 'W', 'D', 'W'],
      awayForm: ['W', 'L', 'W', 'W', 'D'],
      homeAvgScored: 1.9,
      homeAvgConceded: 1.1,
      awayAvgScored: 1.8,
      awayAvgConceded: 1.2,
      homeCleanSheetPct: 30,
      awayCleanSheetPct: 25,
      h2hSummary: 'Last 5 H2H: Düsseldorf 2 wins, Nürnberg 2 wins, 1 draw (avg 2.8 goals/game)',
    },
    odds: {
      home: 2.15,
      draw: 3.35,
      away: 3.20,
      over25: 1.68,
      under25: 2.20,
      bttsYes: 1.70,
      bttsNo: 2.10,
      bookmaker: 'Bet365',
    },
  },

  // 20. Germany: 2. Bundesliga (Soccer)
  {
    fixtureId: 20,
    sport: 'soccer',
    country: 'Germany',
    homeTeam: 'Schalke 04',
    awayTeam: 'Hannover 96',
    kickoffDate: upcomingKickoff(476),
    league: '2. Bundesliga',
    venue: 'Veltins-Arena, Gelsenkirchen',
    round: 'Matchday 13',
    status: 'scheduled',
    lineupInfo: {
      home: {
        formation: '4-2-3-1',
        status: 'Predicted',
        keyPlayers: ['Moussa Sylla', 'Amin Younes', 'Kenan Karaman'],
        absentees: ['Paul Seguin (Muscle)'],
        tacticalStyle: 'Direct wing play with quick switches to the far side',
      },
      away: {
        formation: '4-4-2',
        status: 'Predicted',
        keyPlayers: ['Nicolo Tresoldi', 'Havard Nielsen', 'Enzo Leopold'],
        absentees: ['Jannik Dehm (Calf)'],
        tacticalStyle: 'Deep block with fast breaks through the two strikers',
      },
    },
    stats: {
      homeForm: ['W', 'W', 'L', 'W', 'D'],
      awayForm: ['D', 'W', 'D', 'L', 'W'],
      homeAvgScored: 2.0,
      homeAvgConceded: 1.0,
      awayAvgScored: 1.5,
      awayAvgConceded: 1.3,
      homeCleanSheetPct: 35,
      awayCleanSheetPct: 30,
      h2hSummary: 'Last 5 H2H: Schalke 2 wins, Hannover 2 wins, 1 draw (avg 2.6 goals/game)',
    },
    odds: {
      home: 2.05,
      draw: 3.40,
      away: 3.40,
      over25: 1.75,
      under25: 2.05,
      bttsYes: 1.72,
      bttsNo: 2.05,
      bookmaker: 'Pinnacle',
    },
  },
];
