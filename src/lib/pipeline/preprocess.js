/**
 * Image preprocessing before Tesseract OCR:
 *  1. Resize (cap max width at 1280px for speed & crispness)
 *  2. Grayscale conversion
 *  3. Percentile contrast boost (linear stretch)
 *  4. Lightweight skew estimation & deskew rotation
 *  5. Integral-image adaptive thresholding (Bradley-Roth method)
 */
export function preprocessForOcr(sourceCanvas) {
  const maxW = 1280;
  const scale = sourceCanvas.width > maxW ? maxW / sourceCanvas.width : 1;
  const w = Math.max(1, Math.round(sourceCanvas.width * scale));
  const h = Math.max(1, Math.round(sourceCanvas.height * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const ctx = work.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(sourceCanvas, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const n = w * h;
  const gray = new Uint8Array(n);
  const hist = new Uint32Array(256);

  // 1. Grayscale
  for (let i = 0; i < n; i++) {
    const idx = i * 4;
    const g = Math.round(0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2]);
    gray[i] = g;
    hist[g]++;
  }

  // 2. Contrast boost (2nd - 98th percentile stretch)
  let pLow = 0;
  let pHigh = 255;
  let acc = 0;
  for (let v = 0; v < 256; v++) {
    acc += hist[v];
    if (acc >= n * 0.02) {
      pLow = v;
      break;
    }
  }
  acc = 0;
  for (let v = 255; v >= 0; v--) {
    acc += hist[v];
    if (acc >= n * 0.02) {
      pHigh = v;
      break;
    }
  }
  const range = Math.max(10, pHigh - pLow);
  const stretched = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const v = Math.round(((gray[i] - pLow) / range) * 255);
    stretched[i] = Math.max(0, Math.min(255, v));
  }

  // 3. Adaptive threshold (Bradley-Roth using integral image)
  const integral = new Uint32Array((w + 1) * (h + 1));
  for (let y = 1; y <= h; y++) {
    let rowSum = 0;
    for (let x = 1; x <= w; x++) {
      rowSum += stretched[(y - 1) * w + (x - 1)];
      integral[y * (w + 1) + x] = integral[(y - 1) * (w + 1) + x] + rowSum;
    }
  }

  const radius = Math.max(8, Math.round(Math.min(w, h) / 28));
  const t = 0.12;
  const bin = new Uint8Array(n);
  for (let y = 0; y < h; y++) {
    const y1 = Math.max(0, y - radius);
    const y2 = Math.min(h - 1, y + radius);
    for (let x = 0; x < w; x++) {
      const x1 = Math.max(0, x - radius);
      const x2 = Math.min(w - 1, x + radius);
      const area = (x2 - x1 + 1) * (y2 - y1 + 1);
      const sum =
        integral[(y2 + 1) * (w + 1) + (x2 + 1)] -
        integral[y1 * (w + 1) + (x2 + 1)] -
        integral[(y2 + 1) * (w + 1) + x1] +
        integral[y1 * (w + 1) + x1];
      const val = stretched[y * w + x] < (sum / area) * (1 - t) ? 0 : 255;
      bin[y * w + x] = val;
      const idx = (y * w + x) * 4;
      d[idx] = val;
      d[idx + 1] = val;
      d[idx + 2] = val;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);

  // 4. Lightweight deskew angle estimate (-8° to +8° projection profile variance)
  const skewAngle = estimateSkewAngle(bin, w, h);
  if (Math.abs(skewAngle) < 0.8) {
    return { canvas: work, skewAngle: 0, steps: ['grayscale', 'contrast', 'adaptive-threshold'] };
  }

  const deskewed = document.createElement('canvas');
  deskewed.width = w;
  deskewed.height = h;
  const dctx = deskewed.getContext('2d');
  dctx.fillStyle = '#ffffff';
  dctx.fillRect(0, 0, w, h);
  dctx.translate(w / 2, h / 2);
  dctx.rotate((-skewAngle * Math.PI) / 180);
  dctx.drawImage(work, -w / 2, -h / 2);

  return {
    canvas: deskewed,
    skewAngle: Number(skewAngle.toFixed(1)),
    steps: ['grayscale', 'contrast', 'adaptive-threshold', `deskew(${skewAngle.toFixed(1)}°)`],
  };
}

function estimateSkewAngle(bin, w, h) {
  const sampleStep = Math.max(2, Math.round(Math.min(w, h) / 140));
  let bestAngle = 0;
  let bestScore = -1;

  for (let angle = -6; angle <= 6; angle += 1.5) {
    const rad = (angle * Math.PI) / 180;
    const sinA = Math.sin(rad);
    const cosA = Math.cos(rad);
    const proj = new Int32Array(h);

    for (let y = 0; y < h; y += sampleStep) {
      for (let x = 0; x < w; x += sampleStep) {
        if (bin[y * w + x] === 0) {
          const ry = Math.round((y - h / 2) * cosA - (x - w / 2) * sinA + h / 2);
          if (ry >= 0 && ry < h) proj[ry]++;
        }
      }
    }

    let score = 0;
    for (let i = 1; i < h; i++) {
      const diff = proj[i] - proj[i - 1];
      score += diff * diff;
    }
    if (score > bestScore) {
      bestScore = score;
      bestAngle = angle;
    }
  }
  return bestAngle;
}
