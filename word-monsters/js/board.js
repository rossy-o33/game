/* ===== 盤面 ===== */
let CHM=null,VSB=false; /* VSB: 人同士の対戦の盤面 */
const CHW={daku:"がぎぐげござじずぜぞだでどばびぶべぼ",kome:"ゃゅょっ",vow:"あいうえお"};
function pk(p){let w=p[Math.random()*p.length|0];const ch=CHW[CHM];if(ch&&Math.random()<.75){const sc=x=>{let n=0;for(const c of x)if(ch.includes(c))n++;return n};let bs=sc(w);for(let t=0;t<12;t++){const x=p[Math.random()*p.length|0],q=sc(x);if(q>bs){w=x;bs=q}}}return w}
function rl(){let c=Math.random()<.5?WPOOL[Math.random()*WPOOL.length|0]:CLET[Math.random()*CLET.length|0];const w=CHW[CHM];if(w&&Math.random()<.22)c=w[Math.random()*w.length|0];return c}
const CNT=w=>{const m={};for(const c of w)m[c]=(m[c]||0)+1;return m};
const DC=DICT.filter(w=>!BANR.test(w)).map(w=>[w,CNT(w)]);
function canMake(b){const m=CNT(b.filter(x=>x));return DC.some(([w,c])=>Object.keys(c).every(k=>(m[k]||0)>=c[k]))}
const DIRS=[[0,1],[1,0],[1,1],[1,-1],[0,-1],[-1,0],[-1,-1],[-1,1]];
const CORE=DICT.slice(0,CORE_N).filter(w=>w.length>=2&&w.length<=4&&!BANR.test(w)),CSET=new Set(CORE);
function canLine(b){const N=Math.round(Math.sqrt(b.length)),u=(G&&G.used)||null;for(let y=0;y<N;y++)for(let x=0;x<N;x++)for(const[dy,dx]of DIRS){let s="";for(let k=0;k<4;k++){const yy=y+dy*k,xx=x+dx*k;if(yy<0||yy>=N||xx<0||xx>=N)break;s+=b[yy*N+xx];if(k>=1&&CSET.has(s)&&!(u&&u.has(s)))return true}}return false}
function plant(b,only){const N=Math.round(Math.sqrt(b.length)),u=(G&&G.used)||null,cs=CORE.filter(w=>!(u&&u.has(w)));for(let t=0;t<60;t++){const w=pk(cs),L=w.length,d=DIRS[Math.random()*8|0],y=Math.random()*N|0,x=Math.random()*N|0,ey=y+d[0]*(L-1),ex=x+d[1]*(L-1);if(ey<0||ey>=N||ex<0||ex>=N)continue;const cells=[...w].map((c,k)=>(y+d[0]*k)*N+x+d[1]*k);if(only&&!cells.every((c,k)=>only.has(c)||b[c]===w[k]))continue;cells.forEach((c,k)=>b[c]=w[k]);return true}return false}
function fill(b){if(G&&G.rng){const o=Math.random;Math.random=G.rng;try{return fill0(b)}finally{Math.random=o}}return fill0(b)}
function lineCount(b){const N=Math.round(Math.sqrt(b.length)),u=(G&&G.used)||null;let n=0;for(let y=0;y<N;y++)for(let x=0;x<N;x++)for(const[dy,dx]of DIRS){let s="";for(let k=0;k<4;k++){const yy=y+dy*k,xx=x+dx*k;if(yy<0||yy>=N||xx<0||xx>=N)break;s+=b[yy*N+xx]||"";if(k>=1&&CSET.has(s)&&!(u&&u.has(s)))n++}}return n}
const CLET=CORE.join("");
const VPOOL=DICT.slice(CORE_N,9000).filter(w=>w.length>=3&&w.length<=4&&!BANR.test(w)); /* 対戦用: 定番語(CORE)以外の普通の言葉から盤面を作る */
const LONGW=DICT.filter(w=>w.length>=5&&w.length<=7&&!BANR.test(w)),LONGW5=LONGW.filter(w=>w.length==5),LSET=new Set(LONGW),CL=DICT.slice(0,CORE_N).filter(w=>w.length>=5&&w.length<=7&&!BANR.test(w)),LP=new Set();
LONGW.forEach(w=>{for(let i=1;i<=w.length;i++)LP.add(w.slice(0,i))});
function longCount(b,max){const N=Math.round(Math.sqrt(b.length)),u=(G&&G.used)||null,found=new Set();
 const dfs=(i,s,vis)=>{if(found.size>=max)return;s+=b[i];if(!LP.has(s))return;if(s.length>=5&&LSET.has(s)&&!(u&&u.has(s)))found.add(s);if(s.length>=7)return;vis.add(i);const y=(i/N)|0,x=i%N;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dy&&!dx)continue;const yy=y+dy,xx=x+dx;if(yy<0||yy>=N||xx<0||xx>=N)continue;const j=yy*N+xx;if(!vis.has(j))dfs(j,s,vis)}vis.delete(i)};
 for(let i=0;i<b.length&&found.size<max;i++)dfs(i,"",new Set());return found.size}
