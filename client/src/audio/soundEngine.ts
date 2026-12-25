import { CUE_TO_MYINSTANTS_ID, getMyInstantsSound, type GameCueId } from '@sekotakbangjek/shared';
import { getApiBaseUrl, isStaticP2PMode } from '../socket';

export type McLineId =
  | 'mc-welcome'
  | 'mc-lobby'
  | 'mc-bacotan'
  | 'mc-ngibul'
  | 'mc-linimasa'
  | 'mc-sapu-bersih'
  | 'mc-podium';

function resolvePublicAudioUrl(relativePath: string): string {
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${relativePath.replace(/^\/+/, '')}`;
}

/**
 * Hybrid Sound Engine:
 * 1. Main Screen & Lobby BGM: ElevenLabs Indonesian Gamelan x Koplo x Y2K Arcade loop (`bgm-warnet-indo.mp3`).
 * 2. MC Bang Jek Voice Lines: ElevenLabs Indonesian slang host (`audio/mc/*.mp3`) with auto-ducking.
 * 3. Live Meme & SFX Library: MyInstants Indonesia (`https://www.myinstants.com/id/index/id/`).
 * 4. Fallback: Zero-latency Web Audio API retro synth.
 */
class SekotakSoundEngine {
  private muted = false;
  private bgmEnabled = true;
  private bgmVolume = 0.24;
  private volume = 0.78;
  private audioCtx: AudioContext | null = null;
  private activeAudios: HTMLAudioElement[] = [];
  private bgmAudio: HTMLAudioElement | null = null;
  private activeMcAudio: HTMLAudioElement | null = null;
  private unlockBound = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopAll();
      this.pauseBgm();
    } else if (this.bgmEnabled) {
      this.startBgm();
    }
  }

  public isBgmEnabled(): boolean {
    return this.bgmEnabled;
  }

  public setBgmEnabled(enabled: boolean): void {
    this.bgmEnabled = enabled;
    if (!enabled) {
      this.pauseBgm();
    } else if (!this.muted) {
      this.startBgm();
    }
  }

  public startBgm(): void {
    if (this.muted || !this.bgmEnabled || typeof window === 'undefined') return;
    if (!this.bgmAudio) {
      const audio = new Audio(resolvePublicAudioUrl('audio/bgm-warnet-indo.mp3'));
      audio.loop = true;
      audio.volume = this.bgmVolume;
      this.bgmAudio = audio;
    }

    if (this.bgmAudio.paused) {
      this.bgmAudio.volume = this.activeMcAudio ? 0.08 : this.bgmVolume;
      this.bgmAudio.play().catch(() => {
        // Browser autoplay blocked until first user gesture; unlock automatically on next click/tap
        if (!this.unlockBound) {
          this.unlockBound = true;
          const unlock = () => {
            window.removeEventListener('pointerdown', unlock);
            window.removeEventListener('keydown', unlock);
            this.unlockBound = false;
            if (!this.muted && this.bgmEnabled) {
              this.bgmAudio?.play().catch(() => {});
            }
          };
          window.addEventListener('pointerdown', unlock, { once: true });
          window.addEventListener('keydown', unlock, { once: true });
        }
      });
    }
  }

  public pauseBgm(): void {
    if (this.bgmAudio && !this.bgmAudio.paused) {
      this.bgmAudio.pause();
    }
  }

  public playMcLine(lineId: McLineId): void {
    if (this.muted || typeof window === 'undefined') return;
    if (this.activeMcAudio) {
      try {
        this.activeMcAudio.pause();
        this.activeMcAudio.currentTime = 0;
      } catch {
        // ignore
      }
      this.activeMcAudio = null;
    }

    const audio = new Audio(resolvePublicAudioUrl(`audio/mc/${lineId}.mp3`));
    audio.volume = 0.92;
    this.activeMcAudio = audio;

    // Duck BGM smoothly while Bang Jek speaks
    if (this.bgmAudio) {
      this.bgmAudio.volume = 0.08;
    }

    const restore = () => {
      if (this.activeMcAudio === audio) {
        this.activeMcAudio = null;
      }
      if (this.bgmAudio && !this.muted && this.bgmEnabled) {
        this.bgmAudio.volume = this.bgmVolume;
      }
    };

    audio.addEventListener('ended', restore);
    audio.addEventListener('error', restore);
    audio.play().catch(restore);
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
    if (this.activeMcAudio) {
      try {
        this.activeMcAudio.pause();
      } catch {
        // ignore
      }
      this.activeMcAudio = null;
    }
  }

  private getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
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
      : `${getApiBaseUrl()}/api/sfx/${encodeURIComponent(sound.id)}`;

    const audio = new Audio(audioUrl);
    audio.volume = this.volume;
    this.activeAudios.push(audio);

    const cleanup = () => {
      this.activeAudios = this.activeAudios.filter((a) => a !== audio);
    };
    audio.addEventListener('ended', cleanup);
    audio.addEventListener('error', () => {
      cleanup();
      this.playSynthFallback(fallbackCue ?? 'ding');
    });

    audio.play().catch(() => {
      cleanup();
      this.playSynthFallback(fallbackCue ?? 'ding');
    });
  }

  public playCue(cue: GameCueId): void {
    if (this.muted || typeof window === 'undefined') return;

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
