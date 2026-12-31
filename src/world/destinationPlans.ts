import { JORDAN_VALLEY } from './cityPlans/jordanValley';
import { HOUSTON } from './cityPlans/houston';
import { BRANSON } from './cityPlans/branson';
import { DUBUQUE } from './cityPlans/dubuque';
import { URANIUM_CITY } from './cityPlans/uraniumCity';
import type { Destination } from './destinations';
import type { CityPlan } from './cityPlan';
import { cityPlanFor } from './cityPlans';
import { DULUTH } from './cityPlans/duluth';
import { ST_JOHNS } from './cityPlans/stJohns';
import { PITTSBURGH } from './cityPlans/pittsburgh';
import { BISBEE } from './cityPlans/bisbee';
import { NEW_ORLEANS } from './cityPlans/newOrleans';
import { VANCOUVER } from './cityPlans/vancouver';
import { OTTAWA } from './cityPlans/ottawa';
import { WASHINGTON_DC } from './cityPlans/washingtonDC';

// Promotion to an authored plan never changes a published destination or its district.
const sitePlans: Readonly<Partial<Record<`gn-${number}`, CityPlan>>> = {
  'gn-4140963': WASHINGTON_DC,
  'gn-6094817': OTTAWA,
  'gn-5734089': JORDAN_VALLEY,
  'gn-4699066': HOUSTON,
  'gn-4378219': BRANSON,
  'gn-4854529': DUBUQUE,
  'gn-6172763': URANIUM_CITY,
  'gn-6173331': VANCOUVER,
  'gn-4335045': NEW_ORLEANS,
  'gn-5284905': BISBEE,
  'gn-5206379': PITTSBURGH,
  'gn-5024719': DULUTH,
  'gn-6324733': ST_JOHNS,
};

export function destinationPlan(site: Pick<Destination, 'primary' | 'id' | 'regionId' | 'index'>): CityPlan | undefined {
  const override = sitePlans[site.id as `gn-${number}`];
  return override ?? (site.primary ? cityPlanFor(site.regionId, site.index) : undefined);
}
