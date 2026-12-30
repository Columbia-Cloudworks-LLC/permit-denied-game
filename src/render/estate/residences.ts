import { estateTemplate } from '../../world/estateTemplate';
import type { Town } from '../../world/town';
import type { Style } from './style';

// These are design choices for the fictional estate, independent of the county's
// weather roll. The fallback palette also follows the building through a breach.
const forms = {
  lodge: 'alpine',
  cedar: 'alpine',
  manor: 'atlantic',
  shingle: 'atlantic',
  federal: 'atlantic',
  gallery: 'south',
  creole: 'south',
  lanai: 'south',
  prairie: 'prairie',
  hacienda: 'villa',
  pueblo: 'villa',
  riviera: 'villa',
  modern: 'prairie',
} satisfies Record<string, Style>;
export type Form = keyof typeof forms;
type Garden = 'cascade' | 'cloister' | 'orchard' | 'parterre' | 'lagoon' | 'terrace' | 'meadow' | 'sound';
export type EstateDesign = {
  form: Form;
  garden: Garden;
  style: Style;
  wall: number;
  trim: number;
  roof: number;
  frame: number;
  bloom: number;
};
function design(
  form: Form,
  garden: Garden,
  wall: number,
  trim: number,
  roof: number,
  frame: number,
  bloom: number,
): EstateDesign {
  return { form, garden, style: forms[form], wall, trim, roof, frame, bloom };
}

