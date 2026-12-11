/* ===== 盤面 ===== */
const CNT=w=>{const m={};for(const c of w)m[c]=(m[c]||0)+1;return m};
const DC=DICT.map(w=>[w,CNT(w)]);
function canMake(b){const m=CNT(b.filter(x=>x));return DC.some(([w,c])=>Object.keys(c).every(k=>(m[k]||0)>=c[k]))}
function fill(b){for(let i=0;i<16;i++)if(!b[i])b[i]=WPOOL[Math.random()*WPOOL.length|0];
 let g=0;while(!canMake(b)&&g++<50){const w=DICT[Math.random()*DICT.length|0];if(w.length>4)continue;const ix=[...Array(16).keys()].sort(()=>Math.random()-.5);[...w].forEach((c,k)=>b[ix[k]]=c)}
 return b}
/* 外部辞書(data/dictionary.json があれば追加読込。配列または{words:[]}) */
fetch("data/dictionary.json").then(r=>r.json()).then(j=>{(j.words||j).forEach(w=>{if(w.length>1&&!DSET.has(w)){DICT.push(w);DSET.add(w);DC.push([w,CNT(w)])}})}).catch(()=>{});
/* BGM: 16小節ループ(n=通常 b=ボス v=対戦/チャレンジ) */
let bgmT=null,bst=0;
function bgm(k){clearInterval(bgmT);bgmT=null;if(!k)return;bst=0;const sp={n:260,b:170,v:210}[k],rt={n:57,b:50,v:55}[k],mn=k!="n",pg=[0,0,5,5,3,3,7,7,0,0,5,5,3,7,0,0],tn=[0,mn?3:4,7,12],ar=[0,1,2,3,2,1,2,3],fq=x=>440*Math.pow(2,(x-69)/12);
 bgmT=setInterval(()=>{const bar=Math.floor(bst/8)%16,s=bst%8,r=rt+pg[bar];beep(fq(r+tn[ar[s]]+12),.18,k=="n"?"triangle":"square",.07,1);if(s%4==0)beep(fq(r-12),.3,"sine",.14,1);if(mn&&s%2==1)beep(90,.05,"sawtooth",.06,1);bst++},sp)}
const PRICE={雷:200,光:400,闇:600};function own(k){return "火水木".includes(k)||!!(S.own&&S.own[k])}function buy(k){if(S.coins<PRICE[k])return fl("コイン不足","#ff6b6b");S.coins-=PRICE[k];S.own=S.own||{};S.own[k]=1;S.mon=k;save();monInfo()}
function monInfo(){const T={雷:"速攻型:次の一撃×1.5+コンボ+1",光:"支援型:HP15%回復+盤面再生成",闇:"契約型:HP10%を捧げ次の一撃×3",火:"攻撃型:スキルで次の一撃が2倍",水:"回復型:HPを立て直せる",木:"コンボ型:連鎖で倍率を伸ばす"};app.innerHTML=`<div class="row" style="flex:0"><button onclick="goTitle()" style="flex:0 0 90px">戻る</button><div style="align-self:center">モンスター情報 🪙${S.coins}</div></div>`+Object.keys(MON).map(k=>`<div class="card"><div class="mon" style="font-size:40px">${MON[k].e}</div><b>${MON[k].n}</b> [${k}] Lv${S.lv[k]} EXP ${(S.xp&&S.xp[k])||0}/${S.lv[k]*40}<br>HP ${100+S.lv[k]*20} / 攻撃×${(1+S.lv[k]*.05).toFixed(2)}<br>スキル:${MON[k].sk}<br><small>${T[k]}　有利:${ADV[k]||"-"} 不利:${Object.keys(ADV).find(x=>ADV[x]==k)||"-"}</small>${own(k)?"":`<br><button class="g" onclick="buy('${k}')">🪙${PRICE[k]}で仲間にする</button>`}</div>`).join("")}
function settings(){app.innerHTML=`<h1 style="font-size:26px;margin:20px 0">設定</h1><div class="card">BGM音量<input type="range" min="0" max="1" step=".1" value="${S.vb??.5}" oninput="S.vb=+this.value;save()" style="width:100%"></div><div class="card">効果音音量<input type="range" min="0" max="1" step=".1" value="${S.vs??1}" oninput="S.vs=+this.value;save();beep(660,.06)" style="width:100%"></div><button onclick="goTitle()">戻る</button>`}
