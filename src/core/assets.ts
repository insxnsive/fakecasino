export interface AssetManifestEntry {
  id: string;
  path: string;
  label?: string;
}

interface FallbackSpec {
  bg1: string;
  bg2: string;
  stroke: string;
  glyph: string;
  label: string;
}

/**
 * Clean ASCII fallbacks for every id in the image manifest. No emoji, no
 * non-ASCII glyphs: the server and the bundler must stay plain ASCII.
 */
const FALLBACK_SPECS: Record<string, FallbackSpec> = {
  'mascot-tiger': { bg1: '#ff8a00', bg2: '#6e1d00', stroke: '#ffe14d', glyph: 'TGR', label: 'FORTUNE TIGER' },
  'mascot-zeus': { bg1: '#7b2cbf', bg2: '#1a0630', stroke: '#ffc94a', glyph: 'ZEUS', label: 'OLYMPUS' },
  'mascot-spaceman': { bg1: '#7b2cbf', bg2: '#10002b', stroke: '#62eeff', glyph: 'ASTRO', label: 'ASTRO' },
  'mascot-loanshark': { bg1: '#0f6f7a', bg2: '#04131f', stroke: '#ffc94a', glyph: 'SHARK', label: 'LOAN SHARK' },
  'sym-diamond': { bg1: '#bfe8ff', bg2: '#123a78', stroke: '#ffffff', glyph: 'DIA', label: 'SAPPHIRE' },
  'sym-emerald': { bg1: '#37e779', bg2: '#045c3c', stroke: '#b8ffdf', glyph: 'EMR', label: 'EMERALD' },
  'sym-amethyst': { bg1: '#c74cff', bg2: '#3f0766', stroke: '#f3b8ff', glyph: 'AMY', label: 'AMETHYST' },
  'sym-goldhex': { bg1: '#ffd000', bg2: '#8a4300', stroke: '#fff2a6', glyph: 'AU', label: 'CHALICE' },
  'sym-crown': { bg1: '#ffe14d', bg2: '#a85a00', stroke: '#ffffff', glyph: 'CRN', label: 'CROWN' },
  'sym-hourglass': { bg1: '#ff9e00', bg2: '#6b2000', stroke: '#ffe79e', glyph: 'HRG', label: 'HOURGLASS' },
  'sym-envelope': { bg1: '#ff4e6e', bg2: '#5d0018', stroke: '#ffd1d8', glyph: 'ENV', label: 'ENVELOPE' },
  'sym-wild': { bg1: '#ffc94a', bg2: '#7c3406', stroke: '#ffffff', glyph: 'WILD', label: 'WILD' },
  'sym-scatter': { bg1: '#ff007f', bg2: '#46005e', stroke: '#62eeff', glyph: 'SCAT', label: 'SCATTER' },
  'badge-big-win': { bg1: '#ffd000', bg2: '#9a4300', stroke: '#ffffff', glyph: 'BIG', label: 'BIG WIN' },
  'badge-mega-win': { bg1: '#ff2e93', bg2: '#5b005e', stroke: '#ffd000', glyph: 'MEGA', label: 'MEGA WIN' },
  'badge-giga-jackpot': { bg1: '#62eeff', bg2: '#4d0099', stroke: '#ffd000', glyph: 'GIGA', label: 'GIGA JACKPOT' },
  'badge-fever': { bg1: '#ff38b8', bg2: '#3a0050', stroke: '#ffe875', glyph: 'FEVER', label: 'FEVER' },
  'prop-planet': { bg1: '#9c58ff', bg2: '#140230', stroke: '#ff8ad8', glyph: 'PLNT', label: 'PLANET' },
  'prop-explosion': { bg1: '#ff493b', bg2: '#4a0500', stroke: '#ffd000', glyph: 'BOOM', label: 'BURST' },
  'prop-plinko-ball': { bg1: '#ff2ef5', bg2: '#62008f', stroke: '#ffffff', glyph: 'BALL', label: 'BALL' },
  'prop-fever-gate': { bg1: '#ffc94a', bg2: '#5a2a00', stroke: '#62eeff', glyph: 'GATE', label: 'FEVER GATE' },
  // Legacy ids kept so older mounts keep rendering while lanes merge.
  'gem-ruby': { bg1: '#ff2e63', bg2: '#7a0628', stroke: '#ffd166', glyph: 'RUBY', label: 'RUBY' },
  'gem-sapphire': { bg1: '#00e5ff', bg2: '#003c78', stroke: '#9beeff', glyph: 'SAP', label: 'SAPPHIRE' },
  'gem-emerald': { bg1: '#00f5a0', bg2: '#045c3c', stroke: '#b8ffdf', glyph: 'EMR', label: 'EMERALD' },
  'gem-amethyst': { bg1: '#c74cff', bg2: '#3f0766', stroke: '#f3b8ff', glyph: 'AMY', label: 'AMETHYST' },
  'gem-topaz': { bg1: '#ffd000', bg2: '#8a4300', stroke: '#fff2a6', glyph: 'TPZ', label: 'TOPAZ' },
  'artifact-crown': { bg1: '#ffe14d', bg2: '#a85a00', stroke: '#ffffff', glyph: 'CRN', label: 'CROWN' },
  'artifact-chalice': { bg1: '#ff9e00', bg2: '#6b2000', stroke: '#ffe79e', glyph: 'CHL', label: 'CHALICE' },
  'artifact-ring': { bg1: '#ff4ecd', bg2: '#5d0066', stroke: '#ffd1f6', glyph: 'RNG', label: 'RING' },
  'symbol-scatter': { bg1: '#ff007f', bg2: '#46005e', stroke: '#00f5ff', glyph: 'SCAT', label: 'SCATTER' },
  'symbol-orb': { bg1: '#00f5ff', bg2: '#0048ff', stroke: '#ffffff', glyph: 'ORB', label: 'ORB' },
  'plinko-ball': { bg1: '#ff2ef5', bg2: '#62008f', stroke: '#ffffff', glyph: 'BALL', label: 'BALL' },
  'win-big': { bg1: '#ffd000', bg2: '#9a4300', stroke: '#ffffff', glyph: 'BIG', label: 'BIG WIN' },
  'win-mega': { bg1: '#ff2e93', bg2: '#5b005e', stroke: '#ffd000', glyph: 'MEGA', label: 'MEGA WIN' },
  'win-giga': { bg1: '#00f5ff', bg2: '#4d0099', stroke: '#ffd000', glyph: 'GIGA', label: 'GIGA' }
};

