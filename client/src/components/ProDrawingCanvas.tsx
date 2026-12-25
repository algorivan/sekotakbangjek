import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';

export type DrawingTool = 'brush' | 'eraser' | 'fill' | 'line' | 'rect' | 'circle';

export interface ProDrawingCanvasHandle {
  exportDataUrl: () => string;
  hasDrawn: () => boolean;
  resetCanvas: () => void;
}

interface ProDrawingCanvasProps {
  disabled?: boolean;
  onHasDrawnChange?: (hasDrawn: boolean) => void;
}

const CANVAS_W = 360;
const CANVAS_H = 270;
const MAX_HISTORY = 20;

const PALETTE_COLORS = [
  '#102026',
  '#ffffff',
  '#e04826',
  '#f77f00',
  '#f2b705',
  '#5a9e1a',
  '#0f8c7e',
  '#0d5c9e',
  '#5f3dc4',
  '#d6336c',
  '#ff8fab',
  '#8d5524',
  '#f2c19b',
  '#7a8a92',
];

const PAPER_BACKGROUNDS = [
  { id: 'cream', label: 'Krim', hex: '#fffdf5' },
  { id: 'sticky', label: 'Sticky', hex: '#fff4b8' },
  { id: 'sky', label: 'Langit', hex: '#dff4ff' },
  { id: 'board', label: 'Gelap', hex: '#18272e' },
];

const BRUSH_PRESETS = [
  { label: 'S', size: 3 },
  { label: 'M', size: 7 },
  { label: 'L', size: 13 },
  { label: 'XL', size: 22 },
];

function hexToRgba(hex: string): [number, number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255, 255];
}

/**
 * Fast iterative scanline flood fill with anti-aliasing color tolerance.
 */
function floodFillImageData(
  imageData: ImageData,
  startX: number,
  startY: number,
  fillRgba: [number, number, number, number],
  tolerance = 44
): boolean {
  const { width, height, data } = imageData;
  const sx = Math.max(0, Math.min(width - 1, Math.floor(startX)));
  const sy = Math.max(0, Math.min(height - 1, Math.floor(startY)));

  const startOffset = (sy * width + sx) * 4;
  const sr = data[startOffset];
  const sg = data[startOffset + 1];
  const sb = data[startOffset + 2];
  const sa = data[startOffset + 3];

  // Already filled with practically identical color
  if (
    Math.abs(sr - fillRgba[0]) <= 4 &&
    Math.abs(sg - fillRgba[1]) <= 4 &&
    Math.abs(sb - fillRgba[2]) <= 4 &&
    Math.abs(sa - fillRgba[3]) <= 4
  ) {
    return false;
  }

  const visited = new Uint8Array(width * height);
  const stack: number[] = [sx, sy];

  const matchesStart = (idx4: number) =>
    Math.abs(data[idx4] - sr) <= tolerance &&
    Math.abs(data[idx4 + 1] - sg) <= tolerance &&
    Math.abs(data[idx4 + 2] - sb) <= tolerance &&
    Math.abs(data[idx4 + 3] - sa) <= tolerance;

  while (stack.length > 0) {
    const y = stack.pop()!;
    let x = stack.pop()!;

    let rowPos = y * width + x;
    if (visited[rowPos]) continue;

    while (x > 0 && !visited[y * width + (x - 1)] && matchesStart((y * width + (x - 1)) * 4)) {
      x -= 1;
    }

    let spanAbove = false;
    let spanBelow = false;

    while (x < width) {
      rowPos = y * width + x;
      const offset = rowPos * 4;
      if (visited[rowPos] || !matchesStart(offset)) break;

      visited[rowPos] = 1;
      data[offset] = fillRgba[0];
      data[offset + 1] = fillRgba[1];
      data[offset + 2] = fillRgba[2];
      data[offset + 3] = fillRgba[3];

      if (y > 0) {
        const upPos = (y - 1) * width + x;
        const upMatch = !visited[upPos] && matchesStart(upPos * 4);
        if (!spanAbove && upMatch) {
          stack.push(x, y - 1);
          spanAbove = true;
        } else if (spanAbove && !upMatch) {
          spanAbove = false;
        }
      }

      if (y < height - 1) {
        const downPos = (y + 1) * width + x;
        const downMatch = !visited[downPos] && matchesStart(downPos * 4);
        if (!spanBelow && downMatch) {
          stack.push(x, y + 1);
          spanBelow = true;
        } else if (spanBelow && !downMatch) {
          spanBelow = false;
        }
      }

      x += 1;
    }
  }

  return true;
}

