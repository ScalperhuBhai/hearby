/**
 * Hear handshake, browser side (sound, not radio).
 * Player: renders the chirp into an AudioBuffer. Listener: getUserMedia -> AnalyserNode,
 * polled into a ring buffer and decoded with the pure-TS decoder from @hearby/shared.
 * Spec: .kiro/specs/radioprint/design.md §2.6
 */
import { encodeChirp, decodeChirp, CHIRP_DURATION_S } from '@hearby/shared';

type AudioCtxCtor = new () => AudioContext;
function ctxCtor(): AudioCtxCtor | null {
  const g = globalThis as unknown as { AudioContext?: AudioCtxCtor; webkitAudioContext?: AudioCtxCtor };
  return g.AudioContext ?? g.webkitAudioContext ?? null;
}

export function hearSupported(): { play: boolean; listen: boolean } {
  const g = globalThis as unknown as { navigator?: Navigator };
  return { play: !!ctxCtor(), listen: !!ctxCtor() && !!g.navigator?.mediaDevices?.getUserMedia };
}

/** Play the chirp once. Resolves when it has finished. Needs a user gesture to start audio. */
export async function playChirp(code: string): Promise<void> {
  const Ctor = ctxCtor();
  if (!Ctor) throw new Error('This device cannot play sound from the browser.');
  const ctx = new Ctor();
  await ctx.resume();
  // Some devices cannot render 18+ kHz; the caller offers the 4-digit code as a fallback.
  const samples = encodeChirp(code, ctx.sampleRate, { amplitude: 0.8, padS: 0.1 });
  const buf = ctx.createBuffer(1, samples.length, ctx.sampleRate);
  buf.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(ctx.destination);
  await new Promise<void>((resolve) => { src.onended = () => resolve(); src.start(); });
  await ctx.close();
}

export interface Listener { stop: () => void }

/**
 * Listen for a chirp. Calls onCode once with the decoded 6-hex code, onError if the mic is blocked.
 * Stops itself after timeoutMs.
 */
export async function listenForChirp(
  onCode: (code: string) => void,
  onError: (message: string) => void,
  timeoutMs = 60_000,
): Promise<Listener> {
  const Ctor = ctxCtor();
  const nav = (globalThis as unknown as { navigator?: Navigator }).navigator;
  if (!Ctor || !nav?.mediaDevices?.getUserMedia) {
    onError('This browser cannot listen for the sound handshake. Use the 4-digit code.');
    return { stop: () => {} };
  }
  let stream: MediaStream;
  try {
    // Raw microphone: echo cancellation and noise suppression would filter out near-ultrasound.
    stream = await nav.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  } catch {
    onError('Microphone blocked. Allow it, or use the 4-digit code.');
    return { stop: () => {} };
  }
  const ctx = new Ctor();
  await ctx.resume();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 8192;
  ctx.createMediaStreamSource(stream).connect(analyser);

  const rate = ctx.sampleRate;
  const ring = new Float32Array(Math.round((CHIRP_DURATION_S + 1.2) * rate));
  let filled = 0;
  const win = new Float32Array(analyser.fftSize);
  let lastT = ctx.currentTime;
  let lastDecode = 0;
  let done = false;

  const stop = () => {
    if (done) return;
    done = true;
    clearInterval(timer); clearTimeout(killer);
    stream.getTracks().forEach((t) => t.stop());
    void ctx.close();
  };

  const poll = () => {
    if (done) return;
    analyser.getFloatTimeDomainData(win);
    // Only the samples that arrived since the last poll (the window overlaps when polled fast).
    const now = ctx.currentTime;
    const fresh = Math.min(win.length, Math.max(0, Math.round((now - lastT) * rate)));
    lastT = now;
    if (fresh > 0) {
      ring.copyWithin(0, fresh);
      ring.set(win.subarray(win.length - fresh), ring.length - fresh);
      filled = Math.min(ring.length, filled + fresh);
    }
    if (filled >= rate * CHIRP_DURATION_S && now - lastDecode > 0.5) {
      lastDecode = now;
      const code = decodeChirp(ring.subarray(ring.length - filled), rate);
      if (code) { stop(); onCode(code); }
    }
  };
  const timer = setInterval(poll, 100);
  const killer = setTimeout(() => { if (!done) { stop(); onError('Did not hear the worker. Move closer, or use the 4-digit code.'); } }, timeoutMs);
  return { stop };
}
