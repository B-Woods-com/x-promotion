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
    const body=patterns[Math.floor(Math.random()*patterns.length)];
    const meta=`【自動生成 ${today} ${i+1}】\n使った塊：1件だけ（他の塊は混ぜていません）\n条件：${cond.slice(0,200)}\nニュース：${news}`;
    d.drafts.push({meta, body, text:body, img:'🖼️', imgPrompt:'家事を楽にする女性 明るいキッチン', auto:true, post:false});
  }
}
data.updatedAt=new Date().toISOString();
fs.writeFileSync(path, JSON.stringify(data,null,2));
console.log('done', data.updatedAt, 'xPosts', xPosts.length);
