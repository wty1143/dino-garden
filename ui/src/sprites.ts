export type OutfitKey =
  | 'wizard'
  | 'skater'
  | 'aloha'
  | 'party'
  | 'brick'
  | 'street'
  | 'surfer'
  | 'astro'
  | 'artist'
  | 'coder';

export type PriorityKey = 'P0' | 'P1' | 'P2' | 'P3';

export interface OutfitMeta {
  key: OutfitKey;
  emoji: string;
  label: string;
}

export const OUTFITS: OutfitMeta[] = [
  { key: 'wizard', emoji: '🧙‍♂️', label: '魔法師' },
  { key: 'skater', emoji: '🏒', label: '冬日滑冰' },
  { key: 'aloha', emoji: '🌺', label: '夏威夷吉他' },
  { key: 'party', emoji: '🎉', label: '派對壽星' },
  { key: 'brick', emoji: '🧱', label: '積木龍' },
  { key: 'street', emoji: '🛹', label: '街頭滑板' },
  { key: 'surfer', emoji: '🏄', label: '奧運衝浪' },
  { key: 'astro', emoji: '🚀', label: '太空探險' },
  { key: 'artist', emoji: '🎨', label: '貝雷帽畫家' },
  { key: 'coder', emoji: '🎧', label: '耳機工程師' },
];

export interface QuadrantStyle {
  name: string;
  shortName: string;
  bg: string;
  pillBg: string;
  pillText: string;
}

export const MORANDI_THEME = {
  quads: {
    Q2: {
      name: '重要 · 不急',
      shortName: '重要 · 不急',
      bg: 'rgba(138, 162, 146, 0.13)',
      pillBg: 'var(--q2-bg)',
      pillText: 'var(--q2-text)',
    },
    Q1: {
      name: '重要 · 急',
      shortName: '重要 · 急',
      bg: 'rgba(198, 127, 114, 0.14)',
      pillBg: 'var(--q1-bg)',
      pillText: 'var(--q1-text)',
    },
    Q4: {
      name: '次要 · 不急',
      shortName: '次要 · 不急',
      bg: 'rgba(142, 164, 184, 0.11)',
      pillBg: 'var(--q4-bg)',
      pillText: 'var(--q4-text)',
    },
    Q3: {
      name: '次要 · 急',
      shortName: '次要 · 急',
      bg: 'rgba(209, 174, 125, 0.14)',
      pillBg: 'var(--q3-bg)',
      pillText: 'var(--q3-text)',
    },
  } as Record<'Q1' | 'Q2' | 'Q3' | 'Q4', QuadrantStyle>,
  dinoColors: {
    P0: '#c77368',
    P1: '#7c8a96',
    P2: '#83a08d',
    P3: '#9e8fb2',
  } as Record<PriorityKey, string>,
  accessories: {
    wizardHat: '#5b6f8e',
    wizardDark: '#3f506b',
    star: '#e2bd6b',
    beanie: '#6a849e',
    beanieStripe: '#d9d3c7',
    scarf: '#c77368',
    alohaHat: '#d8be8a',
    alohaShirt: '#c77368',
    alohaFlower: '#f2e8cf',
    ukulele: '#d4a359',
    partyHat: '#83a08d',
    partyStripe: '#e2bd6b',
    partyPom: '#c77368',
    streetCap: '#c77368',
    streetBoard: '#d4a359',
    streetWheel: '#5b6f8e',
    surfBoard: '#7ea8be',
    surfStripe: '#e2bd6b',
    surfVest: '#c77368',
    astroPack: '#d9d3c7',
    astroFlame: '#d9915b',
    beret: '#9e6b73',
    paletteWood: '#d4a359',
    headphone: '#5b6f8e',
    mug: '#e8dfd1',
    cactusA: '#7d9885',
    cactusB: '#95ab97',
    cactusUrgent: '#b9897c',
  },
};

