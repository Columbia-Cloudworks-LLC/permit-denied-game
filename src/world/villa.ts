import { CELL } from '../game/constants';
import { hashSeed, Rng } from '../game/rng';
import { createBuildingFromArchetype } from '../structure/building';
import { stampRegionalExterior } from '../structure/regionalExterior';
import type { CoverKind, RoadClass } from '../structure/types';
import { createVehicle } from '../vehicle/runtime';
import { archetypeById } from './archetypes';
import { BIOME_PROFILES } from './biomes';
import { spawnAsset } from './catalog';
import { deriveClimate } from './climate';
import { gradeTown, smooth } from './grading';
import { stampBrand } from './regionalBrands';
import { RoadBuilder } from './roads';
import { paintSurfaceGrid } from './terrain';
import type { Town, HomeZone } from './town';
import { dressVilla } from './villaArt';

export const VILLA = { minX: -60, minY: -55, maxX: 255, maxY: 207 };
const surveySeed = 0x5076;
const chile = 0xb13e27, jade = 0x087168, indigo = 0x283d65, plum = 0x923653;
const lime = 0xffefcf, ochre = 0xffba40, adobe = 0xe6a267;
type Site = [
  id: string, opens: number, x: number, southFace: number,
  host: string, name: string, lettering: string, paint: number, stucco?: number,
];

