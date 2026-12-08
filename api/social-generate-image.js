export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: '尚未設定 GEMINI_API_KEY 環境變數，請至 Vercel 新增後再試。'
    });
  }

  const { prompt = '' } = req.body || {};
  const cleanPrompt = String(prompt || '').trim();
  if (!cleanPrompt) {
    return res.status(400).json({ error: '請先輸入圖片提示詞' });
  }

  const enhancedPrompt = `${cleanPrompt}. Vertical 4:5 portrait composition, high quality photography, clean visual aesthetic.`;

  // 1. Try Imagen 3 (supports explicit portrait aspectRatio)
  try {
    const imagenUrl = `https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:predict?key=${encodeURIComponent(apiKey)}`;
    const imagenRes = await fetch(imagenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        instances: [{ prompt: enhancedPrompt }],
        parameters: {
          sampleCount: 1,
          aspectRatio: '3:4'
        }
      })
    });

    if (imagenRes.ok) {
      const data = await imagenRes.json();
      const b64 = data?.predictions?.[0]?.bytesBase64Encoded;
      const mime = data?.predictions?.[0]?.mimeType || 'image/png';
      if (b64) {
        return res.status(200).json({
          dataUrl: `data:${mime};base64,${b64}`,
          model: 'imagen-3.0'
        });
      }
    }
  } catch {
    // Fallback to Gemini native image generation
  }

  // 2. Fallback: Gemini 2.0 Flash Image Generation
  try {
    const geminiImgUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp-image-generation:generateContent?key=${encodeURIComponent(apiKey)}`;
    const gemRes = await fetch(geminiImgUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: enhancedPrompt }] }],
        generationConfig: {
          responseModalities: ['IMAGE', 'TEXT']
        }
      })
    });

    if (!gemRes.ok) {
      const errText = await gemRes.text();
      return res.status(gemRes.status).json({
        error: `Gemini 圖片生成失敗 (${gemRes.status})：請確認 Google AI Studio 金鑰已開通繪圖權限或計費。`,
        detail: errText.slice(0, 260)
      });
    }

    const gemData = await gemRes.json();
    const parts = gemData?.candidates?.[0]?.content?.parts || [];
    const imgPart = parts.find((p) => p?.inlineData?.data);
    if (!imgPart) {
      return res.status(502).json({ error: 'AI 未回傳圖片內容，請調整提示詞再試一次。' });
    }

    const mime = imgPart.inlineData.mimeType || 'image/png';
    return res.status(200).json({
      dataUrl: `data:${mime};base64,${imgPart.inlineData.data}`,
      model: 'gemini-2.0-flash-image'
    });
  } catch (err) {
    return res.status(500).json({ error: err?.message || '圖片生成過程發生錯誤' });
  }
}

