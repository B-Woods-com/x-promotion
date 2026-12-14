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
    const cond=(d.condBlocks[i%d.condBlocks.length]||'条件なし').slice(0,200);
    const news=newsTitles[0]||''; const xp=xPosts[0]?.text?.slice(0,100)||'';
    const themeMatch=cond.match(/テーマ：([^\n]+)/); const theme=themeMatch?themeMatch[1]:'家事に使えるAIエージェント'; const body=`【${theme}】\n\n家事って、毎日あるからこそ、少しでも楽になると嬉しいですよね。\n今日のニュースでも「${news}」が話題になっていました。\n\nそんな中で役立つのが、家事に使えるAIエージェント。\n献立を考えたり、買い物リストを作ったり、片付けの手順を教えてくれたり。\n明るく、家事の苦労が解決される感じで、今日から1つだけ試してみませんか？\n\n詳しくは、AIエージェントを探せるサイトでチェックしてみてください。\nhttps://ai-agent.promo/\n\n#AIエージェント #家事楽 #時短`; const meta=`【自動生成 ${today} ${i+1}】\n条件：${cond}\nニュース：${news}\n他投稿：${xp}`; d.drafts.push({meta, body, text:body, img:'🖼️', imgPrompt:'家事を楽にする女性 明るいキッチン', auto:true, post:false});
  }
}
data.updatedAt=new Date().toISOString();
fs.writeFileSync(path, JSON.stringify(data,null,2));
console.log('done', data.updatedAt, 'xPosts', xPosts.length);