// Survey coordinates are the west lot line and front door. New wings can grow
// north without nudging a customer's parking space, even on an imported career.
export const villaSites: Site[] = [
  ['rafa', 1, 4, -24, 'auto-repair-shop', 'Taller de Rafa', 'TALLER RAFA', chile, 0xe6c48d],
  ['rafa-bays', 2, 16, -24, 'steel-warehouse', 'Rafa · Refacciones', 'REFACCIONES', chile],
  ['rafa-restoration', 5, 3, -34, 'vehicle-service-depot', 'Rafa · Restauraciones', 'RESTAURACIONES', chile],
  ['hoses', 1, 31, -22, 'corner-shop', 'Mangueras Ya', 'MANGUERAS YA', jade, 0xaad3c2],
  ['electrico', 2, 37, -22, 'storefront', 'Eléctrico Chispa', 'CHISPA', indigo, 0xe9bd6e],
  ['sol', 1, 52, -23, 'auto-repair-shop', 'Llantas Sol', 'LLANTAS SOL', indigo, 0xf5bc44],
  ['otra', 1, 76, -23, 'steel-warehouse', 'Otra Vez Llantas', 'OTRA VEZ', plum, 0xe5dfc2],
  ['otra-bay', 3, 83.5, -23, 'detached-garage', 'Otra Vez · Alineación', '', plum],
  ['soldadura', 2, 97, -23, 'contractor-workshop', 'Soldadura Unión', 'UNION', jade],
  ['forja', 4, 94, -34, 'sawtooth-factory', 'Fundición Unión', 'FUNDICION', jade],
  ['tornillo', 1, 118, -21, 'hardware-store', 'El Último Tornillo', 'TORNILLO', chile, adobe],
  ['remolques', 4, 135, -23, 'freight-transfer-depot', 'Remolques del Río', 'REMOLQUES', indigo],
  ['tanque', 1, 161, -35, 'elevated-water-tower', 'Agua Potable', '', jade],
  ['tecnica', 3, 186, -34, 'school-classroom-wing', 'Escuela Técnica', 'TECNICA 7', jade],
  ['torque', 3, 184, -24, 'furniture-showroom', 'Mucho Torque', 'MUCHO TORQUE', chile, 0xe7c15b],
  ['renta', 1, 210, -23, 'farm-equipment-shed', 'Renta de equipos', 'RENTAS', jade],
  ['libreria', 2, 44, 99, 'storefront', 'Librería Página Dos', 'PAGINA DOS', plum, 0xd88d69],
  ['foto', 1, 49, 99, 'corner-shop', 'Foto Iris', 'FOTO IRIS', jade, 0xe7cc8f],
  ['cine', 1, 46, 131, 'neighborhood-theater', 'Cine Iris', 'CINE IRIS', chile, 0xe7b66f],
  ['correo', 1, 74, 97, 'post-office', 'Correos', 'CORREOS', plum, 0xeca683],
  ['presidencia', 1, 88, 98, 'village-hall', 'Presidencia Municipal', 'PRESIDENCIA', jade, 0xf0d19a],
  ['archivo', 5, 99, 97, 'permit-office', 'Archivo General', 'ARCHIVO', jade, 0xedd7aa],
  ['farmacia', 1, 74, 130, 'corner-shop', 'Farmacia La Espera', 'FARMACIA', jade, 0xadd7ca],
  ['flores', 1, 79, 130, 'storefront', 'Flores Abril', 'ABRIL', plum, 0xf6bd98],
  ['raspas', 2, 105, 130, 'corner-taproom', 'Raspas La Nube', 'RASPAS', indigo, 0xd7d690],
  ['mercado', 1, 129, 99, 'small-grocery', 'Mercado El Surco', 'EL SURCO', jade, 0xc9d3aa],
  ['auditorio', 4, 148, 100, 'community-hall', 'Auditorio Municipal', 'AUDITORIO', plum, 0xebbe86],
  ['tacos', 1, 128, 126, 'roadside-diner', 'El Segundo Desayuno', 'TACOS', chile, adobe],
  ['marisol', 1, 145, 126, 'bakery', 'Panadería Porvenir', 'PORVENIR', plum, 0xffc47a],
  ['tortillas', 2, 162, 126, 'storefront', 'Tortillería La Redonda', 'LA REDONDA', jade, 0xaac9b8],
  ['vuelta', 3, 184, 101, 'motel-room-block', 'Hotel La Vuelta', 'LA VUELTA', indigo, 0xd88465],
  ['vuelta-alta', 5, 201, 101, 'hotel-podium', 'La Vuelta · Suites', 'SUITES', indigo, 0xd1ac87],
  ['corte', 1, 187, 126, 'brick-brewpub', 'El Buen Corte', 'BUEN CORTE', chile, 0xb3684d],
  ['neveria', 3, 214, 126, 'corner-shop', 'Paletas Tres Soles', 'PALETAS', plum, 0xe9919e],
  ['muebles', 2, 189, 161, 'furniture-showroom', 'Muebles Toño', 'MUEBLES', jade],
  ['abarrotes', 1, 209, 160, 'small-grocery', 'Abarrotes 25 Horas', '25 HORAS', chile],
  ['seguro', 3, 38, 159, 'campus-office', 'Seguros Mañana', 'SEGUROS', indigo],
  ['club', 4, 11, 162, 'community-hall', 'Club Deportivo', 'BANDIDOS', indigo],
  ['alimentos', 1, -35, 131, 'feed-store', 'Forrajes La Palma', 'FORRAJES', jade],
  ['quinta', 1, -42, 73, 'ranch', 'Quinta La Noria', '', chile, 0xffda94],
  ['bodega', 1, -48, 29, 'orchard-packing-shed', 'Empacadora Solís', 'SOLIS', jade],
];

