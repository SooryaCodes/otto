import { SAMPLE_VOICE_MIME, sampleVoiceWav } from "@/lib/sample-voice";

/**
 * A stand-in for a karigar's voice note, used by fixtures mode. It is a generated sample tone,
 * not a recording, so pages can show a working audio player without shipping anyone's voice.
 */
export function GET() {
  return new Response(sampleVoiceWav(), {
    headers: { "content-type": SAMPLE_VOICE_MIME, "cache-control": "public, max-age=86400" },
  });
}
