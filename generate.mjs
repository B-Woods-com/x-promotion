import fs from 'node:fs';
const path='xpromo.json';
let data={accounts:['@ai_agent_promo'],perAccount:{},updatedAt:''};
try{ data=JSON.parse(fs.readFileSync(path,'utf-8')); }catch(e){}
if(!data.perAccount) data.perAccount={};
if(!data.accounts) data.accounts=['@ai_agent_promo'];
const BEARER=process.env.X_BEARER_TOKEN||'';
// 1) News RSS
let newsTitles=[];
try{ const res=await fetch('https://news.google.com/rss/search?q=AI%E3%82%A8%E3%83%BC%E3%82%B8%E3%82%A7%E3%83%B3%E3%83%88&hl=ja&gl=JP&ceid=JP:ja'); const txt=await res.text(); newsTitles=[...txt.matchAll(/<title>([^<]+)<\/title>/g)].map(m=>m[1]).slice(1,6); }catch(e){}
// 2) X other posts - via X API v2 search, Bearer Token only, no auto-post
let xPosts=[];
if(BEARER){
  try{
    const q=encodeURIComponent('AIエージェント -is:retweet lang:ja');
    const res=await fetch(`https://api.x.com/2/tweets/search/recent?query=${q}&max_results=10&tweet.fields=author_id,created_at,text`,{headers:{Authorization:`Bearer ${BEARER}`}});
    const j=await res.json();
    if(j.data) xPosts=j.data.map(t=>({text:t.text, id:t.id, author_id:t.author_id}));
    else console.log('X API response', JSON.stringify(j).slice(0,500));
  }catch(e){ console.log('X fetch failed', e.message); }
} else console.log('No X_BEARER_TOKEN, skip X collect');