export function renderDinoSvg(
  priority: PriorityKey,
  outfit: OutfitKey,
  urgent: boolean,
  customSize?: number,
): string {
  const acc = MORANDI_THEME.accessories;
  // Preserve priority color coding across all outfits (including brick!)
  const bodyColor = MORANDI_THEME.dinoColors[priority] || MORANDI_THEME.dinoColors.P2;
  const size =
    customSize ??
    (priority === 'P0' ? 68 : priority === 'P1' ? 64 : priority === 'P2' ? 58 : 54);

  // Subtle grounded shadow + urgent pixel dust puffs
  const groundShadow = `
    <ellipse cx="14.5" cy="29.6" rx="8.2" ry="1.7" fill="rgba(0,0,0,0.14)"/>
    ${
      urgent
        ? `
      <g class="dust-fx" shape-rendering="crispEdges" opacity="0.45">
        <rect class="leg-f1" x="2" y="27" width="2" height="2" fill="currentColor"/>
        <rect class="leg-f1" x="5" y="28" width="1.5" height="1.5" fill="currentColor"/>
        <rect class="leg-f2" x="1" y="28" width="2" height="1.5" fill="currentColor"/>
        <rect class="leg-f2" x="4" y="26.5" width="1.5" height="1.5" fill="currentColor"/>
      </g>
    `
        : ''
    }
  `;

  // 2D Classic Flat Pixel-Art Chrome Dino Body (crispEdges)
  const flatPixelBody = `
    <g shape-rendering="crispEdges">
      <rect x="15" y="5" width="8" height="1" fill="${bodyColor}"/>
      <rect x="14" y="6" width="10" height="5" fill="${bodyColor}"/>
      <rect x="14" y="11" width="5" height="1" fill="${bodyColor}"/>
      <rect x="14" y="12" width="8" height="1" fill="${bodyColor}"/>
      ${
        urgent
          ? `<rect x="16" y="7" width="3" height="3" fill="#ffffff"/><rect x="17" y="8" width="1" height="1" fill="#111111"/>`
          : `<rect x="17" y="7" width="1" height="1" fill="#ffffff"/>`
      }
      <rect x="13" y="13" width="5" height="2" fill="${bodyColor}"/>
      <rect x="11" y="15" width="7" height="2" fill="${bodyColor}"/>
      <rect x="9" y="17" width="9" height="4" fill="${bodyColor}"/>
      <rect x="18" y="17" width="2" height="1" fill="${bodyColor}"/>
      <rect x="19" y="18" width="1" height="1" fill="${bodyColor}"/>
      <rect x="4" y="16" width="1" height="4" fill="${bodyColor}"/>
      <rect x="5" y="17" width="2" height="4" fill="${bodyColor}"/>
      <rect x="7" y="18" width="2" height="4" fill="${bodyColor}"/>
      <rect x="8" y="21" width="8" height="2" fill="${bodyColor}"/>
      <rect x="9" y="23" width="6" height="1" fill="${bodyColor}"/>
      ${
        outfit === 'brick'
          ? `
        <!-- Tone-on-tone LEGO brick studs + subtle seam lines -->
        <rect x="16" y="3.8" width="2.2" height="1.2" fill="${bodyColor}"/>
        <rect x="16" y="3.8" width="2.2" height="0.6" fill="rgba(255,255,255,0.45)"/>
        <rect x="20" y="3.8" width="2.2" height="1.2" fill="${bodyColor}"/>
        <rect x="20" y="3.8" width="2.2" height="0.6" fill="rgba(255,255,255,0.45)"/>
        <rect x="10.5" y="14" width="2" height="1" fill="${bodyColor}"/>
        <rect x="10.5" y="14" width="2" height="0.5" fill="rgba(255,255,255,0.45)"/>
        <rect x="9" y="18.5" width="9" height="0.5" fill="rgba(0,0,0,0.16)"/>
        <rect x="14" y="9" width="10" height="0.5" fill="rgba(0,0,0,0.14)"/>
      `
          : ''
      }
      <g class="leg-f1">
        <rect x="10" y="24" width="2" height="4" fill="${bodyColor}"/>
        <rect x="10" y="28" width="3" height="1" fill="${bodyColor}"/>
        <rect x="14" y="24" width="2" height="2" fill="${bodyColor}"/>
        <rect x="15" y="26" width="2" height="1" fill="${bodyColor}"/>
      </g>
      <g class="leg-f2">
        <rect x="10" y="24" width="2" height="2" fill="${bodyColor}"/>
        <rect x="11" y="26" width="2" height="1" fill="${bodyColor}"/>
        <rect x="14" y="24" width="2" height="4" fill="${bodyColor}"/>
        <rect x="14" y="28" width="3" height="1" fill="${bodyColor}"/>
      </g>
    </g>
  `;

  let accessorySvg = '';
  if (outfit === 'wizard') {
    accessorySvg = `
      <path d="M12 14.5 L6.5 22 L15 22.5 L16 15 Z" fill="${acc.wizardHat}" stroke="${acc.wizardDark}" stroke-width="0.6" stroke-linejoin="round"/>
      <circle cx="10.2" cy="19.5" r="0.8" fill="${acc.star}"/>
      <circle cx="13.2" cy="17.8" r="0.6" fill="${acc.star}"/>
      <polygon points="12.5,5.5 24.5,5.5 18.5,-1.5" fill="${acc.wizardHat}" stroke="${acc.wizardDark}" stroke-width="0.6" stroke-linejoin="round"/>
      <rect x="12" y="4.6" width="13" height="1.5" rx="0.6" fill="${acc.wizardDark}"/>
      <rect x="15" y="3.6" width="7" height="1" fill="${acc.star}"/>
      <line x1="20.5" y1="19" x2="26.5" y2="14.5" stroke="#92400e" stroke-width="1.2" stroke-linecap="round"/>
      <polygon points="27,11.5 27.8,13.4 29.8,13.6 28.3,14.9 28.7,16.8 27,15.8 25.3,16.8 25.7,14.9 24.2,13.6 26.2,13.4" fill="${acc.star}"/>
    `;
  } else if (outfit === 'skater') {
    accessorySvg = `
      <path d="M14.5 5.6 C14.5 1 23 1 23 5.6 Z" fill="${acc.beanie}"/>
      <rect x="14" y="4.4" width="9.6" height="1.8" rx="0.7" fill="${acc.beanieStripe}" stroke="${acc.beanie}" stroke-width="0.4"/>
      <circle cx="18.8" cy="0.6" r="1.9" fill="${acc.beanieStripe}" stroke="${acc.beanie}" stroke-width="0.5"/>
      <rect x="11.5" y="13.5" width="7.2" height="2" rx="0.6" fill="${acc.scarf}"/>
      <rect x="9.5" y="14.5" width="2.4" height="4.2" rx="0.6" fill="${acc.scarf}"/>
      <rect x="9.5" y="16.5" width="2.4" height="0.9" fill="${acc.beanieStripe}"/>
      <path d="M20.5 18.5 L25.5 28.5 L29.2 27.8" stroke="#d4a359" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    `;
  } else if (outfit === 'aloha') {
    accessorySvg = `
      <ellipse cx="19" cy="5.2" rx="7.2" ry="1.6" fill="${acc.alohaHat}" stroke="#b48a46" stroke-width="0.5"/>
      <path d="M15 5 C15 1.8 23 1.8 23 5 Z" fill="${acc.alohaHat}"/>
      <rect x="15" y="3.8" width="8" height="1.1" fill="${acc.alohaShirt}"/>
      <rect x="10.2" y="15.2" width="7.8" height="6.2" rx="0.8" fill="${acc.alohaShirt}"/>
      <circle cx="12.5" cy="17.5" r="1.1" fill="${acc.alohaFlower}"/>
      <circle cx="15.8" cy="19.5" r="1.1" fill="${acc.alohaFlower}"/>
      <circle cx="16.2" cy="16.8" r="0.8" fill="#60a5fa"/>
      <line x1="20" y1="18.8" x2="25.5" y2="15.5" stroke="#92400e" stroke-width="1.4" stroke-linecap="round"/>
      <ellipse cx="19.5" cy="19.5" rx="2.6" ry="2.1" transform="rotate(-25 19.5 19.5)" fill="${acc.ukulele}" stroke="#92400e" stroke-width="0.5"/>
      <circle cx="19.5" cy="19.5" r="0.7" fill="#78350f"/>
    `;
  } else if (outfit === 'party') {
    accessorySvg = `
      <polygon points="15.5,5.3 22.5,5.3 19,-1.2" fill="${acc.partyHat}"/>
      <line x1="16.8" y1="3" x2="21.2" y2="3" stroke="${acc.partyStripe}" stroke-width="1.2"/>
      <circle cx="19" cy="-1.4" r="1.4" fill="${acc.partyPom}"/>
      <rect x="26" y="3" width="1.6" height="1.6" transform="rotate(20 26 3)" fill="#c77368"/>
      <rect x="10" y="2" width="1.5" height="1.5" transform="rotate(-15 10 2)" fill="#7ea8be"/>
      <circle cx="27.5" cy="9" r="0.9" fill="#e2bd6b"/>
    `;
  } else if (outfit === 'street') {
    accessorySvg = `
      <path d="M14.5 5.4 C14.5 2 22.8 2 22.8 5.4 Z" fill="${acc.streetCap}"/>
      <rect x="11.2" y="4.3" width="4.5" height="1.3" rx="0.5" fill="${acc.streetCap}"/>
      <rect x="16.2" y="7.2" width="7.8" height="2.4" rx="0.4" fill="#1e293b"/>
      <rect x="17" y="7.7" width="1.5" height="0.8" fill="#ffffff" opacity="0.8"/>
      <rect x="21" y="7.7" width="1.5" height="0.8" fill="#ffffff" opacity="0.8"/>
      <rect x="7" y="28.8" width="16.5" height="2" rx="1" fill="${acc.streetBoard}" stroke="#78350f" stroke-width="0.5"/>
      <circle cx="10.2" cy="31.5" r="1.3" fill="${acc.streetWheel}"/>
      <circle cx="20.2" cy="31.5" r="1.3" fill="${acc.streetWheel}"/>
    `;
  } else if (outfit === 'surfer') {
    accessorySvg = `
      <rect x="15.5" y="4.2" width="9.2" height="1.6" rx="0.6" fill="${acc.surfStripe}"/>
      <rect x="16.2" y="7.2" width="7.2" height="2.2" rx="0.8" fill="${acc.surfBoard}" stroke="#4b7287" stroke-width="0.5"/>
      <rect x="10.5" y="15.2" width="7.2" height="6" rx="1" fill="${acc.surfVest}"/>
      <line x1="14.1" y1="15.2" x2="14.1" y2="21.2" stroke="rgba(255,255,255,0.5)" stroke-width="0.9"/>
      <path d="M5 29.8 Q15.5 27.5 26 29.8 Q15.5 32 5 29.8 Z" fill="${acc.surfBoard}" stroke="#4b7287" stroke-width="0.5"/>
      <line x1="9" y1="29.8" x2="22" y2="29.8" stroke="${acc.surfStripe}" stroke-width="1"/>
      <circle cx="5.5" cy="27.5" r="1" fill="#bae6fd"/>
      <circle cx="3.8" cy="28.8" r="0.8" fill="#bae6fd"/>
    `;
  } else if (outfit === 'astro') {
    accessorySvg = `
      <rect x="6.5" y="14.5" width="4" height="7" rx="1.2" fill="${acc.astroPack}" stroke="#64748b" stroke-width="0.6"/>
      <polygon points="7.2,21.8 9.8,21.8 8.5,25.5" fill="${acc.astroFlame}"/>
      <polygon points="7.8,21.8 9.2,21.8 8.5,24" fill="#fef08a"/>
      <circle cx="19" cy="9.2" r="6.8" fill="rgba(186, 230, 253, 0.24)" stroke="#94a3b8" stroke-width="0.9"/>
      <path d="M15 5.6 A5 5 0 0 1 20.5 4.2" stroke="rgba(255,255,255,0.85)" stroke-width="1.2" stroke-linecap="round" fill="none"/>
      <circle cx="27.5" cy="4.5" r="0.9" fill="#e2bd6b"/>
    `;
  } else if (outfit === 'artist') {
    accessorySvg = `
      <ellipse cx="18.2" cy="4.2" rx="6.5" ry="2.2" transform="rotate(-10 18.2 4.2)" fill="${acc.beret}"/>
      <line x1="17.5" y1="2.2" x2="17" y2="0.6" stroke="${acc.beret}" stroke-width="1.2" stroke-linecap="round"/>
      <ellipse cx="22.8" cy="19.2" rx="4.2" ry="3.2" transform="rotate(-15 22.8 19.2)" fill="${acc.paletteWood}" stroke="#78350f" stroke-width="0.5"/>
      <circle cx="21" cy="18.2" r="0.8" fill="#c77368"/>
      <circle cx="23" cy="17.4" r="0.8" fill="#6a849e"/>
      <circle cx="24.8" cy="18.6" r="0.8" fill="#e2bd6b"/>
      <circle cx="23.4" cy="20.4" r="0.8" fill="#83a08d"/>
    `;
  } else if (outfit === 'coder') {
    accessorySvg = `
      <path d="M14.5 9.2 C13.8 3.2 22.8 3.2 22 7" stroke="${acc.headphone}" stroke-width="1.6" fill="none" stroke-linecap="round"/>
      <rect x="13" y="7.2" width="2.4" height="4.2" rx="1" fill="${acc.headphone}"/>
      <circle cx="18.2" cy="8.6" r="2.2" fill="none" stroke="#1e293b" stroke-width="0.9"/>
      <rect x="20.5" y="16.5" width="4.5" height="4.8" rx="0.8" fill="${acc.mug}" stroke="#64748b" stroke-width="0.6"/>
      <path d="M25 17.5 C26.6 17.5 26.6 20.3 25 20.3" stroke="#64748b" stroke-width="0.7" fill="none"/>
      <path d="M21.8 15.2 Q22.4 13.8 21.8 12.8 M23.6 15.2 Q24.2 13.8 23.6 12.8" stroke="#94a3b8" stroke-width="0.7" fill="none" stroke-linecap="round"/>
    `;
  }

  const urgentFx = urgent
    ? `
      <rect x="25.8" y="3.5" width="1.8" height="4.8" rx="0.6" fill="#c77368"/>
      <rect x="25.8" y="9.2" width="1.8" height="1.8" rx="0.6" fill="#c77368"/>
      <path d="M11 7 C11 7 12.6 9.2 12.6 10.2 A1.6 1.6 0 0 1 9.4 10.2 C9.4 9.2 11 7 11 7 Z" fill="#7ea8be"/>
    `
    : '';

  return `
    <svg class="dino-svg" viewBox="0 -3 32 36" width="${size}" height="${Math.round(size * 1.1)}">
      ${groundShadow}
      ${flatPixelBody}
      ${accessorySvg}
      ${urgentFx}
    </svg>
  `;
}