function survey(t: Town, stage: number) {
  const roads = new RoadBuilder();
  function run(kind: RoadClass, x: number, ys: number[], across = false) {
    const nodes = ys.map(y => across ? roads.node(y, x) : roads.node(x, y));
    for (let i = 1; i < nodes.length; i++) {
      roads.segment(nodes[i-1], nodes[i], [], {
        width: kind === 'arterial' ? 12 : kind === 'residential' ? 7 : 10,
        roadClass: kind, surface: kind === 'service' && stage === 1 ? 'gravel' : 'asphalt',
      });
    }
  }
  run('service', -10, [-12,177,226], true);
  run('commercial', 82, [-12,67,120,177,226], true);
  run('arterial', 140, [-12,67,120,177,226], true);
  run('rural', -12, [-10,24,82,140]);
  for (const x of [177,226]) run('commercial', x, [-10,21,49,82,140]);
  for (const x of [67,120]) run('commercial', x, [82,140]);
  for (const y of [21,49]) run('residential', y, [177,226], true);
  t.network = roads.finish();
  t.pavedWalks = t.authoredRelief = true;
  t.climate = deriveClimate({ latitude: 26.1, elevation: 52, aridity: .52, maritime: .31, bedrock: 'alluvium' });
  t.biome = BIOME_PROFILES[t.climate.biome];
  t.surface = paintSurfaceGrid({minX:-72,minY:-68,maxX:267,maxY:219}, surveySeed, (x,y) => {
    const bank = 183 + 4 * Math.sin(x / 28) + 1.5 * Math.sin(x / 7);
    if (y > bank && y < bank + 15) return 'water';
    if (x < -25 || y < -40 || x > 234 || y > 199) return Math.sin(x*.48)+Math.cos(y*.28) < -.25 ? 'scrub' : 'prairie';
    if (y < 1 || (x > 95 && x < 171 && y < 74)) return 'dirt';
    return 'grass';
  });
}

