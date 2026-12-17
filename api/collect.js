// /api/collect - X API v2 search recent
// 優先: X_API_KEY + X_API_SECRET から App専用 Bearer をその場で発行する (有効期限なし、毎回更新不要)
// 失敗したら X_OAUTH2_TOKEN / X_BEARER_TOKEN を使う
// 値は GitHub に書かない。Vercel の Environment Variables だけ。
export default async function handler(req, res) {
  try {
    const q = (req.query && req.query.q) || 'AIエージェント';
    let token = process.env.X_OAUTH2_TOKEN || process.env.X_BEARER_TOKEN || '';
    // 1) App-only Bearer を発行 (Client Credentials)
    if (process.env.X_API_KEY && process.env.X_API_SECRET) {
      try {
        const basic = Buffer.from(process.env.X_API_KEY + ':' + process.env.X_API_SECRET).toString('base64');
        const tr = await fetch('https://api.twitter.com/oauth2/token', { method: 'POST', headers: { Authorization: 'Basic ' + basic, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=client_credentials' });
        const tj = await tr.json();
        if (tr.ok && tj && tj.access_token) token = tj.access_token;
      } catch (_) {}
    }
    if (!token) return res.status(200).json({ ok: false, error: 'X のキーが Vercel に設定されていません' });
    const url = 'https://api.twitter.com/2/tweets/search/recent?query=' + encodeURIComponent(q + ' -is:retweet lang:ja') + '&max_results=10&tweet.fields=created_at,author_id&expansions=author_id&user.fields=username';
    const r = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
    const j = await r.json();
    if (!r.ok) {
      if (r.status === 401) return res.status(200).json({ ok: false, error: 'X の認証が切れました。Vercel の X_API_KEY / X_API_SECRET を確認してください。' });
      if (r.status === 403) return res.status(200).json({ ok: false, error: 'X API の権限が足りません。X Developer Portal で App の権限と Basic/Free プランを確認してください。' });
      if (r.status === 429) return res.status(200).json({ ok: false, error: 'X API の回数制限です。しばらく待ってから押してください。' });
      return res.status(200).json({ ok: false, error: 'X API error: ' + (j && (j.title || j.detail || r.status)) });
    }
    const users = {};
    (j.includes && j.includes.users || []).forEach(function (u) { users[u.id] = u.username; });
    const items = (j.data || []).map(function (t) {
      const name = users[t.author_id] || 'unknown';
      return { title: '@' + name + ' の投稿：' + t.text, url: 'https://x.com/' + name + '/status/' + t.id };
    });
    return res.status(200).json({ ok: true, items: items });
  } catch (e) {
    return res.status(200).json({ ok: false, error: String(e && e.message || e) });
  }
}