export function renderFossilSvg(size = 38): string {
  return `
    <svg viewBox="0 0 32 32" width="${size}" height="${size}" shape-rendering="crispEdges">
      <rect x="14" y="4" width="9" height="1" fill="#c9c2b2"/>
      <rect x="13" y="5" width="11" height="5" fill="#d9d3c5"/>
      <rect x="16" y="6" width="2" height="2" fill="#52525b"/>
      <rect x="13" y="10" width="5" height="1" fill="#c9c2b2"/>
      <rect x="13" y="11" width="8" height="1" fill="#c9c2b2"/>
      <!-- Spine & Ribs -->
      <rect x="12" y="12" width="3" height="2" fill="#c9c2b2"/>
      <rect x="10" y="14" width="6" height="2" fill="#d9d3c5"/>
      <rect x="10" y="17" width="6" height="1" fill="#c9c2b2"/>
      <rect x="10" y="19" width="5" height="1" fill="#c9c2b2"/>
      <rect x="4" y="16" width="6" height="2" fill="#c9c2b2"/>
      <rect x="10" y="21" width="5" height="2" fill="#d9d3c5"/>
      <rect x="10" y="23" width="2" height="4" fill="#c9c2b2"/>
      <rect x="14" y="23" width="2" height="4" fill="#c9c2b2"/>
    </svg>
  `;
}

