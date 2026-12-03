export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || 'https://jvckxwyvrwmxhikttfvz.supabase.co';
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return res.status(500).json({ error: 'Server Supabase credentials not configured' });
  }

  try {
    const { action, venueId, passcode } = req.body || {};
    if (!action || !venueId || typeof passcode !== 'string') {
      return res.status(400).json({ error: 'Missing required fields: action, venueId, passcode' });
    }

    const trimmedPasscode = passcode.trim();
    const headers = {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      'Content-Type': 'application/json',
    };

    if (action === 'verify') {
      const queryUrl = `${supabaseUrl}/rest/v1/venue_portal_creds?venue_id=eq.${encodeURIComponent(venueId)}&select=passcode&limit=1`;
      const resp = await fetch(queryUrl, { headers });
      if (!resp.ok) {
        return res.status(500).json({ error: 'Failed to query venue credentials' });
      }
      const rows = await resp.json();
      const expected = rows?.[0]?.passcode || 'gymspot12345';
      const ok = trimmedPasscode === expected;
      return res.status(200).json({ ok, isDefault: expected === 'gymspot12345' });
    }

    if (action === 'update') {
      if (trimmedPasscode.length < 8) {
        return res.status(400).json({ error: 'Password must be at least 8 characters' });
      }
      const upsertUrl = `${supabaseUrl}/rest/v1/venue_portal_creds?on_conflict=venue_id`;
      const resp = await fetch(upsertUrl, {
        method: 'POST',
        headers: {
          ...headers,
          Prefer: 'resolution=merge-duplicates',
        },
        body: JSON.stringify({
          venue_id: venueId,
          passcode: trimmedPasscode,
          updated_at: new Date().toISOString(),
        }),
      });
      if (!resp.ok) {
        return res.status(500).json({ error: 'Failed to update venue credentials' });
      }
      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ error: 'Invalid action' });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Internal server error' });
  }
}

