/** The city picture with the title and the legend under it, so a picture never travels without its scale. */
export function composePhoto(shot: HTMLCanvasElement, title: string, legend: string, night: boolean): HTMLCanvasElement {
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
  c.textAlign = 'right';
  c.fillText('Form City', out.width - pad, shot.height + strip * 0.7);
  return out;
}
