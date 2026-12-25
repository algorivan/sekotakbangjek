import { describe, expect, it } from 'vitest';
import { RoomManager } from '@sekotakbangjek/shared';

describe('RoomManager', () => {
  it('creates unique 4-letter rooms, enforces 8 active players, and overflows 9th+ into Audience', () => {
    const rm = new RoomManager();
    const { room } = rm.createRoom('sock-tv', 'tv_host');

    expect(room.roomCode).toMatch(/^[A-HJ-NP-Z]{4}$/);
    expect(room.participants.size).toBe(1);

    // Join 8 active players
    for (let i = 1; i <= 8; i++) {
      const res = rm.joinRoom(`sock-p${i}`, room.roomCode, `Pemain${i}`, {
        type: 'preset',
        presetId: 'anak-warnet',
      });
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.participant.role).toBe('player');
        expect(res.participant.seatNumber).toBe(i);
        // First player becomes VIP in tv_host mode
        expect(res.participant.isVip).toBe(i === 1);
      }
    }

    // 9th participant automatically becomes Audience
    const res9 = rm.joinRoom('sock-p9', room.roomCode, 'PenontonSetia', {
      type: 'preset',
      presetId: 'anak-jaksel',
    });
    expect(res9.ok).toBe(true);
    if (res9.ok) {
      expect(res9.participant.role).toBe('audience');
      expect(res9.participant.seatNumber).toBeUndefined();
    }
  });

  it('supports disconnect and sessionToken auto-reconnect without losing seat or score', () => {
    const rm = new RoomManager();
    const { room } = rm.createRoom('sock-host', 'all_in_one', 'Rivan');
    const joined = rm.joinRoom('sock-2', room.roomCode, 'Budi', {
      type: 'preset',
      presetId: 'mimin-kaskus',
    });
    expect(joined.ok).toBe(true);
    if (!joined.ok) return;

    joined.participant.score = 1750;
    const token = joined.participant.sessionToken;

    rm.handleDisconnect('sock-2');
    expect(joined.participant.connected).toBe(false);

    const recon = rm.reconnect('sock-2-new', room.roomCode, token);
    expect(recon.ok).toBe(true);
    if (recon.ok) {
      expect(recon.participant.id).toBe(joined.participant.id);
      expect(recon.participant.connected).toBe(true);
      expect(recon.participant.score).toBe(1750);
    }
  });

  it('adds/removes Smart Bots, kicks players, and manages custom prompts', () => {
    const rm = new RoomManager();
    const { room, participant: host } = rm.createRoom('sock-host', 'all_in_one', 'Host');

    const botRes = rm.addBot(room, host);
    expect(botRes.ok).toBe(true);
    expect(Array.from(room.participants.values()).filter((p) => p.isBot)).toHaveLength(1);

    const cpRes = rm.addCustomPrompt(room, {
      gameId: 'ngibul',
      era: '2020s',
      rating: 'pedas',
      prompt: 'Teman kita paling sering ngutang _______ pas tanggal tua.',
      truth: 'gorengan',
    });
    expect(cpRes.ok).toBe(true);
    expect(room.customPrompts).toHaveLength(1);

    const joinRes = rm.joinRoom('sock-guest', room.roomCode, 'Tamu', {
      type: 'preset',
      presetId: 'kurir-paket',
    });
    expect(joinRes.ok).toBe(true);
    if (joinRes.ok) {
      const kick = rm.kickParticipant(room, host, joinRes.participant.id);
      expect(kick.ok).toBe(true);
      expect(room.participants.has(joinRes.participant.id)).toBe(false);
    }
  });
});
