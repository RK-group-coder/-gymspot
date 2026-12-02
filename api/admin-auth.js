export default function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }
  const { passcode } = req.body || {};
  const expected = process.env.ADMIN_PASSCODE;
  if (!expected) {
    return res.status(500).json({ ok: false, error: 'ADMIN_PASSCODE not configured' });
  }
  if (typeof passcode === 'string' && passcode === expected) {
    return res.status(200).json({ ok: true });
  }
  return res.status(401).json({ ok: false, error: '密碼錯誤' });
}
