const circle = (r, attributes) => `<circle r="${r}" ${attributes}/>`;

export function vinyl(n) {
  const grooves = Array.from({ length: 8 }, (_, i) => circle(46 + i * 6, 'fill="none" stroke="#2e2e36"')).join('');
  // The label and the streaks on the grooves are deliberately lopsided, otherwise the spinning is invisible.
  const label = n
    ? '<path d="M-36 0a36 36 0 0 0 72 0z" fill="#17171d" fill-opacity=".85"/>'
    : '<path d="M0 0L-25-26A36 36 0 0 1 25-26zM0 0L25 26A36 36 0 0 1-25 26z" fill="#17171d" fill-opacity=".85"/>';
  const streaks = '<path d="M-78-30A84 84 0 0 1-30-78M78 30A84 84 0 0 1 30 78M-58-20A61 61 0 0 1-20-58" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="6" stroke-linecap="round"/>';
  const disc = `<g transform="translate(166 102)"><g class="reel disc">${circle(94, 'fill="#0b0b0e"')}${grooves}${streaks}${circle(36, 'fill="currentColor"')}${label}<text y="-18" text-anchor="middle" font-family="monospace" font-size="13" font-weight="bold" fill="currentColor" stroke="#17171d" stroke-width="3" paint-order="stroke">FS—0${n + 1}</text>${circle(4, 'fill="#ece9db"')}</g></g>`;
  const arm = '<g class="arm"><path d="M336 48v82l-22 30" fill="none" stroke="#ece9db" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><rect x="302" y="153" width="20" height="28" rx="4" fill="currentColor" transform="rotate(36 312 167)"/></g>';
  return `<svg aria-hidden="true" viewBox="0 0 400 205" class="cass vinyl"><rect x="4" y="3" width="392" height="199" rx="14" fill="#17171d" stroke="currentColor" stroke-width="4"/><circle cx="166" cy="102" r="97" fill="#36363f"/>${disc}${arm}<circle cx="336" cy="48" r="20" fill="#36363f"/><circle cx="336" cy="48" r="9" fill="currentColor"/><circle cx="370" cy="174" r="12" fill="currentColor"/><rect x="362" y="70" width="8" height="66" rx="4" fill="#36363f"/><rect x="357" y="92" width="18" height="9" rx="3" fill="#ece9db"/></svg>`;
}
