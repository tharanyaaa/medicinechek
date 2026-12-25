import { Router } from 'express';

const router = Router();

/**
 * Optional Gemini Vision cross-check endpoint.
 * Activated ONLY when GEMINI_API_KEY is present in server .env.
 * Never hard-codes any API key.
 */
router.get('/status', (_req, res) => {
  const enabled = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim());
  res.json({ enabled, model: enabled ? process.env.GEMINI_MODEL || 'gemini-2.0-flash' : null });
});

router.post('/extract', async (req, res, next) => {
  try {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      return res.json({
        enabled: false,
        message: 'GEMINI_API_KEY not configured. Using local OCR + ZXing pipeline.',
      });
    }

    const { imageBase64, mimeType = 'image/jpeg' } = req.body || {};
    if (!imageBase64 || typeof imageBase64 !== 'string') {
      return res.status(400).json({ error: 'imageBase64 is required.' });
    }
    const cleanB64 = imageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, '');
    if (cleanB64.length > 6_000_000) {
      return res.status(413).json({ error: 'Image too large for vision extraction.' });
    }

    const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const prompt = [
      'Extract printed details from this medicine blister strip or carton as STRICT JSON only (no markdown).',
      'Return keys: name, composition, strength, batchNo, mfgDate (YYYY-MM), expDate (YYYY-MM), manufacturer, licenceNo, mrp (number or null), barcode (string or empty), fontInconsistency (boolean), spellingErrors (array of strings), confidence (0-100).',
      'Use empty string or null when unreadable. Never invent dosage advice.',
    ].join(' ');

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              { inline_data: { mime_type: mimeType, data: cleanB64 } },
            ],
          },
        ],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
      }),
    });

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      return res.status(502).json({ enabled: true, error: 'Gemini API request failed.', detail: text.slice(0, 200) });
    }

    const data = await response.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    let fields = {};
    try {
      fields = JSON.parse(rawText);
    } catch {
      fields = {};
    }

    res.json({ enabled: true, model, fields });
  } catch (err) {
    next(err);
  }
});

export default router;
