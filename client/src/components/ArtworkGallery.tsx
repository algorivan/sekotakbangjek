import { useState } from 'react';
import type { PodiumArtworkItem } from '@sekotakbangjek/shared';
import { AvatarDisplay } from './AvatarDisplay';
import { downloadArtworkCardPng, downloadGalleryCollagePng } from '../utils/artworkExport';

interface ArtworkGalleryProps {
  items: PodiumArtworkItem[];
  roomCode: string;
}

export function ArtworkGallery({ items, roomCode }: ArtworkGalleryProps) {
  const [filter, setFilter] = useState<'all' | 'winners'>('all');
  const [lightboxItem, setLightboxItem] = useState<PodiumArtworkItem | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  if (items.length === 0) return null;

  const winners = items.filter((item) => item.isWinner || item.isSapuBersih);
  const visible = filter === 'winners' && winners.length > 0 ? winners : items;

  const handleDownloadOne = async (item: PodiumArtworkItem) => {
    setDownloadingId(item.id);
    try {
      await downloadArtworkCardPng(item, roomCode);
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDownloadCollage = async () => {
    setDownloadingId('collage');
    try {
      await downloadGalleryCollagePng(items, roomCode);
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <section className="win-window">
      <div className="win-titlebar teal">
        <span>GALERI MAHAKARYA CORETAN ({items.length} KARYA)</span>
        <span>SIAP SHARE KE GRUP WA!</span>
      </div>

      <div className="win-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`seg-btn ${filter === 'all' ? 'active' : ''}`}
              onClick={() => setFilter('all')}
            >
              Semua Karya ({items.length})
            </button>
            <button
              type="button"
              className={`seg-btn ${filter === 'winners' ? 'active' : ''}`}
              onClick={() => setFilter('winners')}
              disabled={winners.length === 0}
            >
              Pemenang Duel ({winners.length})
            </button>
          </div>

          <button
            id="btn-download-collage"
            type="button"
            className="btn btn-amber btn-sm"
            disabled={downloadingId === 'collage'}
            onClick={handleDownloadCollage}
          >
            {downloadingId === 'collage'
              ? 'MERENDER KOLASE...'
              : 'DOWNLOAD KOLASE JUARA (PNG)'}
          </button>
        </div>

        <div className="gallery-grid">
          {visible.map((item) => (
            <article key={item.id} className="gallery-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
                <span className="tag-chip">R{item.round} • {item.category}</span>
                {item.isSapuBersih ? (
                  <span className="tag-chip pedas">SAPU BERSIH!</span>
                ) : item.isWinner ? (
                  <span className="tag-chip vip">JUARA</span>
                ) : null}
              </div>

              <button
                type="button"
                className="gallery-thumb-btn"
                onClick={() => setLightboxItem(item)}
                title="Klik untuk memperbesar karya"
              >
                <img src={item.imageDataUrl} alt={item.title} className="artwork-duel-img" />
              </button>

              <div>
                <div className="gallery-card-title">&ldquo;{item.title}&rdquo;</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', fontWeight: 600 }}>
                  Tema: {item.promptText}
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  borderTop: '2px dashed var(--ink-dark)',
                  paddingTop: 8,
                  marginTop: 'auto',
                }}
              >
                <AvatarDisplay avatar={item.authorAvatar} size={30} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 800, fontSize: '0.86rem' }}>{item.authorName}</div>
                  <div
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: '0.74rem',
                      color: 'var(--accent-vermilion)',
                      fontWeight: 700,
                    }}
                  >
                    +{item.pointsEarned} pts • {item.votes} vote
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-blue btn-sm"
                  style={{ marginLeft: 'auto' }}
                  disabled={downloadingId === item.id}
                  onClick={() => handleDownloadOne(item)}
                >
                  {downloadingId === item.id ? '...' : 'PNG'}
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>

      {/* Lightbox Modal */}
      {lightboxItem && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Detail karya ${lightboxItem.title}`}
          onClick={() => setLightboxItem(null)}
        >
          <div
            className="win-window modal-card"
            style={{ maxWidth: 640 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="win-titlebar">
              <span>
                R{lightboxItem.round} // KARYA {lightboxItem.authorName.toUpperCase()}
              </span>
              <button
                type="button"
                className="btn btn-chrome btn-sm"
                onClick={() => setLightboxItem(null)}
              >
                TUTUP
              </button>
            </div>
            <div className="win-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ fontWeight: 700, color: 'var(--ink-muted)' }}>
                Tema: {lightboxItem.promptText}
              </div>
              <div className="artwork-frame">
                <img
                  src={lightboxItem.imageDataUrl}
                  alt={lightboxItem.title}
                  className="artwork-duel-img"
                />
              </div>
              <div
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: '1.35rem',
                  fontWeight: 800,
                  textAlign: 'center',
                }}
              >
                &ldquo;{lightboxItem.title}&rdquo;
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <AvatarDisplay avatar={lightboxItem.authorAvatar} size={36} />
                  <div>
                    <strong>{lightboxItem.authorName}</strong>
                    <div style={{ fontSize: '0.8rem', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                      +{lightboxItem.pointsEarned} pts • {lightboxItem.votes} vote
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-amber"
                  disabled={downloadingId === lightboxItem.id}
                  onClick={() => handleDownloadOne(lightboxItem)}
                >
                  {downloadingId === lightboxItem.id ? 'MERENDER...' : 'DOWNLOAD POSTER PNG'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
