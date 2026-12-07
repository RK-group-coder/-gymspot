import crypto from 'crypto';

function decryptTradeInfo(tradeInfoHex, hashKey, hashIV) {
  const decipher = crypto.createDecipheriv('aes-256-cbc', hashKey, hashIV);
  decipher.setAutoPadding(false);
  let decrypted = decipher.update(tradeInfoHex, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  // Strip PKCS7 padding bytes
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

const AMOUNT_TO_POINTS = {
  150: 150,
  300: 330,
  500: 570,
  1000: 1200,
};

export default async function handler(req, res) {
  const origin = 'https://www.gymspot.space';
  try {
    const hashKey = (process.env.NEWEBPAY_HASH_KEY || process.env.HashKey || '').trim();
    const hashIV = (process.env.NEWEBPAY_HASH_IV || process.env.HashIV || '').trim();
    const body = req.body || {};
    const tradeInfo = body.TradeInfo;
    const tradeSha = body.TradeSha;

    if (!hashKey || !hashIV || !tradeInfo || !tradeSha) {
      return res.redirect(302, `${origin}/?payment=failed&msg=${encodeURIComponent('缺少交易驗證資訊')}`);
    }

    if (!verifyTradeSha(tradeInfo, tradeSha, hashKey, hashIV)) {
      return res.redirect(302, `${origin}/?payment=failed&msg=${encodeURIComponent('交易簽章驗證失敗')}`);
    }

    const decoded = decryptTradeInfo(tradeInfo, hashKey, hashIV);
    const status = decoded?.Status;
    const result = decoded?.Result || {};
    const orderNo = result.MerchantOrderNo || '';
    const amt = Number(result.Amt || 0);
    const pts = AMOUNT_TO_POINTS[amt] || amt;

    if (status === 'SUCCESS') {
      return res.redirect(
        302,
        `${origin}/?payment=success&orderNo=${encodeURIComponent(orderNo)}&pts=${pts}&amt=${amt}`
      );
    }

    const errMsg = decoded?.Message || '付款未完成或已取消';
    return res.redirect(302, `${origin}/?payment=failed&msg=${encodeURIComponent(errMsg)}`);
  } catch (err) {
    return res.redirect(
      302,
      `${origin}/?payment=failed&msg=${encodeURIComponent(err?.message || '付款結果解析失敗')}`
    );
  }
}