const residences: Readonly<Record<string, EstateDesign>> = {
  AL: design('gallery', 'parterre', 0xf0ddbd, 0xfff6e3, 0x505964, 0x244f45, 0xed8484),
  AK: design('lodge', 'sound', 0xa37959, 0xf0c588, 0x36526a, 0x472f2b, 0xabb1ea),
  AZ: design('hacienda', 'cloister', 0xffe1b0, 0xfff4cf, 0xc65b32, 0x613623, 0xdf3974),
  AR: design('manor', 'cascade', 0xb5795b, 0xf6dfb6, 0x435457, 0x493126, 0xe4a754),
  CA: design('modern', 'terrace', 0xeadfca, 0xfff7e6, 0x797d77, 0x384446, 0xf07062),
  CO: design('lodge', 'cascade', 0xb97842, 0xe2b879, 0x394858, 0x47291f, 0xf1ae38),
  CT: design('federal', 'parterre', 0xb56a52, 0xfeeccf, 0x466473, 0x214f4b, 0xf5b8bc),
  DE: design('federal', 'sound', 0xb5674a, 0xffefd4, 0x404f5c, 0x1d5054, 0xf2ca5d),
  FL: design('riviera', 'lagoon', 0xffe6c6, 0xfff8ea, 0xd6774b, 0x25827b, 0xe55483),
  GA: design('gallery', 'orchard', 0xeecfaf, 0xfff6df, 0x53595d, 0x284734, 0xf29579),
  HI: design('lanai', 'lagoon', 0xfffaed, 0xfffdf2, 0x586975, 0x2f6862, 0xec6266),
  ID: design('lodge', 'meadow', 0xb88958, 0xf4ce8d, 0x496258, 0x523125, 0xa896e1),
  IL: design('prairie', 'parterre', 0xb96743, 0xf5d7a1, 0x4b4c47, 0x57372b, 0xf1c451),
  IN: design('prairie', 'orchard', 0xbb7251, 0xf7dea5, 0x624437, 0x46352c, 0xe88250),
  IA: design('prairie', 'meadow', 0xc98b5a, 0xfce1b8, 0x505c60, 0x573730, 0xffca4a),
  KS: design('prairie', 'terrace', 0xe2b77d, 0xffe5b6, 0x755343, 0x513529, 0xffbe24),
  KY: design('federal', 'orchard', 0xaa6045, 0xffefca, 0x484c50, 0x224736, 0xf28b96),
  LA: design('creole', 'lagoon', 0xffda9a, 0xfff1ce, 0x56716c, 0x243b3d, 0xd35a96),
  ME: design('shingle', 'sound', 0x96abaf, 0xfff5dc, 0x36455a, 0x295066, 0x95b1ef),
  MD: design('federal', 'terrace', 0xc47c60, 0xfff4d6, 0x425a65, 0x313e42, 0xf1b336),
  MA: design('federal', 'parterre', 0xa4513e, 0xffefd2, 0x4c847e, 0x284848, 0xd2677a),
  MI: design('shingle', 'terrace', 0x92acbc, 0xfff8ec, 0x486475, 0x2a4759, 0xd95d68),
  MN: design('cedar', 'sound', 0xc78d54, 0xffdea7, 0x334e51, 0x513125, 0x9884c1),
  MS: design('gallery', 'lagoon', 0xf2e4cb, 0xfff9ec, 0x62706a, 0x2f5946, 0xd95675),
  MO: design('manor', 'terrace', 0xcda379, 0xffe9bd, 0x514b54, 0x563e36, 0xb394d9),
  MT: design('lodge', 'orchard', 0xae6843, 0xe9b16e, 0x3b5043, 0x3e2c23, 0x927ac1),
  NE: design('prairie', 'meadow', 0xb8704c, 0xf1dcbe, 0x875343, 0x60442c, 0xc983c8),
  NV: design('modern', 'cloister', 0xd6a375, 0xfbdab9, 0x865039, 0x533f33, 0xd36140),
  NH: design('manor', 'cascade', 0xaba298, 0xffefcb, 0x3c524d, 0x334447, 0xb491df),
  NJ: design('shingle', 'lagoon', 0xe8d3a7, 0xfff8e7, 0x515e6b, 0x234c57, 0xdf667d),
  NM: design('pueblo', 'cloister', 0xdb955f, 0xffdb9f, 0x9b4e30, 0x18747a, 0xf56547),
  NY: design('manor', 'sound', 0xc7af93, 0xfee6be, 0x4e6c72, 0x3f3e41, 0xd57267),
  NC: design('manor', 'orchard', 0xb99578, 0xf5dfbc, 0x3b5252, 0x56392b, 0xe287af),
  ND: design('prairie', 'sound', 0xd29e72, 0xffdfab, 0x3e5e58, 0x5a3c2a, 0xecbb4c),
  OH: design('manor', 'parterre', 0xa45840, 0xedceab, 0x464c57, 0x4e3027, 0xe48457),
  OK: design('prairie', 'cloister', 0xc07b50, 0xffdfaf, 0x693729, 0x463025, 0xffad3e),
  OR: design('cedar', 'cascade', 0xb7784a, 0xe6b680, 0x365447, 0x472a1e, 0xf48763),
  PA: design('manor', 'parterre', 0xa0907e, 0xead0ad, 0x515560, 0x423431, 0xf3bf74),
  RI: design('shingle', 'parterre', 0xc9c3b2, 0xfff8e7, 0x598482, 0x374f5b, 0x92ace5),
  SC: design('gallery', 'sound', 0xf5d6ab, 0xfff9e8, 0x497579, 0x225651, 0xe46886),
  SD: design('lodge', 'parterre', 0xb88a5d, 0xf6ca94, 0x644d41, 0x493221, 0xebb248),
  TN: design('manor', 'meadow', 0xc98863, 0xffeac3, 0x454448, 0x543b29, 0xc591cb),
  TX: design('hacienda', 'orchard', 0xefd09a, 0xffebbb, 0xa44e36, 0x503427, 0x7491ed),
  UT: design('pueblo', 'terrace', 0xd99672, 0xffdfbe, 0xad5c3d, 0x503634, 0xfb9356),
  VT: design('federal', 'orchard', 0xf4e7c9, 0xfff7df, 0x547d65, 0x294c3e, 0xd4604a),
  VA: design('federal', 'meadow', 0xb66149, 0xffeed5, 0x43505d, 0x25453a, 0xd66a85),
  WA: design('cedar', 'terrace', 0xba7a49, 0xe1ba89, 0x344e59, 0x413731, 0x978ad1),
  WV: design('lodge', 'terrace', 0x936844, 0xf6cf91, 0x445b55, 0x513828, 0xef869b),
  WI: design('cedar', 'meadow', 0xc3885c, 0xf4d8a6, 0x76433a, 0x4c3022, 0xedc068),
  WY: design('lodge', 'cascade', 0x9a5f3f, 0xf5d39b, 0x684337, 0x422d20, 0xa486ca),
};

export function residence(town: Town) {
  const template = town.estateApproach && estateTemplate(town.regionId);
  return template ? residences[template] : undefined;
}
