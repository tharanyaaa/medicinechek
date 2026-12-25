import Tesseract from 'tesseract.js';

/**
 * Run Tesseract.js OCR locally in the browser.
 * Images never leave the device.
 */
export async function runLocalOcr(canvas, onProgress) {
  const result = await Tesseract.recognize(canvas, 'eng', {
    logger: (m) => {
      if (onProgress && m.status) {
        onProgress({
          status: m.status,
          progress: Math.round((m.progress || 0) * 100),
        });
      }
    },
  });

  const text = result?.data?.text || '';
  const confidence = Math.round(result?.data?.confidence || 0);
  const words = (result?.data?.words || []).map((w) => ({
    text: w.text,
    confidence: Math.round(w.confidence || 0),
    height: w.bbox ? w.bbox.y1 - w.bbox.y0 : 0,
  }));

  // Detect rough font-size inconsistency from word bounding-box height variance
  const alphaHeights = words.filter((w) => w.text.length >= 4 && w.height > 6).map((w) => w.height);
  let fontInconsistency = false;
  if (alphaHeights.length >= 6) {
    const mean = alphaHeights.reduce((a, b) => a + b, 0) / alphaHeights.length;
    const std = Math.sqrt(alphaHeights.reduce((s, h) => s + (h - mean) ** 2, 0) / alphaHeights.length);
    fontInconsistency = mean > 0 && std / mean > 0.65;
  }

  return { text, confidence, words, fontInconsistency };
}
