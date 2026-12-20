import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';

// Provide a lightweight 2D canvas context stub for jsdom tests
if (typeof HTMLCanvasElement !== 'undefined') {
  const mockCtx = {
    save: vi.fn(),
    restore: vi.fn(),
    fillRect: vi.fn(),
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    scale: vi.fn(),
    stroke: vi.fn(),
    fill: vi.fn(),
    fillStyle: '#FFFFFF',
    strokeStyle: '#1E1B4B',
    lineWidth: 2,
    lineCap: 'round',
    lineJoin: 'round',
  } as unknown as CanvasRenderingContext2D;

  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    value: vi.fn(() => mockCtx),
    configurable: true,
  });
}
