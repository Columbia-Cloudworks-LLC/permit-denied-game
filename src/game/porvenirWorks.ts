import { renewalTotal, type Renewal } from './renewal';

const names: Record<string, string> = {
  'vp.marisol': 'Panadería Porvenir', 'vp.rafa': 'Taller de Rafa', 'vp.department': 'Reconstruction department',
  'vp.otra': 'Otra Vez Llantas', 'vp.sol': 'Llantas Sol', 'vp.pavilion': 'Ribbon pavilion',
  'vp.archive': 'Museum', 'vp.shop': 'Heavy Shop', 'vp.key': 'Key display', 'vp.statue': 'Bronze monument',
  'vp.corte': 'El Buen Corte', 'vp.presidencia': 'Municipal offices', 'vp.rack': 'Bulletin board',
  'vp.stadium': 'Los Bandidos stadium', 'vp.concessions': 'Concessions', 'vp.tornillo': 'El Último Tornillo',
  'vp.cine': 'Cine Iris', 'vp.hoses': 'Mangueras Ya', 'vp.kiosk': 'Kiosco', 'vp.hq-0': 'Workshop',
};

export function propertyName(id: string): string {
  return names[id] ?? id.slice(3).replaceAll('-', ' ').replace(/^./, x => x.toUpperCase());
}

export const industry = ['Local contractors', 'Departamento de Reconstrucción', 'Municipal reconstruction depot',
  'Reconstruction headquarters', 'Institute of Advanced Reconstruction'];

type Story = [desk: string, title: string, detail: string];

/** The archive reconstructs clippings from actual property history, with no growing article log. */
export function worksStories(s: Renewal, archive = false): Story[] {
  const articles: Story[] = [];
  const sites = Object.entries(s.lots).filter(([, lot]) => archive || lot.phase !== 'ready');
  const active = new Map(sites);
  const many = sites.length;
  const inProgress = sites.filter(([, lot]) => lot.phase === 'work').length;
  const rafa = active.get('vp.rafa');
  const bread = active.get('vp.marisol');
  const monument = active.get('vp.statue');
  const sol = active.has('vp.sol') || active.has('vp.sol-sign');
  const otra = active.has('vp.otra') || active.has('vp.otra-sign');
  if (s.key && (archive || s.awardEdition || s.ceremony)) {
    articles.push(['Mayor’s office', 'Local contractor receives Key to the City',
      'Vera cited exceptional service to local trades. Asked why a key was necessary, she conceded that the recipient had never had much trouble getting in.']);
  }
  if (!archive && (s.peaceful ?? 0) >= 3 && !Object.keys(s.pending ?? {}).length) {
    articles.push(['Economy', 'Construction slowdown enters visit ' + s.peaceful,
      'Economists remain cautiously optimistic. The spare storefront crew spent the morning finishing a crossword. At noon someone heard tracks.']);
  }
  if (active.has('vp.department')) articles.push(['Public tender', 'Rebuilding firm wins bid to rebuild itself',
    'The winning bid included free delivery, a generous warranty and a very short commute. Elena has asked the firm to keep the plans.']);
  if (!archive && many >= 6) articles.push(['Special edition', 'Mayor thanks one customer for ' + many + ' projects',
    inProgress + ' still on site. The ribbon supplier has started measuring orders in city blocks.']);
  if (sol || otra) {
    articles.push(['The boulevard', sol && otra ? 'Tire shops declare a temporary tie' : (sol ? 'Otra Vez' : 'Llantas Sol') + ' claims largest sign',
      sol && otra ? 'Both owners agreed to share the same temporary sign. They are taking turns being listed first.' :
        'The record holder has offered the use of a ladder, a compressor and the good paintbrush to its closest competitor.']);
  }
  if (bread) articles.push(['Breakfast', bread.phase === 'work' ? 'Same great tacos, temporarily different building' :
    'Marisol honors loyalty cards from all ' + (bread.count + 1) + ' bakeries',
    bread.phase === 'work' ? 'Marisol has moved breakfast to the trailer. The first order was ready before the building inspector found a place to park.' :
    '“Your usual?” she asked. The customer had come in for a permit. He left with two orders of machacado.']);
  if (rafa) articles.push(['Workshop', 'Rafa files work order Nº ' + rafa.count,
    rafa.count === 1 ? '“I was thinking about expanding anyway.”' : rafa.count === 2 ? '“This time we’re putting the compressor somewhere else.”' :
    rafa.count < 5 ? '“See those numbers on the walls? They match the ones on the floor.”' :
    rafa.count === 5 ? '“I ordered another building. They gave me a volume discount.”' :
    '“Preferred customer.” Rafa showed us his spare garage. It was stacked neatly behind the garage.']);
  if (monument) articles.push(['Arts', monument.phase === 'work' ? 'Town restores its most frequently replaced heritage' : 'New bronze passes inspection from one side',
    monument.phase === 'work' ? 'The original pedestal survives. The sculptor has been sent a photograph and asked to look at it this time.' :
    'The committee has acquired ' + ['a tiny tractor', 'a riding mower', 'a wheel loader', 'a bulldozer facing the other way'][(monument.count - 1) % 4] + '. The sculptor has already been paid.']);
  if (active.has('vp.pavilion')) articles.push(['Society', 'Grand reopening pavilion to hold grand reopening',
    'Mayor Vera arranged a second ribbon in case the first ceremony runs short. The scissors now have their own service contract.']);
  if (active.has('vp.stadium') || active.has('vp.scoreboard') || active.has('vp.concessions')) {
    articles.push(['Los Bandidos', 'Recibos seek ruling on temporary runs',
      'Accounting wants to know if games played during construction count toward the season. The league would like to see the final score first.']);
  }
  if (active.has('vp.archive') || active.has('vp.key')) articles.push(['Collection', 'Museum moves exhibits to safety',
    'The golden filing cabinet was briefly considered for active duty. All items on the inventory remain accounted for.']);
  if (active.has('vp.shop')) articles.push(['Service', 'Heavy Shop keeps regular hours',
    'Rafa has arranged for the service desk to follow the customer. Choose Heavy Shop on the Villa Porvenir map.']);
  if (active.has('vp.presidencia') || active.has('vp.fountain') || active.has('vp.fountain-2')) {
    articles.push(['Engineering', 'Elena cuts permit time to eleven seconds', 'She keeps a drawer of replacement plans under the heading “AGAIN.” The drawer runs on ball bearings.']);
  }
  if (many && !articles.length) {
    const [id, lot] = sites.sort((a,b) => b[1].count - a[1].count)[0];
    articles.push(['Around town', propertyName(id) + (lot.phase === 'work' ? ' gets a new look' : ' welcomes visitors again'),
      lot.count > 1 ? 'The architect set a new personal best for reusing the same drawing.' :
      'The crew saved the good bricks and finished early enough to help the neighbors with a patio.']);
  }
  if (!archive && Object.keys(s.pending ?? {}).length) {
    articles.unshift(['Late edition', 'New orders at the works desk',
      Object.keys(s.pending!).length + ' properties on Elena’s list. “If you’re heading out, leave the measurements with me.”']);
  }
  if (archive && renewalTotal(s)) articles.push(['Industry', industry[s.level - 1],
    ['Contractors bring their own folding chairs.', 'Monday to Friday. Saturdays as necessary.', 'Monday to Saturday. Sundays as necessary.',
      'Open 24 hours. Even our spare shift has a spare shift.', 'The first graduating class built the auditorium in time for its own graduation.'][s.level - 1]]);
  return articles;
}