function escXml(s){ return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function makeSvgImage(theme, body, kind){
  let bg = kind==='keiba' ? ['#0f2027','#2c5364'] : kind==='house' ? ['#ff9966','#ff5e62'] : kind==='money' ? ['#11998e','#38ef7d'] : kind==='work' ? ['#4e54c8','#8f94fb'] : ['#654ea3','#eaafc8'];
  let emoji = kind==='keiba' ? '🏇' : kind==='house' ? '🏠' : kind==='money' ? '💰' : kind==='work' ? '💼' : '🤖';
  let lines = String(body||'').split('\n').map(x=>x.trim()).filter(Boolean).slice(0,4);
  let t1 = escXml(theme).slice(0,28);
  let bodyLines = lines.map((l,i)=>`<text x="60" y="${300+i*40}" font-size="26" fill="#fff">${escXml(l).slice(0,30)}</text>`).join('');
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bg[0]}"/><stop offset="1" stop-color="${bg[1]}"/></linearGradient></defs><rect width="1200" height="630" fill="url(#g)"/><text x="60" y="130" font-size="96">${emoji}</text><text x="60" y="230" font-size="44" font-weight="bold" fill="#fff">${t1}</text>${bodyLines}<text x="60" y="590" font-size="22" fill="rgba(255,255,255,0.8)">ai-agent.promo</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
}
for(const acc of data.accounts){
  if(!data.perAccount[acc]) data.perAccount[acc]={condBlocks:[],newsItems:[],drafts:[],genCount:5,quoteCount:3};
  const d=data.perAccount[acc];
  for(const t of newsTitles){ if(!d.newsItems.some(x=>x.title===t)) d.newsItems.push({type:'【ニュース】',title:t,url:'',autoCollected:true}); }
  for(const p of xPosts){
    const title=`@${p.author_id} の投稿: ${p.text.slice(0,80)}`;
    if(!d.newsItems.some(x=>x.title===title)) d.newsItems.push({type:'【他投稿】',title,url:`https://x.com/i/status/${p.id}`,autoCollected:true, xPostId:p.id});
  }
  const n=parseInt(d.genCount||5,10); const today=new Date().toISOString().slice(0,10);
  const already=d.drafts.filter(x=>x.auto && String(x.text||'').includes(today)).length;
  if(already>=n) continue;
  for(let i=already;i<n;i++){
    const cond=(d.condBlocks[i%d.condBlocks.length]||'条件なし');
    const cleanTopic=(raw)=>{let t=String(raw||'').replace(/\s+/g,' ').trim(); t=t.replace(/https?:\/\/\S+/g,''); t=t.replace(/の記事を探し.*$/,'').replace(/記事を探し.*$/,'').replace(/いくつかの記事.*$/,''); t=t.replace(/記事にする.*$/,'').replace(/常に探し.*$/,'').replace(/最新の話題.*$/,'').replace(/最新の話題を.*$/,''); t=t.replace(/記事の投稿.*$/,'').replace(/記事を書く.*$/,''); t=t.replace(/ランダム.*$/,''); t=t.replace(/を探して.*$/,'').replace(/語り口調で.*$/,''); t=t.replace(/を記事.*$/,'').replace(/に対して.*$/,'').replace(/を含む.*$/,''); t=t.replace(/【.*】/g,'').replace(/テーマ[：:]/g,'').trim(); return t.slice(0,40);};
    const themeMatch=cond.match(/テーマ：([^\n]+)/); const theme=cleanTopic(themeMatch?themeMatch[1]:cond.split('\n')[0])||'今日の話題';
    const isFriend=/中学生|高校生|友達|友人関係|SNS/.test(cond);
    const isKeiba=/競馬|競艇|競輪|予想/.test(theme); const isHouse=/家事|主婦|掃除|洗濯|料理|献立/.test(cond);
    const news=newsTitles[0]||'';
    let topicUrl='';
    let refTitles=[];
    try{ const rss2=await fetch('https://news.google.com/rss/search?q='+encodeURIComponent(theme)+'&hl=ja&gl=JP&ceid=JP:ja'); const rtxt2=await rss2.text(); const items2=[...rtxt2.matchAll(/<item>[\s\S]*?<\/item>/g)].map(x=>x[0]).slice(0,3); for(let it of items2){ let tm=it.match(/<title>([^<]+)<\/title>/); let lm=it.match(/<link>([^<]+)<\/link>/); if(tm&&lm&&lm[1].indexOf('news.google.com')<0) refTitles.push({title:tm[1].replace(/ - [^-]+$/,''), url:lm[1]}); } if(refTitles.length) topicUrl=refTitles[Math.floor(Math.random()*refTitles.length)].url; }catch(e){}
    try{ const rss=await fetch('https://news.google.com/rss/search?q='+encodeURIComponent(theme)+'&hl=ja&gl=JP&ceid=JP:ja'); const rtxt=await rss.text(); const links=[...rtxt.matchAll(/<link>([^<]+)<\/link>/g)].map(x=>x[1]).filter(u=>u.indexOf('news.google.com')<0); if(links.length) topicUrl=links[Math.floor(Math.random()*links.length)]; }catch(e){}
    const patterns=isKeiba?[
      `${theme}、これ、まじで使える。\n気になってた人、1回試してみて。\n${topicUrl}`,
      `${theme}、わかる人いる？\n予想、毎回ゼロから考えてない？\nAIに「過去の傾向、3つだけ」って聞くだけで、考える時間が減る。\n${topicUrl}`,
      `${theme}、ガチで助かった。\n「どれ買うか」で迷う時間が、いちばんもったいない。\n今日は1レースだけ、AIに任せてみて。\n${topicUrl}`
    ]:isFriend?[
      `これ、わかる人いる？\n既読スルー、まじで気になるよね。\nでも、相手も忙しいだけかも。\n1回だけ、素直に聞いてみて。`,
      `友達との距離感、むずくない？\n近すぎても、遠すぎても、しんどい。\n「無理しない」が、長続きのコツだと思う。`,
      `SNSでの一言、気にしすぎちゃうタイプ。\n私もそう。\nでも、気にしすぎてるの、案外自分だけだったりする。`
    ]:isHouse?[
      `家事に最適なAI見つけた！\nまじ、これ、使えるからみんなにおススメ！\n${topicUrl}`,
      `家計簿とかしんどい・・・\n家計簿AI見つけた。これ、私が今一番はまってる。\n${topicUrl}`,
      `子供7人の私が確実に言えるのは、何気にAIで物事の大半は片付くということ。。。。`,
      `これ、ガチで助かった。\n献立考えるの、毎日しんどくない？\nAIに「冷蔵庫の中身で3つ」って聞くだけで、今日の夕飯決まる。`,
      `わかる人いる？\n洗濯たたむの、永遠に終わらない問題。\nAIに段取りだけ組んでもらったら、まじで楽になった。`,
      `沼ってる。家事AI、沼ってる。\n最初は「まあ使えるかな」だったのに、今は手放せない。`
    ]:[
      `これ、まじで使える。\n気になってた人、1回試してみて。`,
      `わかる人いる？\nこれ、知らなかったの私だけ？\n試したら、思ったより良かった。`,
      `今日は1つだけ。\n完璧じゃなくていい。\n1つだけ、やってみて。`
    ];
    let body=patterns[Math.floor(Math.random()*patterns.length)];
    if(/まとめ|要約|複数の記事|いくつかの記事|探して/.test(cond)){
      let lines=[theme+'、複数の記事を読んでみた。'];
      refTitles.slice(0,2).forEach(r=>{ if(r.title) lines.push('・'+r.title); });
      if(!refTitles.length) lines.push('・気になる記事を2〜3件、読み比べてみた。');
      let imps=['私の感想は、正直、思ったより動きが早い。様子見してたら、置いていかれそう。','私の感想は、話が大きいぶん、1つだけ覚えるなら「今、何が変わったか」だと思う。','私の感想は、賛成・反対より先に、事実を1つずつ見た方がいい。煽りに流されそうになる。','私の感想は、これ、他人事じゃない。AIを使う側にも、関わってくる話だと思う。'];
      lines.push(imps[Math.floor(Math.random()*imps.length)]);
      if(topicUrl) lines.push(topicUrl);
      body=lines.join('\n');
    }
    const meta=`【自動生成 ${today} ${i+1}】\n使った塊：1件だけ（他の塊は混ぜていません）\n条件：${cond.slice(0,200)}\nニュース：${news}`;
    d.drafts.push({meta, body, text:body, img:'🖼️', imgUrl: makeSvgImage(theme, body, isKeiba?'keiba':isFriend?'friend':isHouse?'house':'general'), imgPrompt:'家事を楽にする女性 明るいキッチン', auto:true, post:false});
  }
}
data.updatedAt=new Date().toISOString();
fs.writeFileSync(path, JSON.stringify(data,null,2));
console.log('done', data.updatedAt, 'xPosts', xPosts.length);
