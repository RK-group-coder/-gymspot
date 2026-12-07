import crypto from 'crypto';

const PLAN_MAP = {
  p1: { name: 'GYMspot 預約媒合方案（5 次）', amount: 150, points: 150 },
  p2: { name: 'GYMspot 預約媒合方案（11 次）', amount: 300, points: 330 },
  p3: { name: 'GYMspot 預約媒合方案（19 次）', amount: 500, points: 570 },
  p4: { name: 'GYMspot 預約媒合方案（40 次）', amount: 1000, points: 1200 },
};

function encryptTradeInfo(tradeInfoStr, hashKey, hashIV) {
  const cipher = crypto.createCipheriv('aes-256-cbc', hashKey, hashIV);
  cipher.setAutoPadding(true);
  let encrypted = cipher.update(tradeInfoStr, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return encrypted;
}

function createTradeSha(tradeInfoHex, hashKey, hashIV) {
  const raw = `HashKey=${hashKey}&${tradeInfoHex}&HashIV=${hashIV}`;
  return crypto.createHash('sha256').update(raw).digest('hex').toUpperCase();
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const merchantID = (process.env.NEWEBPAY_MERCHANT_ID || process.env.MerchantID || 'MS1851364634').trim();
  const hashKey = (process.env.NEWEBPAY_HASH_KEY || process.env.HashKey || '').trim();
  const hashIV = (process.env.NEWEBPAY_HASH_IV || process.env.HashIV || '').trim();

  if (!merchantID || !hashKey || !hashIV) {
    return res.status(500).json({ error: 'NewebPay credentials are not configured on the server' });
  }

  try {
    const { planId, email, coachId } = req.body || {};
    const plan = PLAN_MAP[planId];
    if (!plan) {
      return res.status(400).json({ error: 'Invalid planId' });
    }

    const origin = 'https://www.gymspot.space';
    const timeStamp = String(Math.floor(Date.now() / 1000));
    const merchantOrderNo = `GS${Date.now()}${Math.floor(Math.random() * 90 + 10)}`;

    const params = new URLSearchParams({
      MerchantID: merchantID,
      RespondType: 'JSON',
      TimeStamp: timeStamp,
      Version: '2.0',
      MerchantOrderNo: merchantOrderNo,
      Amt: String(plan.amount),
      ItemDesc: plan.name,
      Email: (email || 'official@gymspot.space').trim(),
      ReturnURL: `${origin}/api/newebpay-return`,
      NotifyURL: `${origin}/api/newebpay-notify`,
      ClientBackURL: `${origin}/`,
      OrderComment: `${coachId || 'A1001'}|${plan.points}|${plan.amount}`,
      CREDIT: '1',
      VACC: '1',
      APPLEPAY: '1',
      ANDROIDPAY: '1',
      SAMSUNGPAY: '1',
      TAIWANPAY: '1',
    });

    const tradeInfoHex = encryptTradeInfo(params.toString(), hashKey, hashIV);
    const tradeSha = createTradeSha(tradeInfoHex, hashKey, hashIV);

    const isSandbox = process.env.NEWEBPAY_ENV === 'sandbox';
    const actionUrl = isSandbox
      ? 'https://ccore.newebpay.com/MPG/mpg_gateway'
      : 'https://core.newebpay.com/MPG/mpg_gateway';

    return res.status(200).json({
      actionUrl,
      MerchantID: merchantID,
      TradeInfo: tradeInfoHex,
      TradeSha: tradeSha,
      Version: '2.0',
      MerchantOrderNo: merchantOrderNo,
    });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Failed to build NewebPay checkout payload' });
  }
}

