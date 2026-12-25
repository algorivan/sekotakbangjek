export type GameCueId =
  | 'join'
  | 'intro'
  | 'tick'
  | 'buzzer'
  | 'reveal'
  | 'ding'
  | 'fail'
  | 'hoaxTrap'
  | 'sapuBersih'
  | 'victory'
  | 'sticker_hoaks'
  | 'sticker_valid'
  | 'sticker_alay'
  | 'sticker_wkwk'
  | 'sticker_redflag'
  | 'sticker_gas';

export interface MyInstantsSound {
  id: string;
  label: string;
  myinstantsFile: string;
  sourcePage: string;
  inSoundboard: boolean;
  category: 'meme' | 'reaksi' | 'sfx' | 'viral';
  color: string;
}

/**
 * Curated Indonesian sound library sourced from https://www.myinstants.com/id/index/id/
 * Served via /api/sfx/:id caching proxy (with direct fallback & Web Audio API retro fallback).
 */
export const MYINSTANTS_SOUNDS: MyInstantsSound[] = [
  {
    id: 'cihuy',
    label: 'Cihuy!',
    myinstantsFile: 'cihuy.mp3',
    sourcePage: 'https://www.myinstants.com/id/index/id/',
    inSoundboard: true,
    category: 'reaksi',
    color: '#8ac926',
  },
  {
    id: 'prikitiw',
    label: 'Prikitiw!',
    myinstantsFile: 'prikitiw.mp3',
    sourcePage: 'https://www.myinstants.com/id/index/id/',
    inSoundboard: true,
    category: 'meme',
    color: '#ffb703',
  },
  {
    id: 'pembohong',
    label: 'Pembohong Kau!',
    myinstantsFile: 'patrick-pembohong-kau-pembohong.mp3',
    sourcePage: 'https://www.myinstants.com/id/index/id/',
    inSoundboard: true,
    category: 'meme',
    color: '#e63946',
  },
  {
    id: 'just-prank',
    label: 'Just Prank Kok Marah',
    myinstantsFile: 'just-prank-kok-marah.mp3',
    sourcePage: 'https://www.myinstants.com/id/index/id/',
    inSoundboard: true,
    category: 'viral',
    color: '#f77f00',
  },
  {
    id: 'vine-boom',
    label: 'Vine Boom',
    myinstantsFile: 'vine-boom.mp3',
    sourcePage: 'https://www.myinstants.com/id/index/id/',
    inSoundboard: true,
    category: 'sfx',
    color: '#0077b6',
  },
  {
    id: 'kucing-ketawa',
    label: 'Kucing Ketawa',
    myinstantsFile: 'kucing-ketawa.mp3',
    sourcePage: 'https://www.myinstants.com/id/index/id/',
    inSoundboard: true,
    category: 'reaksi',
    color: '#ffb703',
  },
  {
    id: 'ngakak',
    label: 'Ngakak Pol',
    myinstantsFile: 'ngakak-laugh-annoying.mp3',
    sourcePage: 'https://www.myinstants.com/id/index/id/',
    inSoundboard: true,
    category: 'reaksi',
    color: '#fb8500',
  },
  {
    id: 'gila-kamu',
    label: 'Gila Kamu!',
    myinstantsFile: 'gila-kamu.mp3',
    sourcePage: 'https://www.myinstants.com/id/index/id/',
    inSoundboard: true,
    category: 'meme',
    color: '#d62828',
  },
  {
    id: 'grup-apa-ini',
    label: 'Grup Apa Ini?!',
    myinstantsFile: 'grup-apa-ini.mp3',
    sourcePage: 'https://www.myinstants.com/id/index/id/',
    inSoundboard: true,
    category: 'viral',
    color: '#023e8a',
  },
  {
    id: 'tamatlah-sudah',
    label: 'Tamatlah Sudah',
    myinstantsFile: 'tamatlah-sudah.mp3',
    sourcePage: 'https://www.myinstants.com/id/index/id/',
    inSoundboard: true,
    category: 'meme',
    color: '#9b2226',
  },
  {
    id: 'basuri-stecu',
    label: 'Basuri Stecu',
    myinstantsFile: 'basuri-stecu.mp3',
    sourcePage: 'https://www.myinstants.com/id/index/id/',
    inSoundboard: true,
    category: 'viral',
    color: '#2a9d8f',
  },
  {
    id: 'berisik',
    label: 'BERISIK!',
    myinstantsFile: 'berisik.mp3',
    sourcePage: 'https://www.myinstants.com/id/index/id/',
    inSoundboard: true,
    category: 'reaksi',
    color: '#e76f51',
  },
  {
    id: 'gak-respect',
    label: 'Gak Respect Wo!',
    myinstantsFile: 'wo-itu-gak-respect-banget-wo.mp3',
    sourcePage: 'https://www.myinstants.com/id/index/id/',
    inSoundboard: true,
    category: 'viral',
    color: '#d90429',
  },
  {
    id: 'bruh',
    label: 'BRUH',
    myinstantsFile: 'movie_1.mp3',
    sourcePage: 'https://www.myinstants.com/id/index/id/',
    inSoundboard: true,
    category: 'sfx',
    color: '#457b9d',
  },
  {
    id: 'huh-cat',
    label: 'HUH?!',
    myinstantsFile: 'huh-cat-meme.mp3',
    sourcePage: 'https://www.myinstants.com/id/index/id/',
    inSoundboard: true,
    category: 'reaksi',
    color: '#f4a261',
  },
  {
    id: 'anime-wow',
    label: 'Anime Wow',
    myinstantsFile: 'anime-wow-sound-effect.mp3',
    sourcePage: 'https://www.myinstants.com/id/index/id/',
    inSoundboard: true,
    category: 'reaksi',
    color: '#52b788',
  },
  // Dedicated game SFX cues from MyInstants Indonesia
  {
    id: 'among-us-reveal',
    label: 'Role Reveal',
    myinstantsFile: 'among-us-role-reveal-sound.mp3',
    sourcePage: 'https://www.myinstants.com/id/index/id/',
    inSoundboard: false,
    category: 'sfx',
    color: '#1d3557',
  },
  {
    id: 'ding',
    label: 'Ding Benar',
    myinstantsFile: 'ding-sound-effect_2.mp3',
    sourcePage: 'https://www.myinstants.com/id/index/id/',
    inSoundboard: false,
    category: 'sfx',
    color: '#2a9d8f',
  },
  {
    id: 'spongebob-fail',
    label: 'Fail',
    myinstantsFile: 'spongebob-fail.mp3',
    sourcePage: 'https://www.myinstants.com/id/index/id/',
    inSoundboard: false,
    category: 'sfx',
    color: '#e63946',
  },
  {
    id: 'capcut-boom',
    label: 'Explosion',
    myinstantsFile: 'capcut-explosion-sound.mp3',
    sourcePage: 'https://www.myinstants.com/id/index/id/',
    inSoundboard: false,
    category: 'sfx',
    color: '#f77f00',
  },
  {
    id: 'shocked',
    label: 'Shocked',
    myinstantsFile: 'shocked-sound-effect.mp3',
    sourcePage: 'https://www.myinstants.com/id/index/id/',
    inSoundboard: false,
    category: 'sfx',
    color: '#e76f51',
  },
];

export const CUE_TO_MYINSTANTS_ID: Partial<Record<GameCueId, string>> = {
  join: 'cihuy',
  intro: 'among-us-reveal',
  buzzer: 'tamatlah-sudah',
  reveal: 'vine-boom',
  ding: 'ding',
  fail: 'spongebob-fail',
  hoaxTrap: 'just-prank',
  sapuBersih: 'prikitiw',
  victory: 'basuri-stecu',
  sticker_hoaks: 'pembohong',
  sticker_valid: 'anime-wow',
  sticker_alay: 'huh-cat',
  sticker_wkwk: 'kucing-ketawa',
  sticker_redflag: 'gila-kamu',
  sticker_gas: 'cihuy',
};

export function getMyInstantsSound(id: string): MyInstantsSound | undefined {
  return MYINSTANTS_SOUNDS.find((s) => s.id === id);
}