export function renderDinoEggSvg(size = 56): string {
  return `
    <svg viewBox="0 0 24 28" width="${size}" height="${Math.round(size * 1.15)}" shape-rendering="crispEdges">
      <ellipse cx="12" cy="25.5" rx="7" ry="1.6" fill="rgba(0,0,0,0.14)"/>
      <rect x="9" y="4" width="6" height="2" fill="#7d9885"/>
      <rect x="7" y="6" width="10" height="3" fill="#e8e4da"/>
      <rect x="6" y="9" width="12" height="10" fill="#f3f0e8"/>
      <rect x="7" y="19" width="10" height="3" fill="#e8e4da"/>
      <rect x="9" y="22" width="6" height="2" fill="#d5cfc2"/>
      <!-- Morandi spots -->
      <rect x="8" y="10" width="3" height="3" fill="#83a08d"/>
      <rect x="14" y="14" width="3" height="3" fill="#c77368"/>
      <rect x="9" y="17" width="2" height="2" fill="#9e8fb2"/>
      <!-- Zigzag hatch crack -->
      <rect x="7" y="13" width="2" height="1" fill="#5e7a67"/>
      <rect x="9" y="14" width="2" height="1" fill="#5e7a67"/>
      <rect x="11" y="13" width="2" height="1" fill="#5e7a67"/>
      <rect x="13" y="14" width="2" height="1" fill="#5e7a67"/>
    </svg>
  `;
}

