/** A short film of the city: the canvas goes into a video file on this device. Nothing is uploaded. */
export const FILM_SECONDS = 14;
export const LONG_FILM = 30; // with a Pro plan
const TYPES = ['video/mp4;codecs=avc1.42E01E', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];

/** The first video type that this browser can write, or null. */
export function filmType(can: (t: string) => boolean = (t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)): string | null {
  return TYPES.find((t) => can(t)) ?? null;
}
export const filmName = (title: string, type: string) => `${title.replace(/[^\p{L}\p{N}_-]+/gu, '-') || 'city'}.${type.startsWith('video/mp4') ? 'mp4' : 'webm'}`;

/** Record a canvas until the returned function runs. It gives the file. */
export function record(canvas: HTMLCanvasElement, type: string): () => Promise<Blob> {
  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 12_000_000 });
  const parts: Blob[] = [];
  recorder.ondataavailable = (e) => void parts.push(e.data);
  const ended = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(parts, { type: type.split(';')[0] }));
    recorder.onerror = () => reject(new Error('The recorder stopped.'));
  });
  recorder.start(1000);
  return async () => {
    if (recorder.state !== 'inactive') recorder.stop();
    const file = await ended;
    for (const t of stream.getTracks()) t.stop();
    return file;
  };
}
