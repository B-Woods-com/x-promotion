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
    const cleanTopic=(raw)=>{let t=String(raw||'').replace(/\s+/g,' ').trim(); t=t.replace(/https?:\/\/\S+/g,''); t=t.replace(/記事の投稿.*$/,'').replace(/記事を書く.*$/,''); t=t.replace(/ランダム.*$/,''); t=t.replace(/を探して.*$/,'').replace(/語り口調で.*$/,''); t=t.replace(/を記事.*$/,'').replace(/に対して.*$/,'').replace(/を含む.*$/,''); t=t.replace(/【.*】/g,'').replace(/テーマ[：:]/g,'').trim(); return t.slice(0,40);};
    const themeMatch=cond.match(/テーマ：([^\n]+)/); const theme=cleanTopic(themeMatch?themeMatch[1]:cond.split('\n')[0])||'今日の話題';
    const isFriend=/中学生|高校生|友達|友人関係|SNS/.test(cond);
    const isHouse=/家事|主婦|掃除|洗濯|料理|献立/.test(cond);
    const news=newsTitles[0]||'';
    const patterns=isFriend?[
      `【今日の話題】${theme}\n\n友達とのやり取り、ちょっと気を使う日もありますよね。\n\n返信のタイミングや、言葉の選び方。そんな小さなことで悩んだら、まず「相手も同じように考えてるかも」と思ってみてください。\n\n今日の1つ、試してみませんか？`,
      `【今日の話題】${theme}\n\nSNSでの一言が、気になる日もありますよね。\n\n「嫌われたかな」と思ったときは、決めつけずに、1回だけ素直に聞いてみる。それだけで、すれ違いが減ることがあります。\n\n無理のない距離で、大丈夫です。`,
      `【今日の話題】${theme}\n\n友達関係、うまくいく日も、モヤっとする日もありますよね。\n\n無理に盛り上げなくて大丈夫。聞く側に回ると、相手も話しやすくなります。\n\nよかったら、保存してあとで見返してみてください。`
    ]:isHouse?[
      `【今日の話題】${theme}\n\n今日の家事、少しだけ楽にしませんか？\n\n掃除・洗濯・料理のうち、1つだけでも「今日は任せる」と決めると、夕方が楽になります。\n\n今日の1つ、試してみませんか？`,
      `【今日の話題】${theme}\n\n家事の「面倒だな」が、少し減るだけで気持ちが軽くなります。\n\n段取りを先に決めておくと、家事の手間がぐっと減ります。\n\nよかったら、保存してあとで試してみてください。`,
      `【今日の話題】${theme}\n\n毎日の家事、全部がんばらなくて大丈夫です。\n\n「あとでやる」を減らすだけで、家事はぐっと楽になります。\n\n今日もおつかれさまです。`
    ]:[
      `【今日の話題】${theme}\n\n今日は1つだけ。\n\nまずは今日できることから。大きく変えなくて大丈夫です。\n\n今日の1つ、試してみませんか？`,
      `【今日の話題】${theme}\n\n分からないことは、分からないままでいい。\n\n1つずつ、確かめていきましょう。\n\nよかったら、保存してあとで見返してみてください。`,
      `【今日の話題】${theme}\n\n今日の1つが、明日の楽につながります。\n\n小さな工夫から、始めてみましょう。\n\n今日もおつかれさまです。`
    ];
    const body=patterns[i%patterns.length];
    const meta=`【自動生成 ${today} ${i+1}】\n使った塊：1件だけ（他の塊は混ぜていません）\n条件：${cond.slice(0,200)}\nニュース：${news}`;
    d.drafts.push({meta, body, text:body, img:'🖼️', imgPrompt:'家事を楽にする女性 明るいキッチン', auto:true, post:false});
  }
}
data.updatedAt=new Date().toISOString();
fs.writeFileSync(path, JSON.stringify(data,null,2));
console.log('done', data.updatedAt, 'xPosts', xPosts.length);
