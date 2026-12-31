import {
  BALLAST, COMBO_WINDOW, CORE_MAX_LEVEL, SALVAGE_MUL, drivetrainTopSpeed, droneCount,
  type AttachmentId, type AttachmentTier, type CoreTrack,
} from '../game/career';
import { POLICE_CRUISE } from '../game/constants';
import { EXPLOSIVE_TIERS, HARPOON_TIERS, JATO_TIERS, RIPPER_TIERS } from '../vehicle/attachments';

type Measure = [label: string, value: (rank: number) => number, unit?: string];

function readout(measures: Measure[], now: number, next: number, owned = true, note = '') {
  const lines = measures.map(([label, value, unit='']) => {
    const format = (rank: number) => Number(value(rank).toFixed(2)) + unit;
    const from = owned ? format(now) : '';
    const to = format(next);
    return '<div><dt>' + label + '</dt><dd>' +
      (from && from !== to ? '<span>' + from + '</span><i>→</i>' : '') +
      '<em>' + to + '</em></dd></div>';
  }).join('');
  return '<dl class="shop-stats">' + lines + '</dl>' + (note ? '<span class="shop-gain">' + note + '</span>' : '');
}

/** Keep real units. The first speed upgrade is only 0.2 m/s, so rounded
 * whole km/h exaggerates the improvement and obscures the cruiser threshold. */
export function performance(track: CoreTrack, now: number) {
  const next = Math.min(now+1, CORE_MAX_LEVEL);
  const measures:Record<CoreTrack,Measure[]> = {
    drivetrain: [
      ['Top speed',l=>drivetrainTopSpeed(l)*3.6,' km/h'],
      ['Cruiser pace',l=>Math.round(drivetrainTopSpeed(l)/POLICE_CRUISE*100),'%'],
    ],
    ballast: [['Drag ignored',l=>BALLAST[l]!*100,'%']],
    hydraulics: [['Turn rate',l=>1+.12*l,'×'],['Blade width',l=>1+.04*l,'×']],
    armor: [['Armor',l=>100+10*l],['Impact resisted',l=>2*l,'%']],
    engine: [['Engine HP',l=>100+10*l],['Heat reduction',l=>3*l,'%']],
    salvage: [['Payout',l=>SALVAGE_MUL[l]!,'×'],['Combo window',l=>COMBO_WINDOW[l]!,' s']],
    drone: [['Drones',droneCount],['Reach',l=>14+2*l,' m'],['Cruise speed',l=>13*(1+.1*l),' m/s']],
    recovery: [['Overtime kept',l=>50+3*l,'%']],
  };
  const gain = track==='drivetrain' && now!==next
    ? '+' + Number(((drivetrainTopSpeed(next)-drivetrainTopSpeed(now))*3.6).toFixed(2)) + ' km/h'
    : track==='engine' && next===10 ? 'Emergency restart'
    : track==='drone' && next===3 ? 'Scrap magnet'
    : track==='drone' && next===5 ? 'Reserve cargo'
    : '';
  return readout(measures[track],now,next,true,gain);
}

export function equipment(id: AttachmentId, owned: number) {
  const now = Math.max(1,owned);
  const next = Math.min(owned+1,3);
  const at = (l:number) => l as AttachmentTier;
  const measures: Record<AttachmentId,Measure[]> = {
    explosive_blade: [['Blast radius',l=>EXPLOSIVE_TIERS[at(l)].radius,' m'],['Reload',l=>EXPLOSIVE_TIERS[at(l)].cooldown,' s']],
    jato_thrusters: [['Burst speed',l=>JATO_TIERS[at(l)].speed*3.6,' km/h'],['Burn',l=>JATO_TIERS[at(l)].burn,' s'],['Reload',l=>JATO_TIERS[at(l)].cooldown,' s']],
    seismic_ripper: [['Pulse radius',l=>RIPPER_TIERS[at(l)].radius,' m'],['Speed loss',l=>RIPPER_TIERS[at(l)].slow*100,'%']],
    wrecking_harpoon: [['Range',l=>HARPOON_TIERS[at(l)].range,' m'],['Pull',l=>HARPOON_TIERS[at(l)].kiloNewtons,' kN'],['Reload',l=>HARPOON_TIERS[at(l)].cooldown,' s']],
  };
  return readout(measures[id], now, next, !!owned);
}