function plantLong(b,only){const N=Math.round(Math.sqrt(b.length)),u=(G&&G.used)||null,pool=(VSB?LONGW5:((Math.random()<.7&&CL.length)?CL:LONGW)).filter(w=>!(u&&u.has(w)));if(!pool.length)return false;const w=pool[Math.random()*pool.length|0];
 for(let t=0;t<60;t++){let i=Math.random()*b.length|0;const path=[i],vis=new Set(path);while(path.length<w.length){const y=(i/N)|0,x=i%N,nb=[];for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dy&&!dx)continue;const yy=y+dy,xx=x+dx,j=yy*N+xx;if(yy>=0&&yy<N&&xx>=0&&xx<N&&!vis.has(j))nb.push(j)}if(!nb.length)break;i=nb[Math.random()*nb.length|0];path.push(i);vis.add(i)}
  if(path.length==w.length&&(!only||path.every((c,k)=>only.has(c)||b[c]===w[k]))){path.forEach((c,k)=>b[c]=w[k]);return true}}return false}
function fill0(b){const only=(()=>{const s=new Set();b.forEach((x,i)=>{if(!x)s.add(i)});return s.size&&s.size<b.length?s:null})();const N=Math.round(Math.sqrt(b.length)),u=(G&&G.used)||null,cs=(VSB?VPOOL:CORE).filter(w=>w.length>=3&&!(u&&u.has(w))),all=(VSB?VPOOL:CORE).filter(w=>!(u&&u.has(w)));
 const emp=()=>b.filter(x=>!x).length,e0=emp(),needL=N>=5?(VSB?1:(e0>=N*N-2?2:1))+(CHM=="long"?1:0):0,needLine=N==5?5:3;let t=0,placed=0;const goal=Math.max(2,Math.ceil(emp()/3));
 while(emp()>0&&placed<goal&&t++<120){const pool=(Math.random()<.7&&cs.length)?cs:all,w=pk(pool),L=w.length,d=DIRS[Math.random()*8|0],y=Math.random()*N|0,x=Math.random()*N|0,ey=y+d[0]*(L-1),ex=x+d[1]*(L-1);if(ey<0||ey>=N||ex<0||ex>=N)continue;let ok=false,fit=true;for(let k=0;k<L;k++){const c=b[(y+d[0]*k)*N+x+d[1]*k];if(!c)ok=true;else if(c!==w[k]){fit=false;break}}if(!fit||!ok)continue;for(let k=0;k<L;k++)b[(y+d[0]*k)*N+x+d[1]*k]=w[k];placed++}
 for(let i=0;i<b.length;i++)if(!b[i])b[i]=rl();
 for(let r=0;r<12;r++){let g=0;while(needL&&longCount(b,needL)<needL&&g++<40)plantLong(b,only);if(needL&&longCount(b,needL)<needL){g=0;while(longCount(b,needL)<needL&&g++<30)plantLong(b)}
  g=0;while(lineCount(b)<needLine&&g++<60)plant(b,only);if(lineCount(b)<needLine){g=0;while(lineCount(b)<needLine&&g++<60)plant(b)}
  if(!needL||longCount(b,needL)>=needL)break}
 return b}