function cactusSvg(cls: string, width: number, height: number, color: string): string {
  return `
    <svg class="scenery-cactus ${cls}" width="${width}" height="${height}" viewBox="0 0 18 24" shape-rendering="crispEdges">
      <ellipse cx="9" cy="22.5" rx="7" ry="1.4" fill="rgba(0,0,0,0.16)"/>
      <rect x="7" y="2" width="4" height="20" fill="${color}"/>
      <rect x="8" y="1" width="2" height="1" fill="${color}"/>
      <rect x="2" y="7" width="3" height="7" fill="${color}"/>
      <rect x="3" y="6" width="1" height="1" fill="${color}"/>
      <rect x="3" y="12" width="5" height="3" fill="${color}"/>
      <rect x="13" y="5" width="3" height="8" fill="${color}"/>
      <rect x="14" y="4" width="1" height="1" fill="${color}"/>
      <rect x="10" y="11" width="5" height="3" fill="${color}"/>
      <!-- Subtle highlight pixels -->
      <rect x="8" y="3" width="1" height="14" fill="rgba(255,255,255,0.18)"/>
    </svg>
  `;
}

function tinyCactusSvg(cls: string, color: string): string {
  return `
    <svg class="scenery-cactus ${cls}" width="34" height="44" viewBox="0 0 14 18" shape-rendering="crispEdges">
      <ellipse cx="7" cy="16.8" rx="5" ry="1.1" fill="rgba(0,0,0,0.14)"/>
      <rect x="5" y="2" width="4" height="14" fill="${color}"/>
      <rect x="6" y="1" width="2" height="1" fill="${color}"/>
      <rect x="1" y="7" width="3" height="5" fill="${color}"/>
      <rect x="2" y="10" width="4" height="2" fill="${color}"/>
      <rect x="10" y="5" width="3" height="6" fill="${color}"/>
      <rect x="8" y="9" width="4" height="2" fill="${color}"/>
      <rect x="6" y="3" width="1" height="10" fill="rgba(255,255,255,0.18)"/>
    </svg>
  `;
}

