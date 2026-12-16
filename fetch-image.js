// 画像をサーバー経由で取る（ブラウザのCORSブロック回避用）
// /api/fetch-image?url=画像URL
module.exports = async (req, res) => {
  try {
    var url = (req.query && req.query.url) || '';
    if (!url || !/^https?:\/\//i.test(url)) { res.status(400).send('bad url'); return; }
    var r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!r.ok) { res.status(502).send('fetch failed'); return; }
    var ct = r.headers.get('content-type') || 'image/jpeg';
    var buf = Buffer.from(await r.arrayBuffer());
    res.setHeader('Content-Type', ct);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(buf);
  } catch (e) {
    res.status(502).send('error');
  }
};
