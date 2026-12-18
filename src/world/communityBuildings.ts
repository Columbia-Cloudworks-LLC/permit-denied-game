import { churches, churchBuildings } from '../churches/catalog';
import { churchWeight } from '../churches/regions';
import { grocerBuildings } from '../grocers/catalog';
import { libraryBuildings } from '../libraries/catalog';
import { pickWeighted } from './campaignPlacement';
import { Rng } from '../game/rng';
import { archetypeById, registerArchetypes } from './archetypes';
import type { Destination } from './destinations';

// The atlas is lazy. Register definitions for parcel fitting without putting
// these designs into random district, objective or campaign fallback pools.
registerArchetypes([...churchBuildings, ...libraryBuildings, ...grocerBuildings]);

// Exact destination IDs only. See docs/community-buildings.md for evidence.
// Styles are fictional regional art choices, never actual sites or addresses.
export const mosques: Readonly<Record<string, string>> = {
  'gn-4347778': 'mamluk', 'gn-5110629': 'brick', 'gn-4699066': 'mughal',
  'gn-4393217': 'prairie', 'gn-5102466': 'ottoman', 'gn-4560349': 'storefront',
  'gn-5391811': 'andalusian', 'gn-5350937': 'modern', 'gn-4684888': 'mughal',
  'gn-4691930': 'modern', 'gn-5318313': 'adobe', 'gn-5059163': 'prairie',
  'gn-6141256': 'prairie', 'gn-5150529': 'brick', 'gn-4167147': 'andalusian',
  'gn-4641239': 'converted', 'gn-4460243': 'converted', 'gn-4160021': 'modern',
  'gn-5110302': 'storefront', 'gn-4281730': 'prairie', 'gn-4883817': 'ottoman',
};
export const synagogues: Readonly<Record<string, string>> = {
  'gn-4347778': 'rowhouse', 'gn-5110302': 'storefront', 'gn-4460243': 'campus',
  'gn-4508722': 'moorish', 'gn-5150529': 'byzantine', 'gn-4684888': 'modern',
  'gn-4699066': 'campus', 'gn-4160021': 'modern', 'gn-4393217': 'classical',
  'gn-4641239': 'classical', 'gn-4167147': 'chabad', 'gn-4560349': 'rowhouse',
  'gn-5134086': 'georgian', 'gn-5391811': 'modern', 'gn-5318313': 'modern',
  'gn-4791259': 'chabad', 'gn-5110629': 'storefront', 'gn-6141256': 'prairie',
  'gn-4221552': 'georgian', 'gn-4281730': 'prairie', 'gn-4174757': 'campus',
};

const libraries: Record<string, string> = {
  prairie: 'AB SK MB ND SD NE KS IA IL MN WI OK', pueblo: 'AZ NM TX CO NV UT',
  timber: 'AK YT NT NU BC WA OR ID MT ME NH VT ON QC NL', mill: 'ME NH MA RI CT PA NY OH ON QC',
  georgian: 'MA CT RI NJ VA MD PA NC SC GA NB NS', gothic: 'NY PA OH IL MI ON QC MA CT',
  googie: 'CA AZ NV FL TX OR WA', bermed: 'ND SD MN WI IA CO SK AB MB',
};
const markets: Record<string, string> = {
  googie: 'CA AZ NV WA OR ON', mission: 'AZ NM CA TX NV', timber: 'WA OR BC ID MT',
  coop: 'VT MN WI OR WA CA BC ON', cedar: 'MA ME NH VT CT RI NY NS NB PE WA OR BC',
  hall: 'PA OH WA MI ON QC', bodega: 'NY NJ PA MA IL QC', carniceria: 'CA TX AZ NM FL IL NY',
  regional: 'NY PA VA MA TX IA IL MO MN NE', asian: 'CA TX NY NJ WA GA VA BC ON AB',
  general: 'WV KY TN VA VT ME NH MT WY ID ON QC NS NB PE NL',
};

// Seed this independently so changing the mix never consumes street survey draws.
export function communityBuildings(site: Destination) {
  const rng = new Rng(site.seed ^ 0x5a17c39);
  const pop = site.population ?? 10000;
  const small = pop < 2500, city = pop >= 50000;
  const postal = site.regionId.slice(3);
  const chosen: string[] = [];
  const settings = small ? ['village', 'rural', 'mountain'] : city
    ? ['metropolitan', 'urban', 'suburban', 'commercial', 'exurb', 'postwar']
    : ['town', 'village', 'historic', 'suburban', 'strip', 'exurb'];
  function choose(ids: string[], weight: (id: string) => number) {
    const pick = pickWeighted(ids.filter(id => !chosen.includes(id)), weight, (min, max) => rng.range(min, max));
    if (pick) chosen.push(pick);
  }
  const local = (range?: string) => !range || range.split(' ').includes(postal);
  const churchCount = (small ? 1 : city ? 3 : 2) + Number(rng.chance(.24));
  for (let i = 0; i < churchCount; i++) {
    choose(churches.map(c => c.id), id => {
      const c = churches.find(entry => entry.id === id)!;
      if (c.key === 'mega' && (!city || pop < 100000)) return 0;
      if (c.key === 'lds' && !c.regions.includes(postal)) return 0;
      if (['cathedral', 'basilica'].includes(c.key) && (pop < 100000 ||
        chosen.some(other => other === 'church-cathedral' || other === 'church-basilica'))) return 0;
      return Math.max(...settings.map(setting => churchWeight(c, site.regionId, setting)));
    });
  }
  if (rng.chance(small ? .32 : city ? .96 : .8)) {
    choose(libraryBuildings.map(b => b.id), id => {
      const key = id.slice(8);
      if (!local(libraries[key]) || (!city && ['flagship', 'podium', 'brutalist'].includes(key))) return 0;
      return libraries[key] ? 4 : small && ['carnegie', 'storefront'].includes(key) ? 3 : 1;
    });
  }
  const marketCount = (small ? 1 : city ? 2 : 1) + Number(!small && rng.chance(.55));
  for (let i = 0; i < marketCount; i++) {
    choose(grocerBuildings.map(b => b.id), id => {
      const key = id.slice(7);
      if (!local(markets[key])) return 0;
      if (['club', 'supercenter'].includes(key) &&
        chosen.some(id => id === 'grocer-club' || id === 'grocer-supercenter')) return 0;
      if (key === 'dollar' && site.country !== 'US') return 0;
      if (key === 'supercenter' && pop < 15000) return 0;
      if (key === 'podium' && pop < 120000) return 0;
      if (['club', 'podium', 'organic', 'asian', 'bodega'].includes(key) && !city) return 0;
      if (small && ['supercenter', 'regional', 'eifs', 'mansard'].includes(key)) return 0;
      if (city && ['general', 'dollar'].includes(key)) return 0;
      return markets[key] ? 4 : 1;
    });
  }
  if (mosques[site.id]) chosen.push('mosque-' + mosques[site.id]);
  if (synagogues[site.id]) chosen.push('synagogue-' + synagogues[site.id]);
  return chosen.map(archetypeById);
}
