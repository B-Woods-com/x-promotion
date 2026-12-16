// x-promotion v3.53 api/post.js
// 文章だけ: OAuth 2.0 で /2/tweets に投稿
// 画像付き: OAuth 2.0 で v2 media/upload を試す。ダメなら文章だけでは投稿せず、エラーを返す。

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'POST only' });
  }

  const token = process.env.X_OAUTH2_TOKEN;
  if (!token) {
    return res.status(500).json({ ok: false, error: 'X_OAUTH2_TOKEN が Vercel に設定されていません' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = {}; }
  }
  const text = String((body && body.text) || '').trim();
  const imageUrl = String((body && (body.imageUrl || body.image)) || '').trim();

  if (!text) {
    return res.status(400).json({ ok: false, error: '本文が空です' });
  }

  try {
    let mediaId = null;

    if (imageUrl) {
      // 1) 画像をサーバー側で取得する
      const imgRes = await fetch(imageUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
      });
      if (!imgRes.ok) {
        return res.status(502).json({
          ok: false,
          error: '画像の取得ができませんでした。手動で投稿してください',
        });
      }
      const contentType = (imgRes.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      const mediaType = contentType.startsWith('image/') ? contentType : 'image/jpeg';
      const buf = Buffer.from(await imgRes.arrayBuffer());
      if (buf.length === 0 || buf.length > 5 * 1024 * 1024) {
        return res.status(502).json({
          ok: false,
          error: '画像のサイズが合わず、直接投稿できませんでした。手動で投稿してください',
        });
      }

      // 2) v2 media/upload INIT
      const initRes = await fetch('https://api.x.com/2/media/upload', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + token,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          media_type: mediaType,
          media_category: 'tweet_image',
          total_bytes: buf.length,
        }),
      });
      const initJson = await initRes.json().catch(() => ({}));
      if (!initRes.ok || !initJson?.data?.id) {
        return res.status(502).json({
          ok: false,
          error: '画像のアップロードができませんでした。手動で投稿してください',
          detail: initJson?.errors?.[0]?.message || initJson?.detail || ('HTTP ' + initRes.status),
        });
      }
      mediaId = String(initJson.data.id);

      // 3) APPEND
      const form = new FormData();
      form.append('media_id', mediaId);
      form.append('segment_index', '0');
      form.append('media', new Blob([buf], { type: mediaType }), 'image');
      const appendRes = await fetch('https://api.x.com/2/media/upload', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token },
        body: form,
      });
      if (!appendRes.ok) {
        return res.status(502).json({
          ok: false,
          error: '画像のアップロードができませんでした。手動で投稿してください',
          detail: 'APPEND HTTP ' + appendRes.status,
        });
      }

      // 4) FINALIZE
      const finRes = await fetch('https://api.x.com/2/media/upload', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + token,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ media_id: mediaId }),
      });
      const finJson = await finRes.json().catch(() => ({}));
      if (!finRes.ok) {
        return res.status(502).json({
          ok: false,
          error: '画像のアップロードができませんでした。手動で投稿してください',
          detail: finJson?.errors?.[0]?.message || ('HTTP ' + finRes.status),
        });
      }

      // 5) STATUS が succeeded になるまで待つ
      for (let i = 0; i < 10; i++) {
        const st = finJson?.data?.processing_info;
        if (!st || st.state === 'succeeded') break;
        if (st.state === 'failed') {
          return res.status(502).json({
            ok: false,
            error: '画像の処理ができませんでした。手動で投稿してください',
            detail: st.error?.message || '',
          });
        }
        await sleep(Math.min((st.check_after_secs || 1) * 1000, 5000));
        const chkRes = await fetch('https://api.x.com/2/media/upload?media_id=' + encodeURIComponent(mediaId) + '&command=STATUS', {
          headers: { Authorization: 'Bearer ' + token },
        });
        const chkJson = await chkRes.json().catch(() => ({}));
        if (chkJson?.data?.processing_info) {
          finJson.data = chkJson.data;
        } else if (chkJson?.data) {
          finJson.data = chkJson.data;
        }
      }
    }

    // 6) ツイート投稿
    const payload = { text };
    if (mediaId) payload.media = { media_ids: [mediaId] };

    const twRes = await fetch('https://api.x.com/2/tweets', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    const twJson = await twRes.json().catch(() => ({}));
    if (!twRes.ok) {
      return res.status(502).json({
        ok: false,
        error: '投稿できませんでした',
        detail: twJson?.errors?.[0]?.message || twJson?.detail || ('HTTP ' + twRes.status),
      });
    }

    return res.status(200).json({ ok: true, id: twJson?.data?.id || null, withImage: !!mediaId });
  } catch (e) {
    return res.status(500).json({ ok: false, error: '投稿中にエラーが起きました', detail: String(e && e.message ? e.message : e) });
  }
}
