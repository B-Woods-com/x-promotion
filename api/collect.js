// Vercel Serverless Function: /api/collect?q=キーワード
// X API のキーは、ここでは書かない。Vercel の Environment Variables にだけ入れる。
// 使う変数: X_OAUTH2_TOKEN を優先、無ければ X_BEARER_TOKEN
// X_OAUTH2_TOKEN は有効期限があるため、401 の場合は X 側で再発行して Vercel の値を更新すること。
// 値は絶対に GitHub に書かない。
export default async function handler(req, res) {
  try {
    const q = (req.query && req.query.q) || 'AIエージェント';
    const token = process.env.X_OAUTH2_TOKEN || process.env.X_BEARER_TOKEN;
    if (!token) {
      return res.status(200).json({ ok: false, error: 'X_OAUTH2_TOKEN / X_BEARER_TOKEN が Vercel に設定されていません' });
    }
    const url = 'https://api.twitter.com/2/tweets/search/recent?query=' + encodeURIComponent(q + ' -is:retweet lang:ja') + '&max_results=10&tweet.fields=created_at,author_id&expansions=author_id&user.fields=username';
    const r = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
    const j = await r.json();
    if (!r.ok) {
      if (r.status === 401) return res.status(200).json({ ok: false, error: 'X_OAUTH2_TOKEN の有効期限切れの可能性があります。X 側で再発行して Vercel の値を更新してください。' });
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