function makeSvgDataUrl(id: string): string {
  const spec = FALLBACK_SPECS[id] ?? {
    bg1: '#7b2cbf',
    bg2: '#1b003b',
    stroke: '#ffd000',
    glyph: 'FC',
    label: id.slice(0, 10).toUpperCase()
  };

  const glyphSize = spec.glyph.length >= 4 ? 30 : spec.glyph.length === 3 ? 40 : 50;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <defs>
    <radialGradient id="g" cx="35%" cy="30%" r="70%">
      <stop offset="0%" stop-color="${spec.bg1}"/>
      <stop offset="100%" stop-color="${spec.bg2}"/>
    </radialGradient>
    <linearGradient id="shine" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="rgba(255,255,255,0.65)"/>
      <stop offset="55%" stop-color="rgba(255,255,255,0)"/>
    </linearGradient>
  </defs>
  <rect x="8" y="8" width="112" height="112" rx="26" fill="url(#g)" stroke="${spec.stroke}" stroke-width="5"/>
  <rect x="14" y="14" width="100" height="52" rx="20" fill="url(#shine)"/>
  <text x="64" y="76" font-family="system-ui, sans-serif" font-size="${glyphSize}" font-weight="900" text-anchor="middle" fill="#ffffff">${spec.glyph}</text>
  <text x="64" y="108" font-family="system-ui, sans-serif" font-size="11" font-weight="800" letter-spacing="1.2" text-anchor="middle" fill="${spec.stroke}">${spec.label}</text>
</svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

class AssetManager {
  private urls = new Map<string, string>();
  private fallbackCache = new Map<string, string>();
  private imageCache = new Map<string, HTMLImageElement>();
  private manifestLoaded = false;

  public async loadManifest(): Promise<void> {
    if (this.manifestLoaded) return;
    this.manifestLoaded = true;
    try {
      const res = await fetch('/assets/images/image-manifest.json');
      if (!res.ok) return;
      const data = (await res.json()) as unknown;
      if (!data || typeof data !== 'object') return;
      const rawAssets = (data as { assets?: unknown }).assets;
      if (rawAssets && typeof rawAssets === 'object' && !Array.isArray(rawAssets)) {
        for (const [id, entry] of Object.entries(rawAssets as Record<string, { png?: string; path?: string }>)) {
          const url = entry?.png ?? entry?.path;
          if (url) this.urls.set(id, url);
        }
        return;
      }
      if (Array.isArray(rawAssets)) {
        for (const item of rawAssets as AssetManifestEntry[]) {
          if (item.id && item.path) {
            this.urls.set(item.id, item.path);
          }
        }
        return;
      }
      for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
        if (typeof v === 'string') {
          this.urls.set(k, v);
        }
      }
    } catch {
      // fallback SVGs stay active
    }
  }

  public getFallbackUrl(id: string): string {
    const existing = this.fallbackCache.get(id);
    if (existing) return existing;
    const url = makeSvgDataUrl(id);
    this.fallbackCache.set(id, url);
    return url;
  }

  public getUrl(id: string): string {
    return this.urls.get(id) ?? '/assets/images/' + encodeURIComponent(id) + '.png';
  }

  public async getImage(id: string): Promise<HTMLImageElement> {
    const cached = this.imageCache.get(id);
    if (cached) return cached;

    const primaryUrl = this.getUrl(id);
    const img = new Image();
    img.crossOrigin = 'anonymous';

    return new Promise((resolve) => {
      img.onload = () => {
        this.imageCache.set(id, img);
        resolve(img);
      };
      img.onerror = () => {
        const fb = new Image();
        fb.onload = () => {
          this.imageCache.set(id, fb);
          resolve(fb);
        };
        fb.onerror = () => resolve(img);
        fb.src = this.getFallbackUrl(id);
      };
      img.src = primaryUrl;
    });
  }
}

export const assets = new AssetManager();
