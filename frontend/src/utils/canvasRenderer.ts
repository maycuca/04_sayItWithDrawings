import type { NormalizedPoint, Stroke } from '../types/game';

export const CANVAS_LOGICAL_WIDTH = 1200;
export const CANVAS_LOGICAL_HEIGHT = 900;
export const CANVAS_ASPECT_RATIO = 4 / 3;

export const DRAW_COLORS = [
  { name: 'Tinta', hex: '#1E1B4B' },
  { name: 'Rojo', hex: '#EF4444' },
  { name: 'Azul', hex: '#3B82F6' },
  { name: 'Verde', hex: '#22C55E' },
  { name: 'Amarillo', hex: '#FACC15' },
  { name: 'Naranja', hex: '#F97316' },
  { name: 'Morado', hex: '#A855F7' },
  { name: 'Café', hex: '#92400E' },
] as const;

export const BRUSH_SIZES = [
  { id: 'thin', label: 'Fino', size: 0.005, previewPx: 6 },
  { id: 'medium', label: 'Medio', size: 0.011, previewPx: 12 },
  { id: 'thick', label: 'Grueso', size: 0.022, previewPx: 20 },
] as const;

export const ERASER_SIZE = 0.035;
export const ERASER_COLOR = '#FFFFFF';

export function clamp01(value: number): number {
  if (Number.isNaN(value)) return 0;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

export function normalizePointerPosition(
  clientX: number,
  clientY: number,
  rect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>
): NormalizedPoint {
  if (rect.width <= 0 || rect.height <= 0) {
    return { x: 0, y: 0 };
  }
  const rawX = (clientX - rect.left) / rect.width;
  const rawY = (clientY - rect.top) / rect.height;
  return {
    x: Number(clamp01(rawX).toFixed(4)),
    y: Number(clamp01(rawY).toFixed(4)),
  };
}

export function denormalizePoint(
  point: NormalizedPoint,
  canvasWidth: number,
  canvasHeight: number
): { x: number; y: number } {
  return {
    x: clamp01(point.x) * canvasWidth,
    y: clamp01(point.y) * canvasHeight,
  };
}

export function computeStrokePixelWidth(normalizedSize: number, canvasWidth: number): number {
  return Math.max(1.5, normalizedSize * canvasWidth);
}

/**
 * Draws a single stroke using quadratic midpoint smoothing for natural finger drawing.
 */
export function drawStroke(
  ctx: CanvasRenderingContext2D,
  stroke: Stroke,
  width: number,
  height: number
): void {
  const { points, color, size, isEraser } = stroke;
  if (!points || points.length === 0) return;

  const lineWidth = computeStrokePixelWidth(size, width);
  const strokeStyle = isEraser ? ERASER_COLOR : color;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = strokeStyle;
  ctx.fillStyle = strokeStyle;
  ctx.lineWidth = lineWidth;

  const first = denormalizePoint(points[0], width, height);

  if (points.length === 1) {
    ctx.beginPath();
    ctx.arc(first.x, first.y, lineWidth / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(first.x, first.y);

  if (points.length === 2) {
    const second = denormalizePoint(points[1], width, height);
    ctx.lineTo(second.x, second.y);
    ctx.stroke();
    ctx.restore();
    return;
  }

  for (let i = 1; i < points.length - 1; i++) {
    const current = denormalizePoint(points[i], width, height);
    const next = denormalizePoint(points[i + 1], width, height);
    const midX = (current.x + next.x) / 2;
    const midY = (current.y + next.y) / 2;
    ctx.quadraticCurveTo(current.x, current.y, midX, midY);
  }

  const last = denormalizePoint(points[points.length - 1], width, height);
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
  ctx.restore();
}

export function clearCanvasSurface(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): void {
  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

export function renderAllStrokes(
  ctx: CanvasRenderingContext2D,
  strokes: Stroke[],
  width: number,
  height: number
): void {
  clearCanvasSurface(ctx, width, height);
  for (const stroke of strokes) {
    drawStroke(ctx, stroke, width, height);
  }
}
