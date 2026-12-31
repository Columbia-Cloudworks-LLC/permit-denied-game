import type { CountyDetail } from '../sim/countyDetail';
import { moves, ranks, tactics, tacticName } from '../sim/countyRoster';
import './caseFile.css';

const shield =
  '<path d="M12 2 3 5v7q0 6 9 10 9-4 9-10V5z" fill="currentColor"/><path d="m12 5 1.6 4 4.2.2-3.3 2.8 1 4.2-3.5-2.3-3.5 2.3 1-4.2-3.3-2.8 4.2-.2Z" fill="#231f1a"/>';
export const shieldIcon = '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">' + shield + '</svg>';
const fleet = [
  'Code van',
  'Sheriff pickup',
  'DOT tandem',
  'Interceptor',
  'Breach van',
  'Surplus armor',
  'Heavy carrier',
];

function wheels(x: number) {
  return `<g transform="translate(${x} 125)"><circle r="23" fill="#111e1f" stroke="#0b1414" stroke-width="5"/><circle r="21" stroke="#415252" fill="none" stroke-width="4" stroke-dasharray="4 4"/><circle r="14" fill="#788783" stroke="#0b1414" stroke-width="3"/><circle r="8" fill="#172528"/><circle r="5" fill="#a8ada2"/><circle r="11" fill="none" stroke="#263535" stroke-width="2" stroke-dasharray="2 5"/></g>`;
}
/** A side elevation for the radio file. The livery and axle layout follow
 * the county ladder even if another patrol has taken the radio. */
function plate(tier: number) {
  const long = tier === 3 || tier === 7,
    armored = tier >= 5;
  const body = armored ? (tier === 7 ? '#78875e' : '#667c7b') : tier === 3 ? '#f09c3f' : '#ebdcb1';
  const trim = tier === 3 ? '#f8e071' : armored ? '#233538' : '#27413f';
  const pickup = tier === 2 || tier === 4;
  const roof = pickup
    ? 'M65 109V83H189L208 45H300L339 81H384L394 109Z'
    : long
      ? 'M61 113V49H230V84H251V39H319L344 72L389 81V113Z'
      : 'M66 109V43L78 32H296L336 72L384 81L391 111Z';
  return `<svg class="cf-plate" viewBox="0 0 456 170" role="img" aria-label="${fleet[tier - 1]}">
 <g stroke="#799189" stroke-width="1" opacity=".64" fill="none"><path d="M39 18V149H421M33 30h12m-12 40h12m-12 40h12M64 145v9m327-9v9"/><path d="M44 32H419M64 14v137m327-137v137" stroke-dasharray="3 6"/></g>
 <path fill="#0b1715" d="M47 145H412L383 153H84Z"/>
 <g stroke="#101c1b" stroke-width="4" stroke-linejoin="round">
 <path d="M62 98H395V121H57Z" fill="#53615e"/>
 <path d="${roof}" fill="${body}"/>
 <path d="M65 84H387V106H65Z" fill="${trim}" stroke-width="1"/>
 <path d="M258 49H302L327 75H258Z" fill="#16292a"/>
 <path d="M265 53H299L283 70H265Z" fill="#577c79" stroke="none"/>
 <path d="M253 47V105M314 76V102M247 112h49" fill="none" stroke-width="2"/>
 <path d="M260 82H269" stroke-width="3"/>
 <path d="M381 82H393V93H381Z" fill="#ffdf85" stroke-width="2"/>
 <path d="M375 108H402V120H373M63 109H54V118H74" fill="#495856"/>
 <path d="M384 99h8m-8 4h8m-328-16h11v8H64" stroke-width="2"/>
 <path d="M76 104H226" stroke="#f8b94e"/>
 <path d="M301 44h-49V34h49Z" fill="#162829" stroke-width="2"/>
 <path d="M255 39h18" stroke="#ff5353" stroke-width="6"/><path d="M280 39h17" stroke="#4bcaff" stroke-width="6"/>
 <path d="M244 47V10" stroke-width="2"/>
 ${!pickup ? `<path d="M81 54H217V77H81Z" fill="#2c403d" stroke-width="2"/>${[0, 1, 2, 3, 4].map((i) => '<path transform="translate(' + i * 26 + ' 0)" d="M91 71l8-11h11l-8 11Z" stroke="none" fill="' + (armored ? '#829d95' : '#eda038') + '"/>').join('')}` : '<path d="M89 82V68H177V82M209 74l6-22h27v22Z" fill="#2d4444"/>'}
 <path d="M77 118l12-22h43l11 22m162 0 12-22h43l12 22" stroke="#192727" stroke-width="7" fill="none"/>
 </g>
 <g transform="translate(271 81)" color="#f6c764">${shield}</g>
 <text x="191" y="98" font-size="12" letter-spacing="1" font-family="monospace" font-weight="bold" fill="#fcf0c1">C–0${tier}</text>
 ${wheels(110)}${long ? wheels(165) : ''}${wheels(338)}
 </svg>`;
}
export function badge(a: CountyDetail) {
  const level = a.rank;
  return `<span class="cf-pips" aria-label="Alert ${level} of 4">${[1, 2, 3, 4].map((i) => '<i class="' + (level >= i ? 'hot' : '') + '"></i>').join('')}</span>`;
}
export function caseSheet(a: CountyDetail) {
  const f = a.file,
    t = f.tier,
    m = moves[a.threat];

  const subject = a.down
    ? 'Case closed'
    : a.disabled
      ? 'Disabled'
      : a.lock
        ? 'Target locked'
        : a.lead
          ? 'In pursuit'
          : a.firstCall
            ? 'Reassigning'
            : 'On standby';
  return `<div class="cf-page">
 <div class="cf-line"><b>County file &nbsp;/&nbsp; 0${t}</b><span>${subject}</span></div>
 <h2>${f.agency}</h2>
 ${plate(t)}
 <div class="cf-name"><span>${fleet[t - 1]}</span><b>${f.signature.name}</b></div>
 <div class="cf-count">${tactics.map((k) => '<div class="' + (k === f.focus ? 'cf-top' : '') + '"><small>' + tacticName[k] + '</small><strong>' + f.uses[k] + '</strong></div>').join('')}</div>
 <div class="cf-read"><b>${a.down ? 'HQ offline' : a.lock ? 'Committed' : a.tether ? 'Attached' : 'Expected'} &nbsp; / &nbsp; ${a.down ? 'All clear' : m.name}</b><p>${a.down ? 'Command has fallen. The remaining patrols are on their own.' : m.detail}</p></div>
 </div>`;
}
export function assessment(a: CountyDetail, tag = true) {
  const s = a.tag;
  if (a.down) return 'The command post is down. No further specialist calls.';
  if (tag && s)
    return (
      'Crew ' +
      s.number +
      (a.tagLive
        ? ' has a wheel boot.'
        : ' faces impound' + (a.tagTime > 0 ? ' in ' + Math.ceil(a.tagTime) + 's of grid power.' : '.')) +
      ' Sweep left or right, swap the wreck or tow it free.'
    );
  if (a.turned)
    return a.turned + (a.turned === 1 ? ' reversal. ' : ' reversals. ') + 'Level dispatch HQ to end specialist calls.';
  return 'Hook the unit during lock or put a patrol in its path. First reversal earns $750 and recovers one order in Time Challenge.';
}
export function status(a: CountyDetail) {
  return a.down
    ? 'Offline'
    : a.disabled
      ? 'Stunned'
      : a.tether
        ? 'Snagged'
        : a.lock
          ? 'Locked'
          : a.charge
            ? 'Incoming'
            : ranks[a.rank];
}
