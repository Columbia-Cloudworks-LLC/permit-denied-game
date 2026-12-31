/** Panoramas use the same terrain and target silhouettes as the posts. */
export function landscape(id: number) {
  const [sky, horizon, ridge, shade, ice] = [
    ['#19364a', '#ffa373', '#ae6262', '#472e40', '#ffd695'],
    ['#24787c', '#f7c375', '#5a7766', '#214647', '#ffe5a7'],
    ['#9d3650', '#ffba67', '#a44638', '#622b33', '#ffec9b'],
    ['#294579', '#9ddddb', '#697db0', '#152d56', '#e6fbff'],
    ['#52355a', '#ff9753', '#894354', '#452641', '#ffe990'],
    ['#267a9b', '#adeede', '#4d96aa', '#255071', '#e7ffff'],
    ['#963950', '#ffb653', '#c46e47', '#5d3543', '#ffe897'],
    ['#235273', '#d99b94', '#5a6a92', '#303755', '#ffe7ba'],
    ['#0a143c', '#388490', '#2b4b70', '#142a4a', '#95ffe5'],
  ][id];
  const base = '#0e1d2a',
    tag = 'field-skies-' + id;
  const hills = [0, 1, 2]
    .map((layer) => {
      const d = Array.from({ length: 25 }, (_, i) => {
        const height =
          (16 - layer * 4) * (1 + Math.sin(i * 1.219 + id + layer) * 0.53 + Math.sin(i * 2.564 + layer) * 0.58);
        return [i * 19 - 8, 66 + layer * 6 - height] as const;
      });
      const peak = d
        .map(([x, y], i) =>
          i && i < 24 && y < d[i - 1][1] && y < d[i + 1][1]
            ? '<path d="M' + x + ' ' + y + 'l-10 9 8-4 5 5 1-5 7 4z" fill="' + ice + '" opacity=".9"/>'
            : ''
        )
        .join('');
      return (
        '<path fill="' +
        [ridge, shade, base][layer] +
        '" d="M-10 90L' +
        d.map((p) => p.join(' ')).join(' ') +
        'V90Z"/>' +
        (layer === 0 && [3, 5, 7, 8].includes(id) ? peak : '')
      );
    })
    .join('');
  const pine = (x: number, y: number, h: number) =>
    '<path transform="translate(' +
    x +
    ' ' +
    y +
    ') scale(' +
    h / 20 +
    ')" d="M-1 0v-3h-6l5-8h-3l5-10 5 10H2l5 8H1v3Z"/>';
  const jet = '<path d="M0 0 28-5 15-17 22-17 41-7 62-8 75-5 61-2 41 0 22 12 15 12 28 1 8 3Z"/>';
  const guard =
    '<path d="M0 0V-37h-4v-5h4v-12h6v-6h6v-14h2v14h8v6h6v12h4v5h-4V0h-4v-23L16-13 24-3v3L14-10 4 0H2l10-13-8-10V0Zm4-30v2l10 12 10-12v-2z" fill-rule="evenodd"/><path d="M4-51h5v6H4zm8 0h5v6h-5zm8 0h5v6h-5z" fill="' +
    ice +
    '"/><circle cx="13" cy="-73" r="2" fill="#ff715f"/>';
  const dish = '<path d="M0 0 12-29A28 28 0 0 1-12-42L39-61Q45-38 20-30L30 0H24L15-20 7 0ZM15-47 5-72h2l11 24z"/>';
  const tank =
    '<path d="M1-6 7-15h16l6-8h21l6 5h27v3H58l6 6H75L70 0H10L6-4z"/><path d="M29-21v-16M5-3h61" stroke="' +
    base +
    '" stroke-width="2"/>';
  const hangar =
    '<path d="M0 0V-25Q28-57 56-25V0ZM62 0V-20h43V0Z"/><path d="M6-25h43v3H6zm60 9h15v3H66z" fill="' + ice + '"/>';
  const canada =
    '<path d="M-87 0v-27h11l5-13 5 13h35v-12l5-15 6 15v12h7v-37l6-17 7 17v37h12v-15l6-12 6 12v15h42v27Z"/><circle cx="-6" cy="-54" r="4" fill="' +
    ice +
    '"/>';
  const shape = [canada, guard, hangar, dish, dish, hangar, tank, guard, dish][id];
  const trees = [1, 3, 5, 7].includes(id)
    ? Array.from({ length: 28 }, (_, i) => pine((i * 61) % 439, 83 - (i % 4) * 3, 9 + ((i * 37) % 24))).join('')
    : '';
  const glow = [3, 8].includes(id)
    ? Array.from(
        { length: 82 },
        (_, i) =>
          '<path d="M' +
          i * 5 +
          ' ' +
          (33 + 9 * Math.sin(i * 0.19) + 5 * Math.sin(i * 0.35)) +
          'l14-47" stroke="' +
          (i % 6 ? '#71ffe0' : '#b68dfc') +
          '" stroke-width="6" opacity="' +
          (0.15 + 0.12 * Math.sin(i * 0.18)) +
          '"/>'
      ).join('')
    : '';
  return (
    '<svg class="op-scene" aria-hidden="true" viewBox="0 0 420 84" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="' +
    tag +
    '" x2="0" y2="1"><stop stop-color="' +
    sky +
    '"/><stop offset="1" stop-color="' +
    horizon +
    '"/></linearGradient></defs><rect width="420" height="84" fill="url(#' +
    tag +
    ')"/>' +
    glow +
    '<circle cx="' +
    (83 + ((id * 79) % 179)) +
    '" cy="41" r="25" fill="' +
    ice +
    '"/><path d="M0 35h75m21 4h67m78-17h79M279 26h128" stroke="' +
    ice +
    '" stroke-width="2" opacity=".53"/>' +
    hills +
    '<g fill="' +
    base +
    '">' +
    trees +
    '<g transform="translate(316 81) scale(.87)">' +
    shape +
    '</g>' +
    '<g transform="translate(64 82) scale(.65)">' +
    (id === 6 ? guard : id % 2 ? hangar : tank) +
    '</g>' +
    '<g transform="translate(204 23) rotate(-9) scale(.63)">' +
    jet +
    '</g><g transform="translate(149 17) rotate(-9) scale(.36)">' +
    jet +
    '</g>' +
    '<path d="M0 78H430V90H0Z"/></g><path d="M0 81H420" stroke="' +
    ice +
    '" stroke-width="2" stroke-dasharray="4 20"/></svg>'
  );
}
