// Generates the illustrated artwork used by the demo data (logos, covers, banners,
// medicine packs, icons). Everything is plain SVG so the seed works offline.

const FONT = `'Plus Jakarta Sans','Segoe UI',Helvetica,Arial,sans-serif`;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 0xff) + amt));
  const b = Math.max(0, Math.min(255, (n & 0xff) + amt));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

export function logoSvg(emoji: string, color: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${shade(color, 30)}"/><stop offset="1" stop-color="${shade(color, -25)}"/></linearGradient></defs>
<rect width="256" height="256" rx="72" fill="url(#g)"/>
<circle cx="128" cy="128" r="84" fill="#fff" fill-opacity=".18"/>
<text x="128" y="160" font-size="104" text-anchor="middle">${emoji}</text>
</svg>`;
}

export function coverSvg(emojis: string[], color: string) {
  const spots = [
    [90, 120, 90, -12], [260, 300, 70, 10], [420, 110, 80, 8], [600, 290, 100, -6],
    [780, 120, 76, 14], [960, 300, 88, -10], [1120, 140, 96, 6], [180, 330, 60, 0],
    [700, 70, 56, -14], [1050, 360, 54, 12],
  ];
  const marks = spots
    .map(([x, y, s, r], i) => `<text x="${x}" y="${y}" font-size="${s}" text-anchor="middle" transform="rotate(${r} ${x} ${y})" opacity=".9">${emojis[i % emojis.length]}</text>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 400" preserveAspectRatio="xMidYMid slice">
<defs>
<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${shade(color, 70)}"/><stop offset=".55" stop-color="${shade(color, 20)}"/><stop offset="1" stop-color="${shade(color, -30)}"/></linearGradient>
<radialGradient id="r" cx=".8" cy=".1" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
</defs>
<rect width="1200" height="400" fill="url(#g)"/><rect width="1200" height="400" fill="url(#r)"/>
<circle cx="1050" cy="-40" r="220" fill="#fff" fill-opacity=".08"/><circle cx="120" cy="460" r="200" fill="#fff" fill-opacity=".07"/>
${marks}
</svg>`;
}

export function bannerSvg(opts: { title: string; subtitle: string; cta: string; color: string; emojis: string[]; tag?: string; dark?: boolean }) {
  const { title, subtitle, cta, color, emojis, tag } = opts;
  const lines = wrap(title, 22).slice(0, 2);
  const titleSvg = lines
    .map((l, i) => `<text x="72" y="${(tag ? 196 : 170) + i * 66}" font-family="${FONT}" font-size="58" font-weight="800" fill="#fff" letter-spacing="-1">${esc(l)}</text>`)
    .join('');
  const subY = (tag ? 196 : 170) + lines.length * 66 + 4;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 480" preserveAspectRatio="xMidYMid slice">
<defs>
<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${shade(color, -10)}"/><stop offset="1" stop-color="${shade(color, -55)}"/></linearGradient>
<radialGradient id="h" cx=".78" cy=".45" r=".55"><stop offset="0" stop-color="#fff" stop-opacity=".32"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
</defs>
<rect width="1200" height="480" fill="url(#g)"/>
<rect width="1200" height="480" fill="url(#h)"/>
<circle cx="930" cy="240" r="200" fill="#fff" fill-opacity=".14"/>
<circle cx="930" cy="240" r="140" fill="#fff" fill-opacity=".14"/>
<circle cx="60" cy="470" r="120" fill="#fff" fill-opacity=".06"/>
${tag ? `<rect x="72" y="96" rx="18" width="${tag.length * 13 + 40}" height="40" fill="#fff" fill-opacity=".22"/><text x="92" y="123" font-family="${FONT}" font-size="20" font-weight="700" fill="#fff" letter-spacing="1">${esc(tag.toUpperCase())}</text>` : ''}
${titleSvg}
<text x="72" y="${subY + 40}" font-family="${FONT}" font-size="26" font-weight="500" fill="#fff" fill-opacity=".92">${esc(subtitle)}</text>
<rect x="72" y="${subY + 74}" rx="28" width="${cta.length * 14 + 64}" height="56" fill="#fff"/>
<text x="${72 + (cta.length * 14 + 64) / 2}" y="${subY + 110}" font-family="${FONT}" font-size="22" font-weight="800" fill="${shade(color, -40)}" text-anchor="middle">${esc(cta)}</text>
<text x="930" y="300" font-size="170" text-anchor="middle">${emojis[0]}</text>
${emojis[1] ? `<text x="1095" y="150" font-size="84" text-anchor="middle" transform="rotate(12 1095 150)">${emojis[1]}</text>` : ''}
${emojis[2] ? `<text x="770" y="420" font-size="76" text-anchor="middle" transform="rotate(-12 770 420)">${emojis[2]}</text>` : ''}
${emojis[3] ? `<text x="1110" y="430" font-size="64" text-anchor="middle">${emojis[3]}</text>` : ''}
</svg>`;
}

