import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Eraser, Paintbrush, Trash2, Undo2 } from 'lucide-react';
import type {
  NormalizedPoint,
  Stroke,
  StrokeEndPayload,
  StrokePointsPayload,
  StrokeStartPayload,
} from '../types/game';
import {
  BRUSH_SIZES,
  CANVAS_LOGICAL_HEIGHT,
  CANVAS_LOGICAL_WIDTH,
  DRAW_COLORS,
  ERASER_SIZE,
  clearCanvasSurface,
  normalizePointerPosition,
  renderAllStrokes,
} from '../utils/canvasRenderer';

export interface CanvasDrawerHandle {
  syncStrokes: (strokes: Stroke[]) => void;
  clearLocalCanvas: () => void;
}

interface CanvasDrawerProps {
  disabled?: boolean;
  onStrokeStart: (payload: StrokeStartPayload) => void;
  onStrokePoints: (payload: StrokePointsPayload) => void;
  onStrokeEnd: (payload: StrokeEndPayload) => void;
  onUndo: () => void;
  onClear: () => void;
}

const BATCH_INTERVAL_MS = 20;
const MAX_BATCH_POINTS = 8;

export const CanvasDrawer = forwardRef<CanvasDrawerHandle, CanvasDrawerProps>(
  function CanvasDrawer(
    { disabled = false, onStrokeStart, onStrokePoints, onStrokeEnd, onUndo, onClear },
    ref
  ) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const strokesRef = useRef<Stroke[]>([]);
    const activeStrokeIdRef = useRef<string | null>(null);
    const activePointerIdRef = useRef<number | null>(null);
    const strokeCounterRef = useRef(0);
    const pendingPointsRef = useRef<NormalizedPoint[]>([]);
    const batchTimerRef = useRef<number | null>(null);

    const [selectedColor, setSelectedColor] = useState<string>(DRAW_COLORS[0].hex);
    const [selectedSize, setSelectedSize] = useState<number>(BRUSH_SIZES[1].size);
    const [isEraser, setIsEraser] = useState(false);
    const [strokeCount, setStrokeCount] = useState(0);

    const redraw = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      renderAllStrokes(ctx, strokesRef.current, canvas.width, canvas.height);
    };

    const flushPendingPoints = () => {
      if (batchTimerRef.current !== null) {
        window.clearTimeout(batchTimerRef.current);
        batchTimerRef.current = null;
      }
      const strokeId = activeStrokeIdRef.current;
      if (!strokeId || pendingPointsRef.current.length === 0) return;

      const points = pendingPointsRef.current;
      pendingPointsRef.current = [];
      onStrokePoints({ strokeId, points });
    };

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      clearCanvasSurface(ctx, canvas.width, canvas.height);

      return () => {
        if (batchTimerRef.current !== null) {
          window.clearTimeout(batchTimerRef.current);
        }
      };
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        syncStrokes(strokes: Stroke[]) {
          strokesRef.current = strokes.map((s) => ({
            ...s,
            points: [...s.points],
          }));
          setStrokeCount(strokesRef.current.length);
          redraw();
        },
        clearLocalCanvas() {
          strokesRef.current = [];
          setStrokeCount(0);
          redraw();
        },
      }),
      []
    );

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (disabled) return;
      if (activePointerIdRef.current !== null) return;

      const canvas = canvasRef.current;
      if (!canvas) return;

      e.preventDefault();
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore in jsdom
      }

      const rect = canvas.getBoundingClientRect();
      const point = normalizePointerPosition(e.clientX, e.clientY, rect);
      strokeCounterRef.current += 1;
      const strokeId = `s-${Date.now()}-${strokeCounterRef.current}`;
      const size = isEraser ? ERASER_SIZE : selectedSize;
      const color = isEraser ? '#FFFFFF' : selectedColor;

      activePointerIdRef.current = e.pointerId;
      activeStrokeIdRef.current = strokeId;
      pendingPointsRef.current = [];

      const newStroke: Stroke = {
        strokeId,
        color,
        size,
        isEraser,
        points: [point],
      };
      strokesRef.current.push(newStroke);
      setStrokeCount(strokesRef.current.length);
      redraw();

      onStrokeStart({
        strokeId,
        color,
        size,
        isEraser,
        point,
      });
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (disabled) return;
      if (activePointerIdRef.current !== e.pointerId) return;
      const strokeId = activeStrokeIdRef.current;
      const canvas = canvasRef.current;
      if (!strokeId || !canvas) return;

      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const point = normalizePointerPosition(e.clientX, e.clientY, rect);

      const stroke = strokesRef.current.find((s) => s.strokeId === strokeId);
      if (stroke) {
        const last = stroke.points[stroke.points.length - 1];
        if (last && Math.abs(last.x - point.x) < 0.001 && Math.abs(last.y - point.y) < 0.001) {
          return;
        }
        stroke.points.push(point);
        redraw();
      }

      pendingPointsRef.current.push(point);
      if (pendingPointsRef.current.length >= MAX_BATCH_POINTS) {
        flushPendingPoints();
      } else if (batchTimerRef.current === null) {
        batchTimerRef.current = window.setTimeout(flushPendingPoints, BATCH_INTERVAL_MS);
      }
    };

    const finishStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (activePointerIdRef.current !== e.pointerId) return;
      const strokeId = activeStrokeIdRef.current;
      const canvas = canvasRef.current;

      flushPendingPoints();

      activePointerIdRef.current = null;
      activeStrokeIdRef.current = null;

      if (canvas) {
        try {
          if (canvas.hasPointerCapture(e.pointerId)) {
            canvas.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore in jsdom
        }
      }

      if (strokeId) {
        onStrokeEnd({ strokeId });
      }
    };

    const handleUndoClick = () => {
      if (disabled || strokesRef.current.length === 0) return;
      strokesRef.current.pop();
      setStrokeCount(strokesRef.current.length);
      redraw();
      onUndo();
    };

    const handleClearClick = () => {
      if (disabled) return;
      strokesRef.current = [];
      setStrokeCount(0);
      redraw();
      onClear();
    };

    return (
      <div
        data-testid="painter-easel"
        className="relative flex h-full min-h-0 w-full flex-col items-center"
      >
        {/* Decorative Wooden Easel A-Frame Legs behind the canvas */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1 bottom-2 -z-10 flex justify-center overflow-hidden"
        >
          {/* Center vertical spine */}
          <div className="easel-wood h-full w-3.5 rounded-t-full opacity-90" />
          {/* Left angled wooden leg */}
          <div className="easel-wood absolute top-2 bottom-0 left-[14%] w-3 -rotate-[8deg] rounded-full opacity-85" />
          {/* Right angled wooden leg */}
          <div className="easel-wood absolute top-2 right-[14%] bottom-0 w-3 rotate-[8deg] rounded-full opacity-85" />
        </div>

        {/* Top Wooden Canvas Clamp */}
        <div
          aria-hidden="true"
          className="easel-wood-h z-10 -mb-1 flex h-3.5 w-16 shrink-0 items-center justify-center rounded-t-lg"
        >
          <span className="h-1.5 w-1.5 rounded-full border border-[#1E1B4B] bg-[#FACC15]" />
        </div>

        {/* Auto-fitted 4:3 Stretched Artist Linen Canvas */}
        <div className="canvas-fit-stage flex min-h-0 w-full flex-1 items-center justify-center px-1.5 py-1">
          <div className="canvas-fit-4-3 artist-canvas-frame relative">
            <div className="relative h-full w-full overflow-hidden rounded-[inherit]">
              {/* Subtle corner canvas stretcher tacks */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1.5 left-1.5 z-10 h-1.5 w-1.5 rounded-full bg-[#C68344]/60"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1.5 right-1.5 z-10 h-1.5 w-1.5 rounded-full bg-[#C68344]/60"
              />
              <canvas
                ref={canvasRef}
                data-testid="canvas-drawer"
                width={CANVAS_LOGICAL_WIDTH}
                height={CANVAS_LOGICAL_HEIGHT}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={finishStroke}
                onPointerCancel={finishStroke}
                className={`canvas-touch-lock block h-full w-full bg-white ${
                  disabled ? 'cursor-not-allowed opacity-75' : 'cursor-crosshair'
                }`}
              />
            </div>
          </div>
        </div>

        {/* Wooden Easel Ledge + Painter's Palette Tray */}
        <div className="easel-palette-tray z-10 mt-1 flex w-full shrink-0 flex-col gap-1.5 rounded-2xl p-1.5 sm:p-2">
          {/* 8 Wet-Paint Dab Swatches */}
          <div className="flex items-center justify-between gap-1 px-0.5">
            {DRAW_COLORS.map((color) => {
              const isSelected = !isEraser && selectedColor === color.hex;
              return (
                <button
                  key={color.hex}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    setIsEraser(false);
                    setSelectedColor(color.hex);
                  }}
                  aria-label={`Color ${color.name}`}
                  title={color.name}
                  className={`paint-blob h-7 w-7 border-2 transition-transform sm:h-8 sm:w-8 ${
                    isSelected
                      ? '-translate-y-0.5 scale-115 border-[#1E1B4B] ring-2 ring-[#FFF9EC]'
                      : 'border-[#1E1B4B]/70 hover:scale-105'
                  }`}
                  style={{ backgroundColor: color.hex }}
                />
              );
            })}
          </div>

          {/* Brushes + Eraser + Undo + Clear on Wooden Tray */}
          <div className="flex items-center justify-between gap-1.5">
            {/* 3 Brush Sizes */}
            <div className="flex items-center gap-1">
              <Paintbrush className="mr-0.5 hidden h-4 w-4 text-[#FFF9EC] drop-shadow-[0_1px_0_#1E1B4B] sm:block" />
              {BRUSH_SIZES.map((brush) => {
                const isSelected = !isEraser && selectedSize === brush.size;
                return (
                  <button
                    key={brush.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      setIsEraser(false);
                      setSelectedSize(brush.size);
                    }}
                    aria-label={`Grosor ${brush.label}`}
                    title={`Pincel ${brush.label}`}
                    className={`flex h-8 w-8 items-center justify-center rounded-xl border-2 transition-colors ${
                      isSelected
                        ? 'border-[#1E1B4B] bg-[#FACC15] shadow-[0_2px_0_#1E1B4B]'
                        : 'border-[#1E1B4B]/45 bg-[#FFF9EC] hover:border-[#1E1B4B]'
                    }`}
                  >
                    <span
                      className="rounded-full bg-[#1E1B4B]"
                      style={{
                        width: `${brush.previewPx}px`,
                        height: `${brush.previewPx}px`,
                      }}
                    />
                  </button>
                );
              })}
            </div>

            {/* Eraser / Undo / Clear */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={disabled}
                onClick={() => setIsEraser((prev) => !prev)}
                aria-label="Borrador"
                title="Borrador"
                className={`inline-flex h-8 items-center gap-1 rounded-xl border-2 px-2 text-xs font-extrabold transition-colors ${
                  isEraser
                    ? 'border-[#1E1B4B] bg-[#FF5A5F] text-white shadow-[0_2px_0_#1E1B4B]'
                    : 'border-[#1E1B4B]/45 bg-[#FFF9EC] text-[#1E1B4B] hover:border-[#1E1B4B]'
                }`}
              >
                <Eraser className="h-4 w-4" />
                <span className="hidden sm:inline">Borrar</span>
              </button>

              <button
                type="button"
                disabled={disabled || strokeCount === 0}
                onClick={handleUndoClick}
                aria-label="Deshacer"
                title="Deshacer último trazo"
                className="inline-flex h-8 items-center gap-1 rounded-xl border-2 border-[#1E1B4B]/45 bg-[#FFF9EC] px-2 text-xs font-extrabold text-[#1E1B4B] transition-colors hover:border-[#1E1B4B] disabled:opacity-45"
              >
                <Undo2 className="h-4 w-4" />
                <span className="hidden sm:inline">Deshacer</span>
              </button>

              <button
                type="button"
                disabled={disabled || strokeCount === 0}
                onClick={handleClearClick}
                aria-label="Limpiar lienzo"
                title="Limpiar lienzo"
                className="inline-flex h-8 items-center gap-1 rounded-xl border-2 border-[#1E1B4B]/45 bg-[#FFF9EC] px-2 text-xs font-extrabold text-[#EF4444] transition-colors hover:border-[#EF4444] hover:bg-red-50 disabled:opacity-45"
              >
                <Trash2 className="h-4 w-4" />
                <span className="hidden sm:inline">Limpiar</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }
);