export const ProDrawingCanvas = forwardRef<ProDrawingCanvasHandle, ProDrawingCanvasProps>(
  function ProDrawingCanvas({ disabled = false, onHasDrawnChange }, ref) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const [tool, setTool] = useState<DrawingTool>('brush');
    const [color, setColor] = useState<string>(PALETTE_COLORS[0]);
    const [bgColor, setBgColor] = useState<string>(PAPER_BACKGROUNDS[0].hex);
    const [brushSize, setBrushSize] = useState<number>(7);
    const [undoCount, setUndoCount] = useState(0);
    const [redoCount, setRedoCount] = useState(0);

    const historyRef = useRef<ImageData[]>([]);
    const redoRef = useRef<ImageData[]>([]);
    const drawingRef = useRef(false);
    const hasDrawnRef = useRef(false);
    const startPtRef = useRef<{ x: number; y: number } | null>(null);
    const lastPtRef = useRef<{ x: number; y: number } | null>(null);
    const shapeBaseSnapshotRef = useRef<ImageData | null>(null);

    const markDrawn = useCallback(
      (val: boolean) => {
        if (hasDrawnRef.current !== val) {
          hasDrawnRef.current = val;
          onHasDrawnChange?.(val);
        }
      },
      [onHasDrawnChange]
    );

    const syncHistoryCounters = () => {
      setUndoCount(historyRef.current.length);
      setRedoCount(redoRef.current.length);
    };

    const pushUndoSnapshot = useCallback(() => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d', { willReadFrequently: true });
      if (!canvas || !ctx) return;
      const snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
      historyRef.current = [...historyRef.current.slice(-(MAX_HISTORY - 1)), snap];
      redoRef.current = [];
      syncHistoryCounters();
    }, []);

    const fillSolidBackground = useCallback((hex: string) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d', { willReadFrequently: true });
      if (!canvas || !ctx) return;
      ctx.fillStyle = hex;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }, []);

    // Initialize clean paper background
    useEffect(() => {
      fillSolidBackground(PAPER_BACKGROUNDS[0].hex);
      historyRef.current = [];
      redoRef.current = [];
      syncHistoryCounters();
      markDrawn(false);
    }, [fillSolidBackground, markDrawn]);

    const exportDataUrl = useCallback((): string => {
      const canvas = canvasRef.current;
      if (!canvas) return '';
      // Prefer WebP for crisp lines + tiny payload (~12–30 KB), fallback to JPEG if browser encodes PNG
      const webp = canvas.toDataURL('image/webp', 0.78);
      if (webp.startsWith('data:image/webp;base64,') && webp.length <= 115_000) {
        return webp;
      }
      const jpeg = canvas.toDataURL('image/jpeg', 0.78);
      if (jpeg.length <= 115_000) return jpeg;
      return canvas.toDataURL('image/jpeg', 0.58);
    }, []);

    const resetCanvas = useCallback(() => {
      fillSolidBackground(PAPER_BACKGROUNDS[0].hex);
      setBgColor(PAPER_BACKGROUNDS[0].hex);
      historyRef.current = [];
      redoRef.current = [];
      syncHistoryCounters();
      markDrawn(false);
    }, [fillSolidBackground, markDrawn]);

    useImperativeHandle(
      ref,
      () => ({
        exportDataUrl,
        hasDrawn: () => hasDrawnRef.current,
        resetCanvas,
      }),
      [exportDataUrl, resetCanvas]
    );

    const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current!;
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * canvas.width,
        y: ((e.clientY - rect.top) / rect.height) * canvas.height,
      };
    };

    const drawShapePreview = (
      ctx: CanvasRenderingContext2D,
      from: { x: number; y: number },
      to: { x: number; y: number }
    ) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = brushSize;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();

      if (tool === 'line') {
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
      } else if (tool === 'rect') {
        ctx.rect(from.x, from.y, to.x - from.x, to.y - from.y);
      } else if (tool === 'circle') {
        const cx = (from.x + to.x) / 2;
        const cy = (from.y + to.y) / 2;
        const rx = Math.abs(to.x - from.x) / 2;
        const ry = Math.abs(to.y - from.y) / 2;
        ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
      }
      ctx.stroke();
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (disabled) return;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d', { willReadFrequently: true });
      if (!canvas || !ctx) return;

      e.preventDefault();
      const pt = getPoint(e);

      if (tool === 'fill') {
        pushUndoSnapshot();
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const changed = floodFillImageData(imgData, pt.x, pt.y, hexToRgba(color));
        if (changed) {
          ctx.putImageData(imgData, 0, 0);
          markDrawn(true);
        } else {
          // Revert unnecessary snapshot
          historyRef.current.pop();
          syncHistoryCounters();
        }
        return;
      }

      pushUndoSnapshot();
      canvas.setPointerCapture(e.pointerId);
      drawingRef.current = true;
      startPtRef.current = pt;
      lastPtRef.current = pt;

      if (tool === 'line' || tool === 'rect' || tool === 'circle') {
        shapeBaseSnapshotRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height);
        return;
      }

      const activeColor = tool === 'eraser' ? bgColor : color;
      ctx.fillStyle = activeColor;
      ctx.strokeStyle = activeColor;
      ctx.lineWidth = tool === 'eraser' ? Math.max(10, brushSize * 1.4) : brushSize;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fill();
      markDrawn(true);
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!drawingRef.current || disabled) return;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d', { willReadFrequently: true });
      if (!canvas || !ctx) return;

      e.preventDefault();
      const pt = getPoint(e);

      if (
        (tool === 'line' || tool === 'rect' || tool === 'circle') &&
        startPtRef.current &&
        shapeBaseSnapshotRef.current
      ) {
        ctx.putImageData(shapeBaseSnapshotRef.current, 0, 0);
        drawShapePreview(ctx, startPtRef.current, pt);
        markDrawn(true);
        return;
      }

      const prev = lastPtRef.current ?? pt;
      const midX = (prev.x + pt.x) / 2;
      const midY = (prev.y + pt.y) / 2;
      const activeColor = tool === 'eraser' ? bgColor : color;

      ctx.strokeStyle = activeColor;
      ctx.lineWidth = tool === 'eraser' ? Math.max(10, brushSize * 1.4) : brushSize;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();

      lastPtRef.current = pt;
      markDrawn(true);
    };

    const handlePointerUp = () => {
      if (!drawingRef.current) return;
      drawingRef.current = false;
      startPtRef.current = null;
      lastPtRef.current = null;
      shapeBaseSnapshotRef.current = null;
    };

    const handleUndo = () => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d', { willReadFrequently: true });
      if (!canvas || !ctx || historyRef.current.length === 0) return;

      const currentSnap = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const prevSnap = historyRef.current.pop()!;
      redoRef.current = [...redoRef.current.slice(-(MAX_HISTORY - 1)), currentSnap];
      ctx.putImageData(prevSnap, 0, 0);
      syncHistoryCounters();
      if (historyRef.current.length === 0) {
        markDrawn(false);
      }
    };

    const handleRedo = () => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d', { willReadFrequently: true });
      if (!canvas || !ctx || redoRef.current.length === 0) return;

      const currentSnap = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const nextSnap = redoRef.current.pop()!;
      historyRef.current = [...historyRef.current.slice(-(MAX_HISTORY - 1)), currentSnap];
      ctx.putImageData(nextSnap, 0, 0);
      syncHistoryCounters();
      markDrawn(true);
    };

    const handleClear = () => {
      if (disabled) return;
      pushUndoSnapshot();
      fillSolidBackground(bgColor);
      markDrawn(false);
    };

    const handleChangePaper = (nextHex: string) => {
      if (disabled || nextHex === bgColor) return;
      pushUndoSnapshot();
      setBgColor(nextHex);
      fillSolidBackground(nextHex);
      if (nextHex === '#18272e' && color === '#102026') {
        setColor('#ffffff');
      } else if (nextHex !== '#18272e' && color === '#ffffff') {
        setColor('#102026');
      }
      markDrawn(true);
    };

    return (
      <div className="pro-canvas-shell">
        {/* Top Tool Bar */}
        <div className="drawing-toolbar">
          <div className="tool-group" role="group" aria-label="Alat Gambar">
            {(
              [
                { id: 'brush', label: 'Kuas' },
                { id: 'fill', label: 'Cat Tumpah' },
                { id: 'eraser', label: 'Hapus' },
                { id: 'line', label: 'Garis' },
                { id: 'rect', label: 'Kotak' },
                { id: 'circle', label: 'Bulat' },
              ] as Array<{ id: DrawingTool; label: string }>
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                disabled={disabled}
                className={`tool-btn ${tool === t.id ? 'active' : ''}`}
                onClick={() => setTool(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="tool-group" role="group" aria-label="Aksi Kanvas">
            <button
              type="button"
              className="tool-btn"
              onClick={handleUndo}
              disabled={disabled || undoCount === 0}
              title="Undo langkah terakhir"
            >
              Undo
            </button>
            <button
              type="button"
              className="tool-btn"
              onClick={handleRedo}
              disabled={disabled || redoCount === 0}
              title="Redo langkah"
            >
              Redo
            </button>
            <button
              type="button"
              className="tool-btn danger"
              onClick={handleClear}
              disabled={disabled}
              title="Bersihkan seluruh kanvas"
            >
              Bersihkan
            </button>
          </div>
        </div>

        {/* Drawing Surface */}
        <div className="pro-canvas-frame">
          <canvas
            ref={canvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            className="pro-draw-canvas"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          />
        </div>

        {/* Color Palette */}
        <div className="pro-palette-row">
          {PALETTE_COLORS.map((hex) => (
            <button
              key={hex}
              type="button"
              disabled={disabled}
              className={`color-swatch ${color === hex && tool !== 'eraser' ? 'active' : ''}`}
              style={{ backgroundColor: hex }}
              onClick={() => {
                setColor(hex);
                if (tool === 'eraser') setTool('brush');
              }}
              aria-label={`Pilih warna ${hex}`}
            />
          ))}
        </div>

        {/* Brush Size + Paper Color */}
        <div className="drawing-toolbar bottom">
          <div className="tool-group" style={{ alignItems: 'center' }}>
            <span className="tool-label">UKURAN:</span>
            {BRUSH_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                disabled={disabled}
                className={`tool-btn size-btn ${brushSize === preset.size ? 'active' : ''}`}
                onClick={() => setBrushSize(preset.size)}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="tool-group" style={{ alignItems: 'center' }}>
            <span className="tool-label">KERTAS:</span>
            {PAPER_BACKGROUNDS.map((paper) => (
              <button
                key={paper.id}
                type="button"
                disabled={disabled}
                className={`tool-btn paper-btn ${bgColor === paper.hex ? 'active' : ''}`}
                onClick={() => handleChangePaper(paper.hex)}
                title={`Ganti kertas warna ${paper.label} (reset latar)`}
              >
                <span className="paper-dot" style={{ backgroundColor: paper.hex }} />
                {paper.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }
);
