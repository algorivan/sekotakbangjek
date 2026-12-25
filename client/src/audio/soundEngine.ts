import { CUE_TO_MYINSTANTS_ID, getMyInstantsSound, type GameCueId } from '@sekotakbangjek/shared';
import { isStaticP2PMode } from '../socket';

/**
 * Hybrid Sound Engine:
 * 1. Primary: Real Indonesian meme & SFX library sourced from https://www.myinstants.com/id/index/id/
 *    - On GitHub Pages (static mode): plays directly from https://www.myinstants.com/media/sounds/<file>
 *    - On local Node server: uses /api/sfx/:id caching proxy
 * 2. Fallback: Zero-latency synthesized Web Audio API retro SFX if offline or autoplay blocked.
 */
class SekotakSoundEngine {
  private muted = false;
  private volume = 0.72;
  private audioCtx: AudioContext | null = null;
  private activeAudios: HTMLAudioElement[] = [];

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopAll();
    }
  }

  public stopAll(): void {
    for (const a of this.activeAudios) {
      try {
        a.pause();
        a.currentTime = 0;
      } catch {
        // ignore
      }
    }
    this.activeAudios = [];
  }

  private getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) this.audioCtx = new Ctx();
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  public playMyInstantsById(soundId: string, fallbackCue?: GameCueId): void {
    if (this.muted || typeof window === 'undefined') return;
    const sound = getMyInstantsSound(soundId);
    if (!sound) {
      if (fallbackCue) this.playSynthFallback(fallbackCue);
      return;
    }

    // Keep at most 3 overlapping clips so room audio never clips badly
    if (this.activeAudios.length >= 3) {
      const oldest = this.activeAudios.shift();
      try {
        oldest?.pause();
      } catch {
        // ignore
      }
    }

    const audioUrl = isStaticP2PMode()
      ? `https://www.myinstants.com/media/sounds/${encodeURIComponent(sound.myinstantsFile)}`
      : `/api/sfx/${encodeURIComponent(sound.id)}`;

    const audio = new Audio(audioUrl);
    audio.volume = this.volume;
    this.activeAudios.push(audio);

    const cleanup = () => {
      this.activeAudios = this.activeAudios.filter((a) => a !== audio);
    };
    audio.addEventListener('ended', cleanup);
    audio.addEventListener('error', () => {
      cleanup();
      // Fallback gracefully to retro Web Audio synth if proxy/network unavailable
      this.playSynthFallback(fallbackCue ?? 'ding');
    });

    audio.play().catch(() => {
      cleanup();
      this.playSynthFallback(fallbackCue ?? 'ding');
    });
  }

  public playCue(cue: GameCueId): void {
    if (this.muted || typeof window === 'undefined') return;

    // Countdown tick uses crisp ultra-short Web Audio beep so it never overlaps voice clips
    if (cue === 'tick') {
      this.playSynthFallback('tick');
      return;
    }

    const myInstantsId = CUE_TO_MYINSTANTS_ID[cue];
    if (myInstantsId) {
      this.playMyInstantsById(myInstantsId, cue);
      return;
    }
    this.playSynthFallback(cue);
  }

  private playSynthFallback(cue: GameCueId): void {
    const ctx = this.getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const beep = (
      freq: number,
      startOffset: number,
      duration: number,
      type: OscillatorType = 'square',
      gainVal = 0.12
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(gainVal, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    switch (cue) {
      case 'tick':
        beep(880, 0, 0.06, 'square', 0.08);
        break;
      case 'join':
      case 'sticker_gas':
        beep(523.25, 0, 0.09, 'triangle', 0.14);
        beep(659.25, 0.09, 0.12, 'triangle', 0.14);
        break;
      case 'ding':
      case 'sticker_valid':
        beep(784, 0, 0.08, 'sine', 0.14);
        beep(1046.5, 0.08, 0.18, 'sine', 0.14);
        break;
      case 'buzzer':
      case 'fail':
        beep(180, 0, 0.25, 'sawtooth', 0.14);
        beep(140, 0.18, 0.3, 'sawtooth', 0.14);
        break;
      case 'sapuBersih':
      case 'victory':
        beep(523.25, 0, 0.1, 'square', 0.12);
        beep(659.25, 0.1, 0.1, 'square', 0.12);
        beep(784, 0.2, 0.1, 'square', 0.12);
        beep(1046.5, 0.3, 0.28, 'square', 0.14);
        break;
      case 'hoaxTrap':
      case 'sticker_hoaks':
        beep(440, 0, 0.1, 'sawtooth', 0.12);
        beep(311, 0.11, 0.18, 'sawtooth', 0.12);
        break;
      default:
        beep(392, 0, 0.12, 'triangle', 0.12);
        beep(523, 0.1, 0.15, 'triangle', 0.12);
        break;
    }
  }
}

export const soundEngine = new SekotakSoundEngine();
