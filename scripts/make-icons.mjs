// Renders the app icons in public/ from one SVG design, using Playwright's Chromium.
// Run after changing the design: node scripts/make-icons.mjs
import { chromium } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const out = (name) => fileURLToPath(new URL(`../public/${name}`, import.meta.url));

/** The ₹ mark on a green tile. `inset` shrinks the mark (maskable icons need a safe zone). */
const svg = ({ rounded, inset }) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100%" height="100%">
  <rect width="100" height="100" rx="${rounded ? 22 : 0}" fill="#11705A"/>
  <g transform="translate(50 50) scale(${inset}) translate(-50 -50)"
     fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">
    <path d="M31 27H69M31 41H69"/>
    <path d="M31 27H45a14 14 0 0 1 0 28H31L61 79"/>
  </g>
</svg>`;

const icons = [
  // Full-bleed squares: the phone's launcher applies its own rounded mask.
  { file: 'icon-192.png', size: 192, rounded: false, inset: 0.86 },
  { file: 'icon-512.png', size: 512, rounded: false, inset: 0.86 },
  { file: 'icon-maskable-512.png', size: 512, rounded: false, inset: 0.66 },
  { file: 'apple-touch-icon.png', size: 180, rounded: false, inset: 0.86 },
];

const browser = await chromium.launch();
try {
  for (const icon of icons) {
    const page = await browser.newPage({ viewport: { width: icon.size, height: icon.size } });
    await page.setContent(`<html><body style="margin:0">${svg(icon)}</body></html>`);
    await page.screenshot({ path: out(icon.file), omitBackground: true });
    await page.close();
    console.log(`wrote public/${icon.file}`);
  }
} finally {
  await browser.close();
}
