// x-promotion v3.52 /api/post
// OAuth 2.0 (X_OAUTH2_TOKEN) で文字だけ直接投稿する。
// OAuth 1.0a は 2026/12/1 以降に作ったアプリでは使えないため、
// 画像付きの直接投稿はしない。画像付きは Xアプリのボタンで投稿する。

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'POST only' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch (e) { body = {}; }
  }
  body = body || {};
  const text = (body.text || body.body || '').toString().trim();
  const hasImage = !!(body.imageUrl || body.image || body.mediaUrl || body.media_id || body.imageData);

  if (!text) {
    return res.status(400).json({ ok: false, error: '本文が空です。' });
  }
  if (text.length > 280) {
    return res.status(400).json({ ok: false, error: '本文が280文字を超えています。' });
  }
  // 画像付きは直接投稿しない。Xアプリのボタンで投稿してもらう。
  if (hasImage) {
    return res.status(200).json({
      ok: false,
      imageNotSupported: true,
      error: '画像付きは直接投稿できません。「Xアプリで開いて投稿する」ボタンで投稿してください。',
    });
  }

  const token = process.env.X_OAUTH2_TOKEN;
  if (!token) {
    return res.status(500).json({ ok: false, error: 'X_OAUTH2_TOKEN が Vercel に設定されていません。' });
  }

  try {
    const r = await fetch('https://api.x.com/2/tweets', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg =
        (data && data.detail) ||
        (data && data.title) ||
        (data && data.error) ||
        ('X API error: ' + r.status);
      if (r.status === 401) {
        return res.status(401).json({
          ok: false,
          error: 'Tokenの有効期限が切れました。Xで Access Token を作り直して、Vercelの X_OAUTH2_TOKEN を入れ直してください。',
        });
      }
      if (r.status === 403) {
        return res.status(403).json({
          ok: false,
          error: '権限がありません。Xのアプリで Read and Write と tweet.write を確認してください。',
        });
      }
      return res.status(r.status).json({ ok: false, error: msg });
    }
    return res.status(200).json({ ok: true, id: data && data.data && data.data.id });
  } catch (e) {
    return res.status(500).json({ ok: false, error: '投稿に失敗しました。' + (e && e.message ? e.message : '') });
  }
}
