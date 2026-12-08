export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: '尚未設定 GEMINI_API_KEY 環境變數，請至 Vercel → Settings → Environment Variables 新增。'
    });
  }

  try {
    const {
      mode = 'gym_spotlight',
      tone = 'energetic',
      gym = null,
      gyms = [],
      city = '',
      customTopic = ''
    } = req.body || {};

    const toneDesc = {
      energetic: '熱血、有行動力、俐落有張力，適合健身自由教練與運動族群',
      casual: '自然口語、像朋友在聊天分享好康、不硬銷',
      professional: '專業、簡潔、有信任感，強調場地品質與透明收費'
    }[tone] || '自然有活力、適合台灣健身自由教練';

    let contextBlock = '';
    if (mode === 'gym_spotlight' && gym) {
      contextBlock = `【推廣主題：精選合作場館介紹】
場館名稱：${gym.name || ''}
地區：${gym.city || ''}${gym.district || ''}
地址：${gym.address || ''}
時薪場租：NT$ ${gym.hourlyRate || gym.pricing?.hourlyRate || 200} / 小時
場館特色：${gym.gymIntro || '空間寬敞、器材齊全，免綁長約'}
教練須知：${gym.coachIntro || '線上預約即可開課，免收學員人頭清潔費'}`;
    } else if (mode === 'city_roundup') {
      const list = (Array.isArray(gyms) ? gyms : [])
        .map((g) => `- ${g.name}（${g.city || ''}${g.district || ''}，NT$${g.hourlyRate || 200}/時）`)
        .join('\n');
      contextBlock = `【推廣主題：${city || '全台'}自由教練場租懶人包】
合作場館清單：
${list || '涵蓋台北、桃園、台中、彰化、台南、嘉義等全台精選場租健身房'}`;
    } else if (mode === 'coach_tips') {
      contextBlock = `【推廣主題：自由健身教練乾貨／場租小知識】
補充重點：${customTopic || '自由教練如何挑選免綁約的場租健身房、降低固定成本、提升學生上課體驗'}`;
    } else {
      contextBlock = `【推廣主題：自訂品牌貼文】
內容方向：${customTopic || '肌動組 GYMspot 全台場租健身房即時預約平台介紹'}`;
    }

    const extraPrompt = String(customTopic || '').trim();
    const prompt = `你是台灣健身場租媒合平台「肌動組 GYMspot (gymspot.space)」的頂尖社群小編。
請根據以下資訊，一次撰寫「Instagram 貼文」與「Threads 貼文」兩種完全不同風格的繁體中文（台灣用語）文案。

語氣設定：${toneDesc}

${contextBlock}
${extraPrompt ? `\n【使用者自訂內容提示詞（請務必優先採納並融入）】\n${extraPrompt}\n` : ''}
平台核心賣點（自然融入，不要像機器人背稿）：
- 全台自由教練場租地圖，價格透明（每小時 NT$150 起）、免綁長約
- 線上直接看時段一鍵預約：gymspot.space

【輸出規則】
1. 必須回傳純 JSON，格式為：
{
  "igCaption": "...",
  "threadsText": "..."
}
2. igCaption（Instagram）：
   - 第一句必須是超吸睛 Hook（會讓人想點開「更多」）。
   - 善用適當 emoji 與條列重點，排版清爽有呼吸感。
   - 結尾放行動呼籲（例如：「想看更多合作場館與空檔時段？點擊主頁連結 👉 gymspot.space」）。
   - 最後附上 8～10 個精準台灣健身 Hashtag（如 #自由教練 #健身房場租 #一對一教練 #肌動組 #GYMspot 等）。
3. threadsText（Threads／脆）：
   - 嚴格控制在 380 字以內（不可超過 450 字）。
   - 像真人在脆上發文聊天，短句分段、不要過度排版、不要放超過 1 個 hashtag（最好 0 個）。
   - 結尾帶一個自然互動提問（例如問大家平常都去哪教課、或最在意場地哪一點），自然帶出 gymspot.space。`;

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const upstream = await fetch(geminiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.85,
          responseMimeType: 'application/json'
        }
      })
    });

    if (!upstream.ok) {
      const errText = await upstream.text();
      return res.status(upstream.status).json({
        error: `Gemini API 呼叫失敗 (${upstream.status})`,
        detail: errText.slice(0, 300)
      });
    }

    const data = await upstream.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    let parsed = null;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      const match = rawText.match(/\{[\s\S]*\}/);
      if (match) parsed = JSON.parse(match[0]);
    }

    if (!parsed || (!parsed.igCaption && !parsed.threadsText)) {
      return res.status(502).json({ error: 'AI 回傳格式異常，請再試一次。' });
    }

    return res.status(200).json({
      igCaption: String(parsed.igCaption || '').trim(),
      threadsText: String(parsed.threadsText || '').trim()
    });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'AI 生成失敗' });
  }
}

