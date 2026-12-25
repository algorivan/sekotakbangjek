import { useState } from 'react';
import type { ContentRating, CustomPrompt, EraTag } from '@sekotakbangjek/shared';

interface CustomPromptModalProps {
  prompts: CustomPrompt[];
  canDelete: boolean;
  onAdd: (
    payload: {
      gameId: 'bacotan' | 'ngibul' | 'coretan';
      era: EraTag;
      rating: ContentRating;
      prompt: string;
      truth?: string;
      contextNote?: string;
    },
    cb: (err?: string) => void
  ) => void;
  onRemove: (promptId: string) => void;
  onImport: (prompts: Array<Omit<CustomPrompt, 'id'>>, cb: (msg: string) => void) => void;
  onClose: () => void;
}

export function CustomPromptModal({
  prompts,
  canDelete,
  onAdd,
  onRemove,
  onImport,
  onClose,
}: CustomPromptModalProps) {
  const [gameId, setGameId] = useState<'bacotan' | 'ngibul' | 'coretan'>('bacotan');
  const [era, setEra] = useState<EraTag>('2020s');
  const [rating, setRating] = useState<ContentRating>('pedas');
  const [prompt, setPrompt] = useState('');
  const [truth, setTruth] = useState('');
  const [contextNote, setContextNote] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    onAdd(
      {
        gameId,
        era,
        rating,
        prompt,
        truth: gameId === 'ngibul' ? truth : undefined,
        contextNote: gameId === 'ngibul' ? contextNote : undefined,
      },
      (err) => {
        if (err) {
          setStatusMsg(`Gagal: ${err}`);
        } else {
          setPrompt('');
          setTruth('');
          setContextNote('');
          setStatusMsg('Soal custom masuk ke bank soal room!');
        }
      }
    );
  };

  const handleExport = () => {
    const clean = prompts.map(({ id: _id, ...rest }) => rest);
    const blob = new Blob([JSON.stringify(clean, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sekotakbangjek-custom-prompts.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!Array.isArray(parsed)) throw new Error('Format JSON harus array.');
        onImport(parsed, (msg) => setStatusMsg(msg));
      } catch (err) {
        setStatusMsg(err instanceof Error ? err.message : 'File JSON tidak valid.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Custom Prompt Builder">
      <div className="win-window modal-card">
        <div className="win-titlebar">
          <span>CUSTOM PROMPT BUILDER ({prompts.length}/40)</span>
          <button type="button" className="btn btn-chrome btn-sm" onClick={onClose}>
            TUTUP
          </button>
        </div>

        <div className="win-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
              <div>
                <label className="field-label" htmlFor="cp-game">Game</label>
                <select
                  id="cp-game"
                  className="select-y2k"
                  value={gameId}
                  onChange={(e) => setGameId(e.target.value as 'bacotan' | 'ngibul' | 'coretan')}
                >
                  <option value="bacotan">BACOTAN</option>
                  <option value="ngibul">NGIBUL</option>
                  <option value="coretan">CORETAN (GAMBAR)</option>
                </select>
              </div>
              <div>
                <label className="field-label" htmlFor="cp-era">Era</label>
                <select
                  id="cp-era"
                  className="select-y2k"
                  value={era}
                  onChange={(e) => setEra(e.target.value as EraTag)}
                >
                  <option value="2000s">2000–2009</option>
                  <option value="2010s">2010–2019</option>
                  <option value="2020s">2020–2026</option>
                </select>
              </div>
              <div>
                <label className="field-label" htmlFor="cp-rating">Rating</label>
                <select
                  id="cp-rating"
                  className="select-y2k"
                  value={rating}
                  onChange={(e) => setRating(e.target.value as ContentRating)}
                >
                  <option value="pedas">Mode Pedas</option>
                  <option value="aman">Mode Aman</option>
                </select>
              </div>
            </div>

            <div>
              <label className="field-label" htmlFor="cp-prompt">
                {gameId === 'bacotan'
                  ? 'Pertanyaan / Roasting BACOTAN'
                  : gameId === 'coretan'
                    ? 'Tema Gambar CORETAN (karakter / benda kocak)'
                    : 'Kalimat Fakta NGIBUL (pakai _______ untuk bagian kosong)'}
              </label>
              <textarea
                id="cp-prompt"
                className="textarea-y2k"
                rows={2}
                maxLength={180}
                placeholder={
                  gameId === 'bacotan'
                    ? 'Contoh: Alasan paling bohong anak kantor pas telat masuk hari Senin'
                    : gameId === 'coretan'
                      ? 'Contoh: Wujud Khodam si Budi pas lagi tanggal tua'
                      : 'Contoh: Di tongkrongan kita, si Budi paling sering pesan _______ pas lagi bokek.'
                }
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                required
              />
            </div>

            {gameId === 'ngibul' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div>
                  <label className="field-label" htmlFor="cp-truth">Jawaban Fakta Asli</label>
                  <input
                    id="cp-truth"
                    className="input-y2k"
                    maxLength={80}
                    placeholder="Contoh: es teh tawar"
                    value={truth}
                    onChange={(e) => setTruth(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor="cp-note">Catatan Reveal (opsional)</label>
                  <input
                    id="cp-note"
                    className="input-y2k"
                    maxLength={140}
                    placeholder="Info lucu saat jawaban dibuka"
                    value={contextNote}
                    onChange={(e) => setContextNote(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <button type="submit" className="btn btn-primary btn-sm">
                + Tambah Soal Custom
              </button>
              <button
                type="button"
                className="btn btn-chrome btn-sm"
                onClick={handleExport}
                disabled={prompts.length === 0}
              >
                Export JSON
              </button>
              <label className="btn btn-paper btn-sm" style={{ cursor: 'pointer' }}>
                Import JSON
                <input
                  type="file"
                  accept="application/json"
                  onChange={handleFileImport}
                  style={{ display: 'none' }}
                />
              </label>
            </div>
          </form>

          {statusMsg && (
            <div className="paper-note" style={{ fontWeight: 700, fontSize: '0.88rem' }}>
              {statusMsg}
            </div>
          )}

          {prompts.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="field-label">Daftar Soal Custom Room Ini</div>
              {prompts.map((item) => (
                <div
                  key={item.id}
                  className="paper-note"
                  style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center' }}
                >
                  <div>
                    <div style={{ display: 'flex', gap: 6, marginBottom: 4 }}>
                      <span className="tag-chip">{item.gameId}</span>
                      <span className="tag-chip">{item.era}</span>
                      <span className={`tag-chip ${item.rating}`}>{item.rating}</span>
                    </div>
                    <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{item.prompt}</div>
                    {item.truth && (
                      <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                        Fakta: <strong>{item.truth}</strong>
                      </div>
                    )}
                  </div>
                  {canDelete && (
                    <button
                      type="button"
                      className="btn btn-chrome btn-sm"
                      onClick={() => onRemove(item.id)}
                    >
                      Hapus
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