/* 外部辞書(data/dictionary.json があれば追加読込。配列または{words:[]}) */
fetch("data/dictionary.json?v=19").then(r=>r.json()).then(j=>{(j.words||j).forEach(w=>{if(w.length>1&&!DSET.has(w)){DICT.push(w);DSET.add(w);if(!BANR.test(w))DC.push([w,CNT(w)])}})}).catch(()=>{});
/* BGM: 16小節ループ(n=通常 b=ボス v=対戦/チャレンジ) */
let bgmT=null,bst=0;
function bgm(k){clearInterval(bgmT);bgmT=null;if(!k)return;bst=0;const sp={n:260,b:170,v:210}[k],rt={n:57,b:50,v:55}[k],mn=k!="n",pg=[0,0,5,5,3,3,7,7,0,0,5,5,3,7,0,0],tn=[0,mn?3:4,7,12],ar=[0,1,2,3,2,1,2,3],fq=x=>440*Math.pow(2,(x-69)/12);
 bgmT=setInterval(()=>{const bar=Math.floor(bst/8)%16,s=bst%8,r=rt+pg[bar];beep(fq(r+tn[ar[s]]+12),.18,k=="n"?"triangle":"square",.07,1);if(s%4==0)beep(fq(r-12),.3,"sine",.14,1);if(mn&&s%2==1)beep(90,.05,"sawtooth",.06,1);bst++},sp)}
const PRICE={雷:200,光:400,闇:600};function own(k){return "火水木".includes(k)||!!(S.own&&S.own[k])}function buy(k){if(S.coins<PRICE[k])return fl("コイン不足","#ff6b6b");S.coins-=PRICE[k];S.own=S.own||{};S.own[k]=1;S.mon=k;save();monInfo()}
function monInfo(){const T={雷:"速攻型:次の一撃×1.5+コンボ+1",光:"支援型:HP15%回復+盤面再生成+敵防御ダウン",闇:"契約型:HP10%を捧げ次の一撃×3",火:"攻撃型:スキルで次の一撃が2倍",水:"回復型:HPを立て直せる",木:"コンボ型:連鎖で倍率を伸ばす"};app.innerHTML=`<div class="row" style="flex:0"><button onclick="goTitle()" style="flex:0 0 90px">戻る</button><div style="align-self:center">モンスター情報 🪙${S.coins}</div><button onclick="shopScreen()" style="flex:0 0 70px">🛒</button></div>`+Object.keys(MON).map(k=>`<div class="card"><div class="mon" style="font-size:40px">${MON[k].e}</div><b>${MON[k].n}${["","★","★★"][evo(k)]}</b> [${k}] Lv${S.lv[k]} EXP ${(S.xp&&S.xp[k])||0}/${S.lv[k]*40}<br>HP ${Math.round((100+S.lv[k]*20)*WB().hp)} / 防御${3+S.lv[k]*2+evo(k)*5} / 攻撃×${(1+S.lv[k]*.05).toFixed(2)}<br>スキル:${MON[k].sk}<br><small>${T[k]}　有利:${ADV[k]||"-"} 不利:${Object.keys(ADV).find(x=>ADV[x]==k)||"-"}</small>${own(k)?"":`<br><button class="g" onclick="buy('${k}')">🪙${PRICE[k]}で仲間にする</button>`}</div>`).join("")}
function settings(){app.innerHTML=`<h1 style="font-size:26px;margin:20px 0">設定</h1><div class="card">BGM音量<input type="range" min="0" max="1" step=".1" value="${S.vb??.5}" oninput="S.vb=+this.value;save()" style="width:100%"></div><div class="card">効果音音量<input type="range" min="0" max="1" step=".1" value="${S.vs??1}" oninput="S.vs=+this.value;save();beep(660,.06)" style="width:100%"></div><button onclick="goTitle()">戻る</button>`}
