import { useEffect, useRef, useState } from 'react';
import type { PlayerAvatar } from '@sekotakbangjek/shared';
import { PRESET_AVATARS } from '@sekotakbangjek/shared';
import { AvatarDisplay } from './AvatarDisplay';

interface AvatarCreatorProps {
  value: PlayerAvatar;
  onChange: (avatar: PlayerAvatar) => void;
}

const Y2K_COLORS = [
  '#102026',
  '#e04826',
  '#0d5c9e',
  '#f2b705',
  '#5a9e1a',
  '#0f8c7e',
  '#d6336c',
  '#8d5524',
];

export function AvatarCreator({ value, onChange }: AvatarCreatorProps) {
  const [tab, setTab] = useState<'preset' | 'draw'>(value.type === 'drawing' ? 'draw' : 'preset');
  const [color, setColor] = useState(Y2K_COLORS[0]);
  const [brushSize, setBrushSize] = useState(6);
  const [strokes, setStrokes] = useState<string[]>([]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  const exportCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    onChange({ type: 'drawing', dataUrl });
  };

  useEffect(() => {
    if (tab !== 'draw') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (value.type === 'drawing' && value.dataUrl) {
      const img = new Image();
      img.onload = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#fffdf5';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      };
      img.src = value.dataUrl;
    } else {
      ctx.fillStyle = '#fffdf5';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      // Draw a subtle friendly starter smile outline only on blank init
      ctx.strokeStyle = '#e6dec8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(100, 100, 62, 0, Math.PI * 2);
      ctx.stroke();
    }
  }, [tab]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Save snapshot for Undo
    setStrokes((prev) => [...prev.slice(-14), canvas.toDataURL('image/png')]);

    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getPoint(e);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.arc(pt.x, pt.y, brushSize / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    exportCanvas();
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    if (!canvas || strokes.length === 0) return;
    const prevSnapshot = strokes[strokes.length - 1];
    setStrokes((prev) => prev.slice(0, -1));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      exportCanvas();
    };
    img.src = prevSnapshot;
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    setStrokes((prev) => [...prev.slice(-14), canvas.toDataURL('image/png')]);
    ctx.fillStyle = '#fffdf5';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    exportCanvas();
  };

  return (
    <div>
      <div className="avatar-tabs">
        <button
          type="button"
          className={`seg-btn ${tab === 'preset' ? 'active' : ''}`}
          onClick={() => {
            setTab('preset');
            if (value.type !== 'preset') {
              onChange({ type: 'preset', presetId: PRESET_AVATARS[0].id });
            }
          }}
        >
          Preset Lokal (12)
        </button>
        <button
          type="button"
          className={`seg-btn ${tab === 'draw' ? 'active' : ''}`}
          onClick={() => setTab('draw')}
        >
          Gambar Bebas
        </button>
      </div>

      {tab === 'preset' ? (
        <div className="avatar-preset-grid">
          {PRESET_AVATARS.map((preset) => {
            const isSelected = value.type === 'preset' && value.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                className={`avatar-preset-btn ${isSelected ? 'selected' : ''}`}
                onClick={() => onChange({ type: 'preset', presetId: preset.id })}
                title={preset.tagline}
              >
                <AvatarDisplay avatar={{ type: 'preset', presetId: preset.id }} size={44} />
                <small>{preset.label}</small>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="canvas-wrap">
          <canvas
            ref={canvasRef}
            width={200}
            height={200}
            className="draw-canvas"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          />
          <div className="color-palette">
            {Y2K_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                className={`color-swatch ${color === hex ? 'active' : ''}`}
                style={{ backgroundColor: hex }}
                onClick={() => setColor(hex)}
                aria-label={`Warna ${hex}`}
              />
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' }}>
            <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-dark)' }}>
              Kuas:
              <input
                type="range"
                min={3}
                max={16}
                value={brushSize}
                onChange={(e) => setBrushSize(Number(e.target.value))}
                style={{ marginLeft: 6, width: 78, verticalAlign: 'middle' }}
              />
            </label>
            <button type="button" className="btn btn-chrome btn-sm" onClick={handleUndo} disabled={strokes.length === 0}>
              Undo
            </button>
            <button type="button" className="btn btn-paper btn-sm" onClick={handleClear}>
              Hapus
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