export function populateVilla(t: Town, stage: number, event: string) {
  survey(t, stage);
  const rng = new Rng(surveySeed);
  const prop = (id: string, x: number, y: number, angle = 0) => {
    const p = spawnAsset(id, x, y, angle, hashSeed(id+':'+x+':'+y));
    p.x -= p.w / 2; p.y -= p.d / 2;
    t.props.push(p);
  };
  const lot = (cover: CoverKind, x: number, y: number, w: number, d: number) =>
    t.ground.push({x,y,w,d,cover,heading:0,seed:surveySeed ^ (x*937+y*193),z:.01});
  const park = (id: string, x: number, y: number, angle = 0) => {
    const v = createVehicle(id,x,y,angle,hashSeed(id+':'+x+':'+y));
    v.yardOwner = 'villa';
    t.vehicles.push(v);
  };

  const frames: HomeZone[]=[];
  // The opening day, framed slab, survey and vacant land all use one footprint.
  function build([id,opens,x,front,host,name,text,color,stucco]: Site) {
    const a = archetypeById(host), cs = a.cellSize ?? CELL, w = cs*a.w, d = cs*a.d, y = front-d;
    if (opens > stage) {
      if (opens-stage <= 2) {
        lot(opens-stage === 1 ? 'concrete' : 'gravel', x,y,w,d);
        prop('traffic-barrel', x+.4,front-.5);
        prop('traffic-barrel', x+w-.4,front-.5);
        if (opens-stage === 1) {
          frames.push({x,y,w,d});
          prop('lumber',x+1.8,y+1.3);
          prop('pallet-stack',x+w-1.6,y+1.6);
        }
      }
      return;
    }
    lot('concrete', x-.45,y-.45,w+.9,d+1.65);
    const b = createBuildingFromArchetype(host, name, x, y);
    b.lotId = 'vp.' + id;
    stampRegionalExterior([b], t.climate, surveySeed);
    if (stucco) b.wallColor = stucco;
    if (text) {
      stampBrand(b, { id, label:name, signText:text, faceColor:color, trimColor:ochre,
        textColor:lime, fasciaColor:color, hostBuildingIds:[host] });
      // Local signs are part of the town, never salvageable regional brands.
      delete b.brandId;
    }
    t.buildings.push(b);
  }

  lot('gravel',-6,15,6,15);
  lot('concrete',0,-5,30,5);
  lot('gravel',0,-45,169,29);
  lot('parking',183,-32,40,16);
  lot('parking',125,88,46,45);
  lot('parking',183,88,37,45);
  lot('parking',43,88,18,46);
  lot('parking',183,147,38,16);
  lot('gravel',-45,113,28,26);
  for (const site of villaSites) build(site);
  // Buffer the parts yard from the arterial with shade, gates and equipment.
  for(const x of [3,27,44,51,69,83,110,134,155]) {
    prop('oak',x,-2.1);
    prop('shrub',x+1.4,-2.1);
    if(stage>=3) prop('flower-border',x-1.24,-2.1);
  }
  for(const x of [23,43,89,127,158]) {
    prop('mature-tree',x,-18);
    if(stage>=2) prop('planter',x-1.3,-17.7);
  }
  for (const x of [3,17,22,32,39,55,59,79,81,85]) prop('tires',x,-21);
  for (const x of [2,16,39,77,120]) prop('workbench',x,-20);
  for (const x of [25,92,159,201]) {
    prop('pallet-stack',x,-28);
    prop('crate-stack',x+2,-28);
  }
  for (const [x,y] of [[14,-20],[64,-20],[108,-20],[129,130],[191,107],[186,150],[51,108],[-24,127]]) park('pickup',x,y);
  park('panel-van',38,-18);
  if (stage>=2) park('forklift',29,-31);
  if (stage>=3) {
    park('excavator',202,-23);
    park('skid-steer',210,-19);
    park('box-truck',145,106);
  }
  if (stage>=4) park('forklift',114,-25);
  for(const x of [127,138,169,186,217]) {
    prop('mature-tree',x,132);
    prop('shrub',x-1.1,131.5);
    if(stage>=2) prop('flower-border',x+1.25,131.5);
  }
  for (const x of [128,134,142,167,186,192,216]) {
    prop('patio-table',x,128);
    prop('patio-chair',x-1.2,128);
    prop('patio-chair',x+1.2,128);
  }
  prop('ice-merchandiser',150,127);
  for(const x of [146,148]) {
    prop('patio-table',x,128.5);
    prop('planter',x+.92,129.1);
  }
  prop('cooler',143,129);
  prop('vending',212,161);
  prop('grease-trap',134,119);
  prop('dumpster-corral',191,114);
  prop('smoker',197,125);
  for (let j=0;j< (event==='barbecue'?5:2);j++) {
    prop('picnic-table',186+6*j,112);
    prop('cooler',188+6*j,112);
  }
  // Calle Jacaranda has deep lots with working backyards and walled gardens.
  const houses = ['ranch','porch-house','colonial','side-by-side-duplex','ranch','porch-house','ranch','stepped-house','fourplex'];
  const hobbies = ['hoop','smoker','trampoline','greenhouse','yard-pool','pergola','garden-shed','clothesline','playhouse'];
  for (let i=0;i<houses.length;i++) {
    const col=i%3, row=Math.floor(i/3), x=184+12*col, y=[17,45,76][row];
    const front=y-[6,5,8,7][i%4], opens=[1,1,2,1,1,3,1,2,4][i];
    lot('grass',x-1,y-20,12,20);
    build(['jacaranda-'+i,opens,x,front,houses[i],'Jacaranda '+(121+i*2),'',jade,[0xf6c493,0xc37654,0xf6deb2,0x77b1a8,0xf1d793][i%5]]);
    if (stage < opens) continue;
    lot('driveway',x+6.5,front,3.8,y-front);
    lot('concrete',x+2,front,1.2,y-front);
    prop('mailbox',x+5.8,y-1);
    prop('foundation-bed',x+1,front+.8);
    prop('condenser',x+.7,front-archetypeById(houses[i]).d*CELL-.7);
    prop(hobbies[i],x+5.5,y-17);
    prop(i%2?'oak':'mature-tree',x+.6,y-2.6);
    prop('bicycle',x+4.5,front+1);
    if (i%2) park(i===1?'pickup':'car',x+8.4,y-2.7,Math.PI/2);
    if (stage>=3) prop('flower-border',x+4.6,y-.7);
    if (stage>=4) prop('planter',x+3.8,front+.8);
  }
  for (const x of [77,85,102,110]) for (const y of [104,119]) {
    prop(x===85?'mature-tree':'oak',x,y);
    prop('garden-bench',x,y+2.1);
    prop('flower-border',x+1.7,y);
    if (stage>=3) prop('topiary',x-2,y+1);
  }
  for(const x of [74.7,112.5]) for(const y of [101,107,115,121]){
    prop('oak-shrub',x,y);
    if(stage>=2) prop('hedge',x,y+1.3,Math.PI/2);
  }
  for(const x of [76,79,87,101,108,111]){
    prop('hedge',x,132.1);
    if(stage>=3) prop('flower-border',x,132.8);
  }
  for (const x of [81,106]) for (const y of [100,123]) prop('light',x,y);
  for (const x of [128,133,138,143]) {
    prop('cooler',x,102);
    if(event==='market') prop('patio-table',x,108);
  }
  for (const x of [-5,21,43,72,114,127,169,184,218]) {
    for (const y of (stage>=3?[-16,76,133,147]:[-16,133])) prop('light',x,y);
    prop('power-pole',x,-38);
    if (stage>=2) prop('fire-hydrant',x+1.2,133);
  }
  for (const [x,y] of [[7,94],[36,94],[6,124],[36,124]].slice(0,stage>=4?4:stage>=2?2:1)) prop('light',x,y);
  for (let i=0;i<13;i++) prop('chain-fence',8+i*2.4,91);
  for (let i=0;i<6;i++) prop('chain-fence',5,95+i*2.4,Math.PI/2);
  prop('garden-shed',3,128);
  prop('vending',38,126);
  for (let i=0;i<(event==='sports'?6:2);i++) park('pickup',-2,97+i*5,0);
  if (event==='sports') for (let i=0;i<4;i++) prop('grill',2,98+i*5);
  // Irrigated fields, a willow belt along the resaca, and an old orchard.
  lot('field-mature',-59,-52,34,55);
  lot('field-short',-59,33,38,22);
  lot('field-tilled',-59,79,31,27);
  lot('field-mature',234,-50,20,89);
  park('tractor',-30,34);
  prop('water-trough',-27,67);
  for(const x of [3,29,53,78,98,129,148,164]) {
    prop('mature-tree',x,74);
    prop('oak-shrub',x+1.8,74);
    if(stage>=3) prop('hedge',x-1.6,74);
  }
  for(const y of [7,29,44,61,72,93,112,127]){
    prop('oak',-5,y);
    prop('shrub',-4,y+.6);
    prop('oak',233,y);
    prop('shrub',232.5,y+1.6);
  }
  for(const x of [2,30,56,75,104,123,173,199]) {
    prop('oak',x,152);
    prop('hedge',x+1.45,152);
    if(stage>=3) prop('flower-border',x,150.75);
  }
  for(const x of [131,142,162,169]) {
    prop('oak-shrub',x,161);
    if (stage>=3) prop('garden-bench',x,159);
    if (stage>=4) prop('pergola',x,155);
    if (stage>=5) prop('picnic-table',x,155);
  }
  for(const x of [47,63,83,101,135,168,211]) {
    prop('light',x,163);
    if(stage>=5) prop('flower-border',x-1.2,163);
  }
  for(let i=0;i<12;i++) {
    prop('oak-shrub',-20,5+i*9);
    prop('oak',-27-rng.range(0,4),8+i*8);
    prop('power-pole',-18,i*12);
    prop('mature-tree',238+rng.range(0,9),47+i*10);
  }
  for(let i=0;i<45;i++) {
    const x=-56+i*6.8;
    prop(i%3?'oak':'mature-tree',x,171+rng.range(0,3));
    prop(i%4?'shrub':'oak',x,-49+rng.range(0,3));
    if (stage>=5 && i%2===0) prop('garden-bench',x,168);
  }
  const relief=(x:number,y:number) => smooth((-x-18)/37)*(2.2+1.3*Math.sin(y*.086))
    + smooth((-y-39)/20)*2.9 + smooth((x-228)/22)*(1.3+.7*Math.cos(y*.12));
  gradeTown(t,relief,relief);
  dressVilla(t,stage,event,frames);
}
