/**
 * A sample voice note for fixtures mode: a short generated tone, not a recording of anyone.
 * The route at /sample-voice serves it, and the fixtures hash the same bytes so the
 * SHA-256 shown on the lot page matches the file a person can download.
 */

const RATE = 8000;
const SECONDS = 1.6;

/** A 16-bit mono WAV of two soft notes with a fade at each end. */
export function sampleVoiceWav(): ArrayBuffer {
  const samples = Math.round(RATE * SECONDS);
  const dataBytes = samples * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);
  const ascii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };

  ascii(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  ascii(8, "WAVE");
  ascii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, "data");
  view.setUint32(40, dataBytes, true);

  const fade = RATE * 0.08;
  for (let i = 0; i < samples; i += 1) {
    const t = i / RATE;
    const hz = t < SECONDS / 2 ? 392 : 523;
    const edge = Math.min(1, i / fade, (samples - i) / fade);
    const value = Math.sin(2 * Math.PI * hz * t) * 0.18 * edge;
    view.setInt16(44 + i * 2, Math.round(value * 32767), true);
  }
  return buffer;
}

export const SAMPLE_VOICE_PATH = "/sample-voice";
export const SAMPLE_VOICE_MIME = "audio/wav";
