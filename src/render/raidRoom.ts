import { sharedCountyProgress } from '../game/countyProgress';
import { operations, canadianPosts, canadaPowers, powers, raidUrl, service } from '../game/raidPlan';
import { insignia } from './insignia';
import { landscape } from './raidLandscape';
import { glyph } from './glyph';
import './raidRoom.css';

export function fillRoom(panel: HTMLDialogElement) {
  const book = sharedCountyProgress(),
    us = book.clearance,
    ca = book.canadaRank;
  const stage = panel.querySelector('section')!;
  const medal = (stars: number) =>
    '<span aria-label="' + stars + ' of 3 medals">' + '★'.repeat(stars) + '☆'.repeat(3 - stars) + '</span>';
  const entry = (link: string, title: string, hot = false) =>
    '<a ' +
    (hot ? 'class="op-deploy" ' : '') +
    'href="' +
    link.replaceAll('&', '&amp;') +
    '">' +
    (hot ? glyph('target') : glyph('sweep')) +
    title +
    '</a>';
  function page(north: boolean) {
    const list = north ? canadianPosts : operations;
    const ready = north ? ca : us;
    const route = (canada: boolean) =>
      '<button data-nation="' +
      (canada ? 'ca' : 'us') +
      '" aria-pressed="' +
      (canada === north) +
      '">' +
      (canada ? insignia('aurora') : insignia('marine')) +
      (canada ? 'IV · Canada' : 'II · United States') +
      '<span>' +
      Math.max(0, (canada ? ca : us) - 1) +
      '/4</span></button>';
    stage.innerHTML =
      '<header><small>PUBLIC WORKS &nbsp; / &nbsp; ACTS II–IV</small><h2>Joint command</h2>' +
      '<strong>' +
      (ca === 5 && us === 5
        ? 'Both fleets ready · Northern Lights expanded'
        : ca && us
          ? 'Joint strikes ready · Pair two targets'
          : ca
            ? 'Ottawa secured · Win D.C. to link orders'
            : us
              ? 'Washington secured · Take Ottawa for Canadian units'
              : 'Career · Win D.C. or Ottawa to earn a commission') +
      '</strong></header>' +
      '<div class="op-north">' +
      landscape(0) +
      '<div><small>ACT III &nbsp; / &nbsp; ' +
      (book.ottawaMedals ? medal(book.ottawaMedals) : book.ottawaCleared ? 'CAPITAL SECURED' : 'OPERATION NORTHBOUND') +
      '</small><h3>Battle of Ottawa</h3><span>' +
      (ca
        ? 'Canadian raids authorized'
        : us
          ? 'Extract to unlock the Canadian raids'
          : 'Practice with an entire U.S. relief column') +
      '</span></div><nav>' +
      (us ? entry('?battle=ottawa', 'Deploy', true) : '') +
      entry('?battle=ottawa&practice=1', 'Practice') +
      '</nav></div>' +
      '<div class="jc-routes">' +
      route(false) +
      route(true) +
      '</div>' +
      '<div class="op-list ' +
      (north ? 'jc-north' : '') +
      '">' +
      list
        .map((op, i) => {
          const stars = book.medals(op.id),
            kind = (north ? canadaPowers : powers)[i];
          return (
            '<article class="' +
            (ready === i + 1 ? 'jc-next' : '') +
            '">' +
            landscape(op.id) +
            '<aside>' +
            insignia(kind) +
            '<small>0' +
            (i + 1) +
            '</small></aside><div><small>' +
            op.state +
            ' · ' +
            op.call +
            '</small><h3>' +
            op.name +
            '</h3><span>' +
            service[kind] +
            '</span></div><nav>' +
            (book.canRaid(op.id) ? entry(raidUrl(op.id, false), 'Deploy', true) : '') +
            entry(raidUrl(op.id, true), 'Practice') +
            '</nav><footer>' +
            medal(stars) +
            ' ' +
            (stars ? 'Issued' : 'Unlock') +
            ' · ' +
            op.reward +
            '</footer></article>'
          );
        })
        .join('') +
      '</div>' +
      '<div class="jc-trial"><aside>' +
      insignia('aurora') +
      '</aside><div><small>Full arsenal · No career credit</small><h3>Two Flags exercise</h3></div><nav>' +
      entry('?mode=challenge&region=US-WI&county=1&joint=1', 'County') +
      entry('?raid=8&joint=1', 'Fortress') +
      '</nav></div>' +
      '<p>Tap a weapon, then the ground. Use the chain to pair two strikes.</p>';
    for (const button of stage.querySelectorAll<HTMLButtonElement>('[data-nation]'))
      button.onclick = () => {
        const side = button.dataset.nation;
        page(side === 'ca');
        stage.querySelector<HTMLButtonElement>('[data-nation="' + side + '"]')?.focus({ preventScroll: true });
      };
  }
  page(true);
  panel.scrollTop = 0;
}
