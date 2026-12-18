
import fs from 'fs';
const path='xpromo.json';
if(!fs.existsSync(path)){console.log('xpromo.json がありません。先にツールで「送る」を押してください。');process.exit(0);}
const data=JSON.parse(fs.readFileSync(path,'utf8'));
const jst=new Date(Date.now()+9*3600*1000);
const today=jst.toISOString().slice(0,10);
const hhmm=(data.autoGen&&data.autoGen.time)||'10:00';
if(data.autoGen&&data.autoGen.on===false){console.log('毎日生成OFF');process.exit(0);}
const [th,tm]=hhmm.split(':').map(Number);
const cur=jst.getUTCHours()*60+jst.getUTCMinutes();
const force=process.env.FORCE==='1';
if(!force && cur < th*60+tm){console.log('まだ時刻前',hhmm);process.exit(0);}
if(!force && data.lastAutoGenDate===today){console.log('今日は生成済み');process.exit(0);}
function topic(c){const m=String(c||'').match(/テーマ[：:]([^\n]+)/);return (m?m[1]:String(c||'今日の話題').split('\n')[0]).replace(/に関すること。?$/,'').trim().slice(0,40)||'今日の話題';}
const openers=['今日、ふと思ったんだけど','最近これ、気になってて','正直、最初は半信半疑だったけど','忙しい日ほど思うんだけど','これ知ってから、ちょっと楽になった'];
let total=0;
for(const acc of Object.keys(data.perAccount||{})){
  const d=data.perAccount[acc]; const blocks=(d.condBlocks||[]).filter(Boolean); if(!blocks.length) continue;
  const n=Math.min(10,Math.max(1,parseInt(d.genCount||5,10)||5));
  const order=[]; let last=-1;
  while(order.length<n){ const round=blocks.map((_,i)=>i).sort(()=>Math.random()-0.5); if(round.length>1&&round[0]===last){[round[0],round[1]]=[round[1],round[0]];} for(const idx of round){if(order.length>=n)break;order.push(idx);last=idx;} }
  const useCount={}; const subs=['献立','洗濯','掃除','買い物リスト','段取り','始め方','失敗談','おすすめ'];
  d.drafts=d.drafts||[];
  for(let i=0;i<n;i++){
    const c=blocks[order[i]]; const rep=useCount[order[i]]||0; useCount[order[i]]=rep+1; const t=topic(c)+(rep?'（'+subs[(rep-1)%subs.length]+'）':'');
    const body=openers[(i+Math.floor(Math.random()*openers.length))%openers.length]+'、'+t+'って、やり方ひとつで全然違うよね。\n\n無理に全部やろうとしないで、まず1つだけ試してみる。それだけでも気持ちが軽くなる。\n\nみんなはどうしてる？';
    d.drafts.push({meta:'【毎日自動生成 '+today+'】\n使った塊：1件だけ\n条件：'+String(c).slice(0,200),body,text:body,img:'🖼️',imgPrompt:'この塊の話題に合う写真・実写風の画像（イラスト禁止）',auto:true,post:false,blockIndex:order[i]});
    total++;
  }
  if(acc===data.currentAcc) data.drafts=d.drafts;
}
data.lastAutoGenDate=today; data.savedAt=new Date().toISOString();
fs.writeFileSync(path,JSON.stringify(data));
console.log('生成しました',total,'件',today);
