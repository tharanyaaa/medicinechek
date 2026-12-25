import { BrowserMultiFormatReader } from '@zxing/browser';
import { parseGs1Payload } from '../../../shared/gs1.js';

/**
 * Decode barcode / QR / GS1 DataMatrix from an HTMLCanvasElement or image element.
 * Returns null gracefully when no readable symbol exists.
 */
export async function decodeBarcodeFromCanvas(canvas) {
  const reader = new BrowserMultiFormatReader();
  try {
    const result = await reader.decodeFromCanvas(canvas);
    const raw = result?.getText?.() || '';
    if (!raw) return null;
    return {
      ...parseGs1Payload(raw),
      symbology: result.getBarcodeFormat?.()?.toString?.() || 'UNKNOWN',
    };
  } catch {
    return null;
  }
}
