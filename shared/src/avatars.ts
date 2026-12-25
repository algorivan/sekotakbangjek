export interface PresetAvatarMeta {
  id: string;
  label: string;
  tagline: string;
  bg: string;
  accent: string;
  skin: string;
  prop: string;
}

export const PRESET_AVATARS: PresetAvatarMeta[] = [
  {
    id: 'anak-warnet',
    label: 'Anak Warnet',
    tagline: 'Headset gede, billing 1 jam lagi',
    bg: '#1c5d99',
    accent: '#f5b700',
    skin: '#f2c19b',
    prop: 'headset',
  },
  {
    id: 'operator-billing',
    label: 'Op Billing',
    tagline: 'PC-04 jangan buka yang aneh-aneh',
    bg: '#264653',
    accent: '#8ac926',
    skin: '#e5ae86',
    prop: 'glasses',
  },
  {
    id: 'anak-jaksel',
    label: 'Anak Jaksel',
    tagline: 'Literally prefer es kopi susu',
    bg: '#d95d39',
    accent: '#f7ede2',
    skin: '#f4c7a4',
    prop: 'coffee',
  },
  {
    id: 'mimin-kaskus',
    label: 'Agan Kaskus',
    tagline: 'Pertamax gan, timpuk cendol',
    bg: '#0077b6',
    accent: '#ff9f1c',
    skin: '#e7b58f',
    prop: 'cap',
  },
  {
    id: 'ibu-wa-group',
    label: 'Admin Grup WA',
    tagline: 'Info valid kiriman grup sebelah',
    bg: '#9b2226',
    accent: '#ee9b00',
    skin: '#f0be99',
    prop: 'scarf',
  },
  {
    id: 'buzzer-otw',
    label: 'Buzzer Otw',
    tagline: 'Tiga hape, sepuluh akun',
    bg: '#386641',
    accent: '#f2e8cf',
    skin: '#dfaa83',
    prop: 'shades',
  },
  {
    id: 'kurir-paket',
    label: 'Kurir COD',
    tagline: 'Pakeeet! Jangan bilang gak pesen',
    bg: '#e76f51',
    accent: '#ffd166',
    skin: '#d99e73',
    prop: 'helmet',
  },
  {
    id: 'suhu-rental-ps',
    label: 'Suhu Rental PS',
    tagline: 'Stik R1-nya agak mendem dikit',
    bg: '#1d3557',
    accent: '#e63946',
    skin: '#e9b790',
    prop: 'bandana',
  },
  {
    id: 'kang-parkir-qris',
    label: 'Kang Parkir QRIS',
    tagline: 'Mundur terus... priiit!',
    bg: '#ca6702',
    accent: '#e9d8a6',
    skin: '#d6976c',
    prop: 'whistle',
  },
  {
    id: 'pawang-hujan',
    label: 'Pawang Hujan',
    tagline: 'Awan mendung langsung geser',
    bg: '#0a9396',
    accent: '#ee9b00',
    skin: '#e5b18a',
    prop: 'bowl',
  },
  {
    id: 'anak-skena',
    label: 'Anak Skena',
    tagline: 'Kaos band item, celana kargo',
    bg: '#2b2d42',
    accent: '#ef233c',
    skin: '#f2c6a0',
    prop: 'beanie',
  },
  {
    id: 'korban-pinjol',
    label: 'Sobat PayLater',
    tagline: 'Check out dulu, nangis belakangan',
    bg: '#588157',
    accent: '#ffb703',
    skin: '#ecc09c',
    prop: 'sweat',
  },
];

export interface ReactionSticker {
  id: string;
  label: string;
  tone: 'hot' | 'good' | 'funny' | 'chaos';
}

export const REACTION_STICKERS: ReactionSticker[] = [
  { id: 'hoaks', label: 'HOAKS!', tone: 'hot' },
  { id: 'valid', label: 'VALID!', tone: 'good' },
  { id: 'alay', label: 'ALAY!', tone: 'chaos' },
  { id: 'wkwk', label: 'WKWK!', tone: 'funny' },
  { id: 'redflag', label: 'RED FLAG!', tone: 'hot' },
  { id: 'gas', label: 'GAS!', tone: 'good' },
];

export const GAME_METADATA = {
  bacotan: {
    id: 'bacotan' as const,
    name: 'BACOTAN',
    tagline: 'Adu Roasting & Jawaban Tongkrongan',
    shortDesc: 'Dua pemain duel jawaban paling kocak/pedas. Yang kalah kena mental, yang sapu bersih panen poin!',
    badge: 'DUEL 1v1 + LAST LASH',
  },
  ngibul: {
    id: 'ngibul' as const,
    name: 'NGIBUL',
    tagline: 'Tebak Fakta Viral vs Hoaks Lawan',
    shortDesc: 'Berita asli Indonesia 2000–2026 disensor. Bikin bohongan meyakinkan buat nipu teman, lalu cari fakta aslinya!',
    badge: 'FAKTA NYATA + TIPU DAYA',
  },
  linimasa: {
    id: 'linimasa' as const,
    name: 'LINIMASA',
    tagline: 'Kuis Tahun Tren 2000–2026 & All-In',
    shortDesc: 'Geser slider tahun tren viral, urutkan mana yang lebih duluan, lalu pertaruhkan poinmu di babak ALL-IN!',
    badge: 'SLIDER + URUTAN + ALL-IN',
  },
  coretan: {
    id: 'coretan' as const,
    name: 'CORETAN',
    tagline: 'Adu Gambar & Karakter Tongkrongan',
    shortDesc: 'Gambar karakter atau benda absurd sesuai prompt lalu kasih judul paling kocak. Adu 1v1 dan bawa pulang poster PNG-nya!',
    badge: 'ADU GAMBAR + GALERI PNG',
  },
};