function finishFlagSvg(cls: string): string {
  return `
    <svg class="finish-flag ${cls}" width="30" height="38" viewBox="0 0 18 24" shape-rendering="crispEdges">
      <ellipse cx="4" cy="22.5" rx="3.5" ry="1" fill="rgba(0,0,0,0.18)"/>
      <!-- Pole -->
      <rect x="3" y="2" width="2" height="20" fill="#c77368"/>
      <rect x="2.5" y="1" width="3" height="2" fill="#e2bd6b"/>
      <!-- Pixel Checkered Flag Banner -->
      <rect x="5" y="3" width="3" height="3" fill="#f3f0e8"/>
      <rect x="8" y="3" width="3" height="3" fill="#2c3035"/>
      <rect x="11" y="3" width="3" height="3" fill="#f3f0e8"/>
      <rect x="14" y="3" width="3" height="3" fill="#2c3035"/>
      <rect x="5" y="6" width="3" height="3" fill="#2c3035"/>
      <rect x="8" y="6" width="3" height="3" fill="#f3f0e8"/>
      <rect x="11" y="6" width="3" height="3" fill="#2c3035"/>
      <rect x="14" y="6" width="3" height="3" fill="#f3f0e8"/>
      <rect x="5" y="9" width="3" height="3" fill="#f3f0e8"/>
      <rect x="8" y="9" width="3" height="3" fill="#2c3035"/>
      <rect x="11" y="9" width="3" height="3" fill="#f3f0e8"/>
      <rect x="14" y="9" width="3" height="3" fill="#2c3035"/>
    </svg>
  `;
}

