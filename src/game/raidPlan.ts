/** Numbered operations are stable save and replay IDs. Coordinates are
 * local to a fictional 112 m proving ground. */
export type RaidId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type OrderKind = 'marine' | 'strafe' | 'stealth' | 'veto' | 'ice' | 'leopard' | 'hornet' | 'hook' | 'aurora';
export const powers: OrderKind[] = ['marine', 'strafe', 'stealth', 'veto'];
export const service: Record<OrderKind, string> = {
  marine: 'Marine demolition',
  strafe: 'A-10 strafe',
  stealth: 'Stealth bunker buster',
  veto: 'Executive veto',
  ice: 'Icebreaker',
  leopard: 'Leopard pincer',
  hornet: 'CF-18 crossfire',
  hook: 'Chinook recovery',
  aurora: 'Northern Lights',
};
export type Facility = 'radar' | 'depot' | 'hangar' | 'vault' | 'tower';
export interface Site {
  kind: Facility;
  label: string;
  x: number;
  y: number;
}
export interface Operation {
  id: RaidId;
  name: string;
  state: string;
  call: string;
  region: string;
  time: number;
  color: number;
  intro: string;
  reward: string;
  sites: Site[];
  archive: [number, number];
  pad: [number, number];
}
const site = (kind: Facility, label: string, x: number, y: number): Site => ({ kind, label, x, y });
export const operations: Operation[] = [
  {
    id: 1,
    name: 'Fort Carbon Copy',
    state: 'Virginia',
    region: 'US-VA',
    call: 'Rubber Stamp',
    time: 185,
    color: 0x658454,
    intro:
      'Two offices keep issuing the same stop order. Send the Marines to both. Drive up the middle to sign the transfer.',
    reward: 'A-10 strafing runs',
    sites: [site('depot', 'Supply office', 41, 73), site('tower', 'Dispatch', 70, 64)],
    archive: [39, 40],
    pad: [56, 87],
  },
  {
    id: 2,
    name: 'Red Tape Air Station',
    state: 'Arizona',
    region: 'US-AZ',
    call: 'Paper Airplane',
    time: 195,
    color: 0xd48c59,
    intro: 'The hangars share a flight line. Take out radar or cut power, then draw one pass through all three.',
    reward: 'Stealth bunker busters',
    sites: [
      site('radar', 'Flight radar', 70, 74),
      site('hangar', 'Hangar A', 31, 38),
      site('hangar', 'Hangar B', 40, 38),
      site('hangar', 'Hangar C', 49, 38),
    ],
    archive: [72, 38],
    pad: [56, 81],
  },
  {
    id: 3,
    name: 'Camp Permafrost',
    state: 'Alaska',
    region: 'US-AK',
    call: 'Cold Storage',
    time: 205,
    color: 0x6394a6,
    intro:
      'Two buried vaults still answer to a paper general. A stealth drop hits twice. Get the surface relay with a plow or the Marines.',
    reward: 'Executive veto',
    sites: [site('radar', 'Uplink', 39, 69), site('vault', 'West vault', 12, 36), site('vault', 'East vault', 76, 29)],
    archive: [74, 65],
    pad: [56, 78],
  },
  {
    id: 4,
    name: 'Mount Appropriations',
    state: 'Nevada',
    region: 'US-NV',
    call: 'Final Notice',
    time: 225,
    color: 0xac6444,
    intro:
      'The last general has a backup of the backup. Silence the dish, rake the flight line and crack both vaults. Expect fire at the transfer pad.',
    reward: 'Permanent reserve order',
    sites: [
      site('radar', 'Sky shield', 41, 74),
      site('hangar', 'North wing', 66, 39),
      site('hangar', 'Air wing', 75, 39),
      site('hangar', 'Reserve wing', 84, 39),
      site('vault', 'Black vault', 39, 33),
      site('vault', 'Gold vault', 75, 67),
    ],
    archive: [39, 61],
    pad: [56, 75],
  },
];
/** Ottawa commissions the Canadian branch independently of Washington.
 * These IDs are recorded on disk. U.S. operation IDs stay 1 through 4. */
export const canadianPosts: Operation[] = [
  {
    id: 5,
    name: 'Camp Thin Ice',
    region: 'CA-MB',
    state: 'Manitoba',
    call: 'Home Ice',
    time: 205,
    color: 0x85c4d6,
    reward: 'Leopard pincer',
    intro: 'The rink crew salted the approaches. Cut both plants and stop the ice machine. Its second lap is quicker.',
    sites: [
      site('depot', 'West chiller', 38, 70),
      site('depot', 'East chiller', 75, 68),
      site('tower', 'Ice control', 75, 32),
    ],
    archive: [34, 35],
    pad: [56, 82],
  },
  {
    id: 6,
    name: 'Prairie Crown',
    region: 'CA-AB',
    state: 'Alberta',
    call: 'Heavy Weather',
    time: 220,
    color: 0xd1a760,
    reward: 'CF-18 crossfire',
    intro:
      'Two Leopards cover the rail yard. Break their positions or tow them off duty. The buried strongboxes need armor.',
    sites: [
      site('tower', 'Signal box', 39, 72),
      site('vault', 'West strongbox', 33, 32),
      site('vault', 'East strongbox', 77, 30),
    ],
    archive: [78, 67],
    pad: [56, 78],
  },
  {
    id: 7,
    name: 'Station Parallaxe',
    region: 'CA-QC',
    state: 'Québec',
    call: 'Double Take',
    time: 235,
    color: 0x6699ac,
    reward: 'Chinook recovery',
    intro: 'Radar guides a second strike at your cab. Drop the dish, then align one CF-18 cross with the hangars.',
    sites: [
      site('radar', 'Radar nord', 40, 70),
      site('hangar', 'Mirage', 66, 35),
      site('hangar', 'Reflet', 76, 35),
      site('hangar', 'Écho', 86, 35),
      site('hangar', 'Ombre', 76, 25),
      site('hangar', 'Soleil', 76, 45),
    ],
    archive: [32, 29],
    pad: [56, 74],
  },
  {
    id: 8,
    name: 'Fort Midnight Sun',
    region: 'CA-NU',
    state: 'Nunavut',
    call: 'Polar Night',
    time: 260,
    color: 0x749ebf,
    reward: 'Northern Lights',
    intro:
      'A mobile HQ holds the last signature. Cut the dish, flight line and vaults to flush it from the storm. Watch for its escort.',
    sites: [
      site('radar', 'Storm relay', 72, 70),
      site('hangar', 'Polar west', 30, 34),
      site('hangar', 'Polar core', 40, 34),
      site('hangar', 'Polar east', 50, 34),
      site('vault', 'Cold vault', 76, 33),
      site('vault', 'Deep vault', 36, 68),
    ],
    archive: [78, 12],
    pad: [56, 70],
  },
];
export const canadaPowers: OrderKind[] = ['ice', 'leopard', 'hornet', 'hook', 'aurora'];
export const canadian = (kind: OrderKind) => canadaPowers.includes(kind);
export const operation = (n: number) => (n > 4 ? canadianPosts : operations).find((o) => o.id === n);
export const validRaid = (n: unknown): n is RaidId =>
  Number.isInteger(n) && Number(n) >= 1 && Number(n) <= operations.length + canadianPosts.length;
export function raidUrl(n: number, practice: boolean) {
  return '?raid=' + n + (practice ? '&practice=1' : '');
}
