import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import type {
  Stroke,
  StrokeEndPayload,
  StrokePointsPayload,
  StrokeStartPayload,
  Team,
} from '../types/game';
import {
  CANVAS_LOGICAL_HEIGHT,
  CANVAS_LOGICAL_WIDTH,
  clearCanvasSurface,
  renderAllStrokes,
} from '../utils/canvasRenderer';

export interface CanvasViewerHandle {
  handleStrokeStart: (payload: StrokeStartPayload) => void;
  handleStrokePoints: (payload: StrokePointsPayload) => void;
  handleStrokeEnd: (payload: StrokeEndPayload) => void;
  syncStrokes: (strokes: Stroke[]) => void;
  clearCanvas: () => void;
}

interface CanvasViewerProps {
  activeTeam: Team | null;
  className?: string;
}

export const CanvasViewer = forwardRef<CanvasViewerHandle, CanvasViewerProps>(
  function CanvasViewer({ activeTeam, className = '' }, ref) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const strokesRef = useRef<Stroke[]>([]);

    const redraw = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      renderAllStrokes(ctx, strokesRef.current, canvas.width, canvas.height);
    };

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      clearCanvasSurface(ctx, canvas.width, canvas.height);
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        handleStrokeStart(payload: StrokeStartPayload) {
          const existingIdx = strokesRef.current.findIndex(
            (s) => s.strokeId === payload.strokeId
          );
          const stroke: Stroke = {
            strokeId: payload.strokeId,
            color: payload.color,
            size: payload.size,
            isEraser: payload.isEraser,
            points: [payload.point],
          };
          if (existingIdx >= 0) {
            strokesRef.current[existingIdx] = stroke;
          } else {
            strokesRef.current.push(stroke);
          }
          redraw();
        },
        handleStrokePoints(payload: StrokePointsPayload) {
          const stroke = strokesRef.current.find((s) => s.strokeId === payload.strokeId);
          if (!stroke) return;
          stroke.points.push(...payload.points);
          redraw();
        },
        handleStrokeEnd() {
          redraw();
        },
        syncStrokes(strokes: Stroke[]) {
          strokesRef.current = strokes.map((s) => ({
            ...s,
            points: [...s.points],
          }));
          redraw();
        },
        clearCanvas() {
          strokesRef.current = [];
          redraw();
        },
      }),
      []
    );

    return (
      <div className={`relative flex w-full flex-col items-center ${className}`}>
        {/* Top Wooden Easel Clamp */}
        <div
          aria-hidden="true"
          className="easel-wood-h z-10 -mb-2 flex h-5 w-20 items-center justify-center rounded-t-xl"
        >
          <span className="h-2 w-2 rounded-full border border-[#1E1B4B] bg-[#FACC15]" />
        </div>

        {/* Stretched Linen Canvas Frame with Hand-Painted Brushstroke Border */}
        <div
          data-testid="canvas-viewer-frame"
          style={{
            ['--brush-color' as string]:
              activeTeam === 'TEAM_1'
                ? '#FF8A00'
                : activeTeam === 'TEAM_2'
                  ? '#00B4D8'
                  : '#1E1B4B',
          }}
          className={`artist-canvas-frame relative aspect-[4/3] w-full ${className}`}
        >
          <div className="h-full w-full overflow-hidden rounded-[inherit]">
            <canvas
              ref={canvasRef}
              data-testid="canvas-viewer"
              width={CANVAS_LOGICAL_WIDTH}
              height={CANVAS_LOGICAL_HEIGHT}
              className="block h-full w-full bg-white"
            />
          </div>
        </div>

        {/* Wooden Studio Easel Ledge underneath */}
        <div
          aria-hidden="true"
          className="easel-wood-h z-10 -mt-1.5 flex h-4 w-[103%] items-center justify-between rounded-full px-6"
        >
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-5 rounded-full border border-[#1E1B4B] bg-[#FF5A5F]" />
            <span className="h-2 w-4 rounded-full border border-[#1E1B4B] bg-[#FACC15]" />
            <span className="h-2 w-5 rounded-full border border-[#1E1B4B] bg-[#00B4D8]" />
          </div>
          <span className="h-1.5 w-10 rounded-full bg-[#6E3F19]/45" />
        </div>
      </div>
    );
  }
);
