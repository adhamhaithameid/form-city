/**
 * The city picture with the title and the legend under it, so a picture never travels without its scale. `brand` is for a
 * Pro plan: its logo stands where the mark of Form City is, and a line has its colour.
 */
export function composePhoto(shot: HTMLCanvasElement, title: string, legend: string, night: boolean, brand?: { logo: CanvasImageSource & { width: number; height: number } | null; color: string }): HTMLCanvasElement {
  const k = shot.width / 1440;
  const strip = Math.round(96 * Math.max(k, 0.7));
  const out = document.createElement('canvas');
  out.width = shot.width;
  out.height = shot.height + strip;
  const c = out.getContext('2d');
  if (!c) return shot;
  c.fillStyle = night ? '#1c1917' : '#faf9f7';
  c.fillRect(0, 0, out.width, out.height);
  c.drawImage(shot, 0, 0);
  const pad = strip * 0.3;
  const font = (w: number, s: number) => (c.font = `${w} ${Math.round(s)}px "Inter Variable", system-ui, sans-serif`);
  c.textBaseline = 'middle';
  c.fillStyle = night ? '#faf9f7' : '#1c1917';
  font(650, strip * 0.27);
  c.fillText(title, pad, shot.height + strip * 0.35, out.width - 2 * pad);
  c.fillStyle = night ? '#d5d1ca' : '#57534d';
  font(450, strip * 0.18);
  c.fillText(legend, pad, shot.height + strip * 0.7, out.width * 0.75);
  if (!brand) {
    c.textAlign = 'right';
    c.fillText('Form City', out.width - pad, shot.height + strip * 0.7);
    return out;
  }
  c.fillStyle = brand.color;
  c.fillRect(0, shot.height, out.width, Math.max(3, strip * 0.05));
  if (brand.logo) {
    const h = strip * 0.62;
    const w = Math.min(out.width * 0.22, (brand.logo.width / brand.logo.height) * h);
    c.drawImage(brand.logo, out.width - pad - w, shot.height + (strip - h) / 2 + strip * 0.02, w, h);
  }
  return out;
}
