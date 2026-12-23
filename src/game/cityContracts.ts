export const seattleJobs = {
  ship: 'Abandon Ship',
  process: 'The Seattle Process',
  mercer: 'Clear the Mercer Mess',
  climate: 'Climate Controlled',
};

const owners = {
  deposit: 'gn-6172763', water: 'gn-6172763', shutdown: 'gn-6172763',
  ship: 'gn-5809844', process: 'gn-5809844', mercer: 'gn-5809844', climate: 'gn-5809844',
};
export type CityContract = keyof typeof owners;

export function cityContract(value?: string | null, site?: string): value is CityContract {
  return !!value && Object.hasOwn(owners, value) && (!site || owners[value as CityContract] === site);
}