export function renderDioramaScenery(expiredCount = 0): string {
  const { cactusA, cactusB, cactusUrgent } = MORANDI_THEME.accessories;
  const hour = new Date().getHours();
  const isNight = hour >= 19 || hour < 6;

  const skyMood = isNight
    ? `
      <svg class="sky-moon" width="26" height="26" viewBox="0 0 16 16" shape-rendering="crispEdges">
        <rect x="6" y="2" width="4" height="2" fill="#e2bd6b"/>
        <rect x="4" y="4" width="4" height="8" fill="#e2bd6b"/>
        <rect x="6" y="12" width="4" height="2" fill="#e2bd6b"/>
        <rect x="12" y="4" width="1.5" height="1.5" fill="#e2bd6b" opacity="0.7"/>
        <rect x="2" y="11" width="1.5" height="1.5" fill="#e2bd6b" opacity="0.5"/>
      </svg>
    `
    : '';

  const healthMood =
    expiredCount > 0
      ? `<div class="sky-meteor" title="有過期靈感流星！">☄️</div>`
      : `
        <svg class="garden-flower" width="22" height="22" viewBox="0 0 12 12" shape-rendering="crispEdges">
          <rect x="5" y="6" width="2" height="5" fill="${cactusA}"/>
          <rect x="4" y="3" width="4" height="4" fill="#e2bd6b"/>
          <rect x="5" y="4" width="2" height="2" fill="#c77368"/>
        </svg>
      `;

  return `
    <!-- Right-side Deadline Danger Strip + Vertical Checkered Finish Line -->
    <div class="finish-danger-strip"></div>
    <div class="finish-checker-line" title="到期終點線"></div>
    ${finishFlagSvg('finish-flag-mid')}
    ${finishFlagSvg('finish-flag-bot')}

    <!-- Soft Pixel Clouds & Day/Night Sky Mood -->
    ${skyMood}
    ${healthMood}
    <svg class="scenery-cloud scenery-cloud-a" width="60" height="22" viewBox="0 0 26 10">
      <rect x="6" y="2" width="12" height="3" rx="1" fill="currentColor"/>
      <rect x="2" y="4" width="22" height="4" rx="1.5" fill="currentColor"/>
    </svg>
    <svg class="scenery-cloud scenery-cloud-b" width="48" height="18" viewBox="0 0 26 10">
      <rect x="6" y="2" width="12" height="3" rx="1" fill="currentColor"/>
      <rect x="2" y="4" width="22" height="4" rx="1.5" fill="currentColor"/>
    </svg>

    <!-- Upper X-axis Racing Track -->
    <div class="x-race-lane">
      <div class="x-race-dashes"></div>
      <div class="x-race-pebbles"></div>
    </div>

    <!-- Larger Pixel Cacti sitting along the mid racing track -->
    ${tinyCactusSvg('cactus-mid-1', cactusB)}
    ${cactusSvg('cactus-mid-2', 42, 54, cactusA)}
    ${tinyCactusSvg('cactus-mid-3', cactusUrgent)}

    <!-- Rich Larger Morandi Pixel Cacti along bottom horizon -->
    ${cactusSvg('cactus-bot-1', 50, 64, cactusA)}
    ${tinyCactusSvg('cactus-bot-2', cactusB)}
    ${cactusSvg('cactus-bot-3', 46, 58, cactusB)}
    ${tinyCactusSvg('cactus-bot-4', cactusA)}
    ${cactusSvg('cactus-bot-5', 44, 56, cactusUrgent)}

    <!-- Bottom Desert Horizon Racing Track -->
    <div class="diorama-track"></div>
    <div class="diorama-pebbles"></div>
  `;
}