export function moduleSvg(emoji: string, color: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${shade(color, 90)}"/><stop offset="1" stop-color="${shade(color, 40)}"/></linearGradient></defs>
<rect width="400" height="400" rx="120" fill="url(#g)"/>
<circle cx="200" cy="210" r="130" fill="#fff" fill-opacity=".45"/>
<text x="200" y="265" font-size="160" text-anchor="middle">${emoji}</text>
</svg>`;
}

export function iconTileSvg(emoji: string, color: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
<rect width="300" height="300" rx="80" fill="${shade(color, 100)}"/>
<circle cx="150" cy="150" r="96" fill="#fff" fill-opacity=".7"/>
<text x="150" y="190" font-size="112" text-anchor="middle">${emoji}</text>
</svg>`;
}

function wrap(text: string, max: number) {
  const words = text.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > max) {
      if (cur) lines.push(cur);
      cur = w;
    } else cur = (cur + ' ' + w).trim();
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Medicine / health product packaging illustration. */
export function pharmaSvg(opts: { name: string; strength: string; color: string; shape: 'box' | 'bottle' | 'tube' | 'device'; emoji?: string }) {
  const { name, strength, color, shape, emoji } = opts;
  const lines = wrap(name, 14).slice(0, 2);
  const dark = shade(color, -45);
  const bg = `<rect width="600" height="600" fill="#f8fafc"/><ellipse cx="300" cy="520" rx="200" ry="26" fill="#0f172a" fill-opacity=".08"/>`;
  if (shape === 'bottle') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">${bg}
<rect x="225" y="88" width="150" height="64" rx="14" fill="${dark}"/>
<rect x="215" y="140" width="170" height="26" rx="8" fill="${shade(color, -20)}"/>
<rect x="180" y="160" width="240" height="355" rx="48" fill="#fff" stroke="#e2e8f0" stroke-width="4"/>
<rect x="180" y="230" width="240" height="200" fill="${color}"/>
<rect x="180" y="230" width="240" height="18" fill="${shade(color, 40)}"/>
${lines.map((l, i) => `<text x="300" y="${300 + i * 42}" font-family="${FONT}" font-size="34" font-weight="800" fill="#fff" text-anchor="middle">${esc(l)}</text>`).join('')}
<text x="300" y="${300 + lines.length * 42 + 22}" font-family="${FONT}" font-size="24" font-weight="600" fill="#fff" fill-opacity=".9" text-anchor="middle">${esc(strength)}</text>
<rect x="210" y="470" width="180" height="10" rx="5" fill="#e2e8f0"/>
</svg>`;
  }
  if (shape === 'tube') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">${bg}
<g transform="rotate(-18 300 300)">
<rect x="150" y="235" width="300" height="130" rx="22" fill="#fff" stroke="#e2e8f0" stroke-width="4"/>
<path d="M450 250 L500 270 L500 330 L450 350 Z" fill="${shade(color, -10)}"/>
<rect x="498" y="276" width="44" height="48" rx="8" fill="${dark}"/>
<rect x="150" y="235" width="40" height="130" rx="12" fill="${shade(color, 30)}"/>
<rect x="205" y="250" width="225" height="100" rx="14" fill="${color}"/>
<text x="318" y="${lines.length > 1 ? 292 : 305}" font-family="${FONT}" font-size="28" font-weight="800" fill="#fff" text-anchor="middle">${esc(lines[0])}</text>
${lines[1] ? `<text x="318" y="324" font-family="${FONT}" font-size="28" font-weight="800" fill="#fff" text-anchor="middle">${esc(lines[1])}</text>` : ''}
</g>
<text x="300" y="470" font-family="${FONT}" font-size="26" font-weight="700" fill="${dark}" text-anchor="middle">${esc(strength)}</text>
</svg>`;
  }
  if (shape === 'device') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">${bg}
<rect x="130" y="110" width="340" height="380" rx="64" fill="#fff" stroke="#e2e8f0" stroke-width="4"/>
<circle cx="300" cy="250" r="105" fill="${shade(color, 95)}"/>
<text x="300" y="292" font-size="118" text-anchor="middle">${emoji || '🩺'}</text>
${lines.map((l, i) => `<text x="300" y="${405 + i * 36}" font-family="${FONT}" font-size="30" font-weight="800" fill="${dark}" text-anchor="middle">${esc(l)}</text>`).join('')}
<rect x="250" y="${lines.length > 1 ? 450 : 425}" width="100" height="10" rx="5" fill="${color}"/>
</svg>`;
  }
  // box
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">${bg}
<path d="M150 150 L420 150 L470 110 L200 110 Z" fill="${shade(color, 55)}"/>
<path d="M420 150 L470 110 L470 450 L420 500 Z" fill="${shade(color, -30)}"/>
<rect x="150" y="150" width="270" height="350" fill="#fff" stroke="#e2e8f0" stroke-width="3"/>
<rect x="150" y="150" width="270" height="96" fill="${color}"/>
<text x="180" y="212" font-size="46">${emoji || '💊'}</text>
<rect x="250" y="186" width="140" height="22" rx="11" fill="#fff" fill-opacity=".35"/>
${lines.map((l, i) => `<text x="285" y="${310 + i * 40}" font-family="${FONT}" font-size="32" font-weight="800" fill="${dark}" text-anchor="middle">${esc(l)}</text>`).join('')}
<text x="285" y="${310 + lines.length * 40 + 16}" font-family="${FONT}" font-size="24" font-weight="600" fill="#64748b" text-anchor="middle">${esc(strength)}</text>
<rect x="175" y="458" width="220" height="16" rx="8" fill="${shade(color, 80)}"/>
</svg>`;
}
