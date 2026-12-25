/**
 * Live image quality checks on an HTMLCanvasElement / Video frame:
 *  - Blur via Laplacian variance (sharp edges => higher variance)
 *  - Brightness (mean luma 0..255)
 *  - Glare (% of near-clipped white pixels >= 245)
 */
export function assessImageQuality(canvas) {
  const w = 320;
  const h = Math.max(180, Math.round((canvas.height / Math.max(1, canvas.width)) * w));
  const tmp = document.createElement('canvas');
  tmp.width = w;
  tmp.height = h;
  const ctx = tmp.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(canvas, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  const total = w * h;
  const gray = new Float32Array(total);
  let brightnessSum = 0;
  let glarePixels = 0;

  for (let i = 0; i < total; i++) {
    const idx = i * 4;
    const luma = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
    gray[i] = luma;
    brightnessSum += luma;
    if (luma >= 245) glarePixels++;
  }

  // Laplacian 3x3 kernel variance (excluding 1px border)
  let lapSum = 0;
  let lapSqSum = 0;
  let count = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const lap =
        gray[i - w] +
        gray[i + w] +
        gray[i - 1] +
        gray[i + 1] -
        4 * gray[i];
      lapSum += lap;
      lapSqSum += lap * lap;
      count++;
    }
  }

  const meanLap = lapSum / Math.max(1, count);
  const blurVariance = Math.max(0, lapSqSum / Math.max(1, count) - meanLap * meanLap);
  const brightness = brightnessSum / total;
  const glarePct = (glarePixels / total) * 100;

  const issues = [];
  if (blurVariance < 65) issues.push('Too blurry — hold steady and focus on the printed text.');
  if (brightness < 60) issues.push('Too dark — move to brighter, even light.');
  if (brightness > 225) issues.push('Overexposed — step away from direct light.');
  if (glarePct > 14) issues.push('Foil glare detected — tilt the strip slightly.');

  return {
    blurVariance: Math.round(blurVariance),
    brightness: Math.round(brightness),
    glarePct: Number(glarePct.toFixed(1)),
    blurOk: blurVariance >= 65,
    brightnessOk: brightness >= 60 && brightness <= 225,
    glareOk: glarePct <= 14,
    passed: issues.length === 0,
    issues,
  };
}
