import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const AUDIO_DIR = path.join(ROOT, 'client', 'public', 'audio');
const MC_DIR = path.join(AUDIO_DIR, 'mc');

// Liam - Energetic, Social Media Creator (great expressive delivery for Bang Jek)
const BANG_JEK_VOICE_ID = 'TX3LPaxmHKxFdv7VOQHJ';

const MC_SCRIPTS: Array<{ id: string; text: string }> = [
  {
    id: 'mc-welcome',
    text: 'Wih, selamat datang di Sekotak Bang Jek! Duduk manis, siapin jempol, jangan sampai kalah sama bot warnet!',
  },
  {
    id: 'mc-lobby',
    text: 'Billing udah jalan nih, guys! Yang belum masuk cepetan scan QR-nya, jangan cuma numpang Wi-Fi!',
  },
  {
    id: 'mc-bacotan',
    text: 'Masuk ke Bacotan! Tulis jawaban paling pedas dan bikin ngakak, jangan garing biar gak di-roasting satu ruangan!',
  },
  {
    id: 'mc-ngibul',
    text: 'Saatnya Ngibul! Karang hoaks paling meyakinkan buat nipu teman lo sendiri, tapi awas ketahuan fakta aslinya!',
  },
  {
    id: 'mc-linimasa',
    text: 'Tes ingatan di Linimasa! Geser tahun tren dua ribu sampai dua ribu dua puluh enam, ketahuan deh siapa yang sepuh beneran!',
  },
  {
    id: 'mc-sapu-bersih',
    text: 'Gokil! Sapu bersih seratus persen! Lawannya langsung kena mental, gak dikasih napas!',
  },
  {
    id: 'mc-podium',
    text: 'Resmi! Ini dia juara tongkrongan malam ini! Yang kalah wajib traktir es teh manis satu ruangan!',
  },
];

async function saveStreamToFile(stream: unknown, destPath: string): Promise<void> {
  if (stream && typeof (stream as ReadableStream).getReader === 'function') {
    const nodeStream = Readable.fromWeb(stream as import('node:stream/web').ReadableStream);
    await pipeline(nodeStream, fs.createWriteStream(destPath));
    return;
  }
  if (stream && typeof (stream as NodeJS.ReadableStream).pipe === 'function') {
    await pipeline(stream as NodeJS.ReadableStream, fs.createWriteStream(destPath));
    return;
  }
  throw new Error('Unsupported audio stream returned by ElevenLabs SDK');
}

async function main() {
  if (!process.env.ELEVENLABS_API_KEY) {
    throw new Error('ELEVENLABS_API_KEY is missing. Load .env before running this script.');
  }

  fs.mkdirSync(AUDIO_DIR, { recursive: true });
  fs.mkdirSync(MC_DIR, { recursive: true });

  const client = new ElevenLabsClient({ apiKey: process.env.ELEVENLABS_API_KEY });

  // 1. Generate Main Screen BGM (Indonesian Y2K Game Show x Gamelan x Koplo groove)
  const bgmPath = path.join(AUDIO_DIR, 'bgm-warnet-indo.mp3');
  console.log('[elevenlabs] Generating Indonesian Main Screen BGM...');
  try {
    const musicStream = await client.music.compose({
      prompt:
        'Upbeat playful Indonesian TV game show instrumental loop, cheerful Javanese gamelan metallophone melody blended with bouncy dangdut koplo kendang percussion, warm retro Y2K arcade synth bassline, 118 BPM, no vocals, seamless party lobby vibe',
      musicLengthMs: 30000,
      modelId: 'music_v2_5',
    });
    await saveStreamToFile(musicStream, bgmPath);
    console.log(`[elevenlabs] Saved BGM via music.compose -> ${bgmPath}`);
  } catch (err) {
    console.warn(
      '[elevenlabs] music.compose unavailable on current plan, falling back to textToSoundEffects loop:',
      err instanceof Error ? err.message : err
    );
    const sfxStream = await client.textToSoundEffects.convert({
      text: 'Upbeat playful Indonesian gamelan and funky kendang percussion retro arcade game lobby music loop, cheerful xylophone and synth bass, no vocals',
      durationSeconds: 22,
      loop: true,
      modelId: 'eleven_text_to_sound_v3',
    });
    await saveStreamToFile(sfxStream, bgmPath);
    console.log(`[elevenlabs] Saved looping BGM via textToSoundEffects -> ${bgmPath}`);
  }

  // 2. Generate Bang Jek Slang MC Voice Lines
  for (const line of MC_SCRIPTS) {
    const outPath = path.join(MC_DIR, `${line.id}.mp3`);
    console.log(`[elevenlabs] Generating MC line: ${line.id}...`);
    const ttsStream = await client.textToSpeech.convert(BANG_JEK_VOICE_ID, {
      text: line.text,
      modelId: 'eleven_v4',
      voiceSettings: {
        stability: 0.42,
        similarityBoost: 0.78,
        style: 0.55,
      },
    });
    await saveStreamToFile(ttsStream, outPath);
    console.log(`[elevenlabs] Saved ${outPath}`);
  }

  console.log('[elevenlabs] All Indonesian BGM & Bang Jek MC voice lines generated!');
}

main().catch((err) => {
  console.error('[elevenlabs] Generation failed:', err);
  process.exit(1);
});
