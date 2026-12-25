/**
 * Lightweight client-side packaging visual fingerprint:
 *  - Normalised RGB colour histogram [rRatio, gRatio, bRatio]
 *  - 8x8 grayscale perceptual hash (64-bit string)
 */
export function computePackagingFeatures(canvas) {
  // Colour histogram (3-channel dominant ratio)
  const cw = 64;
  const ch = 64;
  const cTmp = document.createElement('canvas');
  cTmp.width = cw;
  cTmp.height = ch;
  const cctx = cTmp.getContext('2d', { willReadFrequently: true });
  cctx.drawImage(canvas, 0, 0, cw, ch);
  const cData = cctx.getImageData(0, 0, cw, ch).data;

  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  for (let i = 0; i < cw * ch; i++) {
    const idx = i * 4;
    rSum += cData[idx];
    gSum += cData[idx + 1];
    bSum += cData[idx + 2];
  }
  const total = Math.max(1, rSum + gSum + bSum);
  const colorHist = [
    Number((rSum / total).toFixed(3)),
    Number((gSum / total).toFixed(3)),
    Number((bSum / total).toFixed(3)),
  ];

  // 8x8 perceptual hash (mean threshold)
  const hw = 8;
  const hh = 8;
  const hTmp = document.createElement('canvas');
  hTmp.width = hw;
  hTmp.height = hh;
  const hctx = hTmp.getContext('2d', { willReadFrequently: true });
  hctx.drawImage(canvas, 0, 0, hw, hh);
  const hData = hctx.getImageData(0, 0, hw, hh).data;

  const gray = [];
  let gMean = 0;
  for (let i = 0; i < 64; i++) {
    const idx = i * 4;
    const g = 0.299 * hData[idx] + 0.587 * hData[idx + 1] + 0.114 * hData[idx + 2];
    gray.push(g);
    gMean += g;
  }
  gMean /= 64;
  const phash = gray.map((v) => (v >= gMean ? '1' : '0')).join('');

  // Create small thumbnail data URL ONLY for optional user-submitted reports
  const tw = 240;
  const th = Math.max(120, Math.round((canvas.height / Math.max(1, canvas.width)) * tw));
  const tTmp = document.createElement('canvas');
  tTmp.width = tw;
  tTmp.height = th;
  tTmp.getContext('2d').drawImage(canvas, 0, 0, tw, th);
  const thumbnail = tTmp.toDataURL('image/jpeg', 0.65);

  return { colorHist, phash, thumbnail };
}
