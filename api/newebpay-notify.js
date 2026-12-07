import crypto from 'crypto';

function decryptTradeInfo(tradeInfoHex, hashKey, hashIV) {
  const decipher = crypto.createDecipheriv('aes-256-cbc', hashKey, hashIV);
  decipher.setAutoPadding(false);
  let decrypted = decipher.update(tradeInfoHex, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  const pad = decrypted.charCodeAt(decrypted.length - 1);
  if (pad > 0 && pad <= 32) {
    decrypted = decrypted.slice(0, -pad);
  }
  return JSON.parse(decrypted);
}

function verifyTradeSha(tradeInfoHex, tradeSha, hashKey, hashIV) {
  const expected = crypto
    .createHash('sha256')
    .update(`HashKey=${hashKey}&${tradeInfoHex}&HashIV=${hashIV}`)
    .digest('hex')
    .toUpperCase();
  return expected === String(tradeSha || '').toUpperCase();
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).send('Method Not Allowed');
  }

  try {
    const hashKey = (process.env.NEWEBPAY_HASH_KEY || process.env.HashKey || '').trim();
    const hashIV = (process.env.NEWEBPAY_HASH_IV || process.env.HashIV || '').trim();
    const { TradeInfo, TradeSha } = req.body || {};

    if (!hashKey || !hashIV || !TradeInfo || !TradeSha) {
      return res.status(400).send('Bad Request');
    }

    if (!verifyTradeSha(TradeInfo, TradeSha, hashKey, hashIV)) {
      return res.status(403).send('Invalid TradeSha');
    }

    const decoded = decryptTradeInfo(TradeInfo, hashKey, hashIV);
    console.log('[NewebPay Notify]', decoded?.Status, decoded?.Result?.MerchantOrderNo, decoded?.Result?.Amt);

    return res.status(200).send('OK');
  } catch (err) {
    console.error('[NewebPay Notify Error]', err);
    return res.status(500).send('Error');
  }
}

