/* ===== v4: 特殊マス・4文字ボーナス・必殺ゲージ・図鑑・デイリー・進化 ===== */
const evo=k=>S.lv[k]>=20?2:S.lv[k]>=10?1:0;
const gi=()=>G.mode=="vs"?G.p:0;
const R=()=>(G&&G.rng)||Math.random;
function mulb(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const SPE={x2:"×2",cm:"🔗",hp:"💚",glow:"⭐",火:"🔥",水:"💧",木:"🌿",雷:"⚡",光:"✨",闇:"🌑"};
function spawn(){G.sp=G.sp||[];const r=R();for(let i=0;i<G.N*G.N;i++)if(!G.sp[i]&&r()<(G.N==5?.075:.15)){const q=r();G.sp[i]=q<.18?"x2":q<.32?"cm":q<.44?"hp":["火","水","木","雷","光","闇"][r()*6|0]}}
const DEXC={"どうぶつ":"いぬ,ねこ,とり,さかな,くま,さる,うま,しか,とら,ぞう,きりん,らいおん,ひよこ,たこ,いか,かに,うさぎ,かえる,かめ,わに,らくだ,いるか,くじら,ふくろう,へび,ひつじ,やぎ,はと,すずめ,からす".split(","),"たべもの":"りんご,みかん,すし,ごはん,ぱん,たまご,おにぎり,ぶどう,すいか,めろん,みそ,さとう,ばなな,いちご,もも,なし,かき,うどん,そば,だんご,もち,ぷりん,おでん,てんぷら,からあげ,ぎょうざ".split(","),"しぜん":"さくら,みず,そら,ほし,かみなり,かぜ,ゆき,つき,うみ,やま,かわ,はな,くも,あめ,にじ,ひかり,ほのお,こおり,もり,いわ,たいよう,ふじさん,たいふう,ほしぞら".split(","),"のりもの":"くるま,でんしゃ,ひこうき,ふね,じてんしゃ,ばす,きしゃ,ばいく,ちかてつ,ろけっと".split(",")};
function dexAdd(w){S.dex=S.dex||{};if(S.dex[w]){S.dex[w]++;return}S.dex[w]=1;const n=Object.keys(S.dex).length;let t="";if(n%10==0){S.coins+=50;t="図鑑"+n+"語! 🪙+50"}S.dexr=S.dexr||{};for(const c in DEXC)if(!S.dexr[c]&&DEXC[c].every(x=>S.dex[x])){S.dexr[c]=1;S.coins+=200;t="📖「"+c+"」コンプ! 🪙+200"}save();if(t)setTimeout(()=>fl(t,"#ffd86b"),400)}
function dexScreen(){const all=Object.keys(S.dex||{}),oth=all.filter(x=>!Object.values(DEXC).some(l=>l.includes(x)));app.innerHTML=`<div class="row" style="flex:0"><button onclick="goTitle()" style="flex:0 0 90px">戻る</button><div style="align-self:center">言葉の図鑑 (${all.length}語)</div></div><div style="overflow:auto;flex:1;display:flex;flex-direction:column;gap:8px">`+Object.keys(DEXC).map(c=>{const f=DEXC[c].filter(x=>S.dex&&S.dex[x]);return `<div class="card"><b>${c}</b> ${f.length}/${DEXC[c].length}${S.dexr&&S.dexr[c]?" ✅":""}<br><small>${DEXC[c].map(x=>S.dex&&S.dex[x]?x:"？？").join(" ")}</small></div>`}).join("")+`<div class="card"><b>その他</b> ${oth.length}語<br><small>${oth.slice(-60).join(" ")}</small></div></div>`}
const VI={dbl:["⚔️","ダブル","この手のダメージ2倍"],sh:["🛡","シールド","次に受けるダメージ半減"],shuf:["🔄","シャッフル","盤面を作り直す"],conv:["🪄","変換","なぞった文字を変換"],time:["⏱","延長","制限時間+15秒"]},VIK=Object.keys(VI);
function vib(){if(!G||!G.vit)return"";const k=G.vit[G.p],used=G.viu[G.p];return `<button onclick="useVi()" ${used?"disabled":""} style="flex:2${(G.cv&&k=="conv")?";background:#ffb347":""}">${used?"アイテム使用済み":VI[k][0]+" "+VI[k][1]+"("+VI[k][2]+")"}</button>`}
function useVi(){if(lock||!G||G.over||G.mode!="vs"||G.viu[G.p])return;const k=G.vit[G.p];
 if(k=="conv"){G.cv=!G.cv;G.sel=[];draw();msg(G.cv?"🪄 変換したい文字をなぞって、指を離してください":"");return}
 if(k=="shuf"){G.sel=[];G.b=fill(Array(G.N*G.N).fill(null));G.sp=[];spawn()}
 else if(k=="dbl")G.dbl=true;
 else if(k=="sh")G.sh[G.p]=true;
 else if(k=="time")tleft+=15;
 G.viu[G.p]=true;sfx.ok();draw();fx("#ffd86b",VI[k][0])}
function gravity(){const N=G.N,b=G.b,sp=G.sp||(G.sp=[]),drop=Array(N*N).fill(0);
 for(let x=0;x<N;x++){const keep=[];for(let y=N-1;y>=0;y--){const i=y*N+x;if(b[i])keep.push({c:b[i],s:sp[i],y})}
  let y=N-1;for(const k of keep){const i=y*N+x;b[i]=k.c;sp[i]=k.s||null;drop[i]=y-k.y;y--}
  const nn=y+1;for(;y>=0;y--){const i=y*N+x;b[i]=null;sp[i]=null;drop[i]=nn}}
 setTimeout(()=>{if(G)G.fall=null},60);return drop}
let VSN=2,NSZ=5;
function chSel(dl){app.innerHTML=`<h1 style="font-size:24px;margin:20px 0">${dl?"デイリー":"チャレンジ"}</h1><button class="s" onclick="startChallenge(${dl},4)">4×4(標準)</button><button class="g" onclick="startChallenge(${dl},5)">5×5(言葉が見つけやすい / ボーナスは5文字から)</button><button onclick="goTitle()" style="background:#444;box-shadow:none">戻る</button><div class="card" style="font-size:13px">5×5は文字が25個。長い言葉のボーナス判定が1文字ぶん厳しくなり、特殊マスは少なめです。ハイスコアは別々に記録されます。</div>`}
function flickSubmit(){if(!G)return;if(G.over||lock){G.sel=[];return}
 if(G.cv){const c=applyConv();G.sel=[];if(c){G.cv=false;if(G.mode=="vs")G.viu[G.p]=true;else{S.items.conv--;save()}sfx.ok();draw();fx("#c39bd3","🪄")}else{draw();msg("変換できる文字がありません。もう一度なぞってください")}return}
 submit();if(G&&G.sel.length&&!G.over&&!lock){G.sel=[];draw()}}
const CV={};["かが","きぎ","くぐ","けげ","こご","さざ","しじ","すず","せぜ","そぞ","ただ","てで","とど","はばぱ","ひびぴ","ふぶぷ","へべぺ","ほぼぽ","つっ","やゃ","ゆゅ","よょ","あぁ","いぃ","うぅ","えぇ","おぉ"].forEach(c=>{for(let i=0;i<c.length;i++)CV[c[i]]=c[(i+1)%c.length]});
function ib(k,e,fn){const n=(S.items&&S.items[k])||0;return `<button onclick="${fn}" ${n>0?"":"disabled"}>${e}×${n}</button>`}
function itemBtns(m){if(m=="vs")return vib();return (m=="story"?ib("potion","🧪","potion()")+ib("bomb","💣","useItem('bomb')")+ib("elixir","🧴","useItem('elixir')"):"")+ib("shuf","🔄","useShuf()")+ib("conv","🪄","useConv()")}
function useShuf(){if(lock||!G||G.over||!(S.items&&S.items.shuf>0))return;S.items.shuf--;G.sel=[];G.b=fill(Array(G.N*G.N).fill(null));G.sp=[];spawn();save();sfx.ok();draw();fx("#7fd8ff","🔄")}
function useConv(){if(lock||!G||G.over||!(S.items&&S.items.conv>0))return;G.cv=!G.cv;G.sel=[];draw();msg(G.cv?"🪄 変換したい文字をなぞって、指を離してください":"")}
function applyConv(){let c=0;G.sel.forEach(i=>{const n=CV[G.b[i]];if(n){G.b[i]=n;c++}});return c}
function askQuit(){if(lock||!G)return;const o=document.createElement("div");o.className="ov";o.id="qo";o.innerHTML=`<div>ゲームをやめますか?</div><div class="row" style="width:80%"><button onclick="document.getElementById('qo').remove()">続ける</button><button onclick="goTitle()" style="background:#444;box-shadow:none">やめる</button></div>`;app.appendChild(o)}
function vsSel(){app.innerHTML=`<h1 style="font-size:24px;margin:20px 0">対戦人数</h1><button class="s" onclick="startVs(2)">👥 2人</button><button class="s" onclick="startVs(3)">👥 3人</button><button class="s" onclick="startVs(4)">👥 4人</button><button onclick="goTitle()" style="background:#444;box-shadow:none">戻る</button><div class="card" style="font-size:13px">順番に端末を回して遊びます。攻撃する相手は、上の枠をタップして選べます(🎯)。最後の1人が勝ちです。</div>`}
const SHOP=[["potion","🧪","回復薬",30,"戦闘中にHPを40%回復します(ストーリー)。ターンは消費しません。"],["bomb","💣","爆弾",50,"敵の最大HPの15%のダメージを与えます。倒し切ることはできません(ストーリー)。"],["elixir","🧴","エリクサー",120,"HPを全回復します(ストーリー)。"],["shuf","🔄","シャッフル",40,"盤面を作り直します(ストーリー・チャレンジ)。"],["conv","🪄","変換の杖",40,"押したあと、変換したい文字をなぞって指を離すと変換されます。か→が、は→ば→ぱ、つ→っ、あ→ぁ など。"]];
let SHSEL=null;
function shopSel(k){SHSEL=k;shopScreen()}
function shopScreen(){const it=SHOP.find(x=>x[0]==SHSEL);app.innerHTML=`<div class="row" style="flex:0"><button onclick="monInfo()" style="flex:0 0 90px">戻る</button><div style="align-self:center">ショップ 🪙${S.coins}</div></div>`+SHOP.map(([k,e,n,p])=>`<button onclick="shopSel('${k}')" class="${k==SHSEL?"g":""}" style="display:flex;justify-content:space-between;text-align:left;flex:0 0 auto"><span>${e} ${n}</span><span>所持${(S.items&&S.items[k])||0} / 🪙${p}</span></button>`).join("")+(it?`<div class="card" style="font-size:14px;line-height:1.6;flex:0 0 auto"><b>${it[1]} ${it[2]}</b>(🪙${it[3]})<br>${it[4]}<br><button class="g" onclick="buyItem('${it[0]}',${it[3]})" style="margin-top:8px;width:100%">🪙${it[3]}で買う</button></div>`:`<div class="card" style="font-size:13px;flex:0 0 auto">アイテムをタップすると、説明が出ます。</div>`)}
function buyItem(k,p){if(S.coins<p)return fl("コイン不足","#ff6b6b");S.coins-=p;S.items=S.items||{potion:0};S.items[k]=(S.items[k]||0)+1;save();shopScreen()}
const WB=()=>{const n=Object.keys(S.dex||{}).length;return{n,atk:1+Math.min(.6,Math.floor(n/5)*.01),hp:1+Math.min(.6,Math.floor(n/10)*.01)}};
const pdef=()=>3+S.lv[S.mon]*2+evo(S.mon)*5;
function rec(n,k,v){S.st=S.st||{};const r=S.st[n]=S.st[n]||{t:0,c:0,ms:0,w:{}};if(k=="try")r.t++;if(k=="clear")r.c++;if(k=="ms")r.ms+=v}
function recW(w){if(!G||G.mode!="story")return;S.st=S.st||{};const r=S.st[G.st.n]=S.st[G.st.n]||{t:0,c:0,ms:0,w:{}};r.w[w]=(r.w[w]||0)+1}
function finishRec(win){if(!G||!G.st)return;rec(G.st.n,"ms",Date.now()-(G.t0||Date.now()));if(win)rec(G.st.n,"clear");save()}
function condOk(s){return s.cc==0||(s.cc==1&&(G.c4||0)>=s.ck)||(s.cc==2&&(G.words||0)<=s.lim)||(s.cc==3&&(G.maxC||0)>=3)||(s.cc==4&&G.pHP>=G.pMax*.5)}
function winStage(s){G.over=true;clearInterval(timer);lock=false;const ok=condOk(s);finishRec(ok);
 if(!ok){sfx.ng();S.coins+=Math.floor(s.reward/3);save();return end(`撃破したが条件未達成<br><small>条件: ${s.cond}</small>`,s.n,2)}
 sfx.win();S.clear.includes(s.n)||S.clear.push(s.n);S.coins+=s.reward;const xp=15+s.n*4+(s.boss?60:0),lu=addXp(xp),ch=chest(s);save();return end(`勝利!<br>🪙+${s.reward} ✨EXP+${xp}${lu}${ch}`,s.n)}
function proj(e,down){const d=document.createElement("div");d.className="proj";d.textContent=e;if(down)d.style.cssText="top:16%;--dy:300px";app.appendChild(d);setTimeout(()=>d.remove(),600)}
function dictScreen(q){q=q||"";const all=Object.entries(S.dex||{}).sort((a,b)=>b[1]-a[1]),w=WB();
 const hit=q?(DSET.has(q)?"✅「"+q+"」は辞書にあります"+(S.dex&&S.dex[q]?"(使用"+S.dex[q]+"回)":""):"❌「"+q+"」は辞書にありません"):"";
 app.innerHTML=`<div class="row" style="flex:0"><button onclick="goTitle()" style="flex:0 0 90px">戻る</button><div style="align-self:center;font-size:14px">辞書 登録${DICT.length}語 / 使用${all.length}語</div></div><div class="card"><div class="row"><input id="dq" value="${q}" placeholder="言葉を調べる(ひらがな)" onkeydown="if(event.key=='Enter')dictScreen(this.value.trim())" style="flex:3;min-width:0;padding:10px;border-radius:10px;border:0;font-size:16px"><button onclick="dictScreen(document.getElementById('dq').value.trim())" style="flex:1">検索</button></div><div style="margin-top:6px;font-size:13px">${hit}</div></div><div class="card" style="font-size:13px">言葉ボーナス(使った言葉の数): 攻撃+${Math.round((w.atk-1)*100)}% / HP+${Math.round((w.hp-1)*100)}%<br>5語ごとに攻撃+1%、10語ごとにHP+1%(上限+60%)</div><div class="scr" style="overflow:auto;flex:1;font-size:14px;line-height:1.7"><b>使った言葉(回数順)</b><br>${all.slice(0,200).map(([k,c])=>k+"×"+c).join("　")||"まだありません"}</div>`}
function statsScreen(){const o=S.st||{},ks=Object.keys(o).map(Number).sort((a,b)=>a-b);app.innerHTML=`<div class="row" style="flex:0"><button onclick="stageSel()" style="flex:0 0 90px">戻る</button><div style="align-self:center">ステージ記録</div></div><div class="scr" style="overflow:auto;flex:1;display:flex;flex-direction:column;gap:6px">${ks.map(n=>{const r=o[n],top=Object.entries(r.w).sort((a,b)=>b[1]-a[1]).slice(0,3).map(x=>x[0]).join("・");return `<div class="card" style="font-size:13px"><b>ST${n}</b> 挑戦${r.t} / クリア率${r.t?Math.round(r.c/r.t*100):0}% / 平均${r.t?Math.round(r.ms/r.t/1000):0}秒<br>よく使う: ${top||"-"}</div>`}).join("")||"まだ記録がありません"}</div>`}
function ult(){if(lock||!G||G.over||(G.gg[gi()]||0)<100)return;G.gg[gi()]=0;lock=true;const a=S.mon;
 [523,659,784,1046,1318,1568].forEach((f,i)=>setTimeout(()=>beep(f,.2,"sawtooth",.14),i*80));
 app.classList.add("shake");setTimeout(()=>app.classList.remove("shake"),400);
 if(G.mode=="ch"){G.score+=300;lock=false;draw();fx(ACOL[a],"★必殺! +300");return}
 draw();fx(ACOL[a],"★必殺技!");
 setTimeout(()=>{
  if(G.mode=="vs"){vsHit(250);return}
  const s=G.st,d=Math.round(G.eMax*.35*am(a,s.attr)*(1+evo(a)*.15));G.eHP=Math.max(0,G.eHP-d);sfx.hit();draw();fl(d,ACOL[a]);
  if(G.eHP<=0)return winStage(s);
  setTimeout(enemyTurn,500)},700)}
function potion(){if(lock||!G||G.over||!(S.items&&S.items.potion>0))return;S.items.potion--;G.pHP=Math.min(G.pMax,G.pHP+Math.round(G.pMax*.4));save();fl("回復","#58d68d");sfx.ok();draw()}
function updSel(){const g=document.getElementById("grid");if(!g)return;[...g.children].forEach((t,i)=>{const k=G.sel.indexOf(i);t.classList.toggle("on",k>=0);let b=t.querySelector("b");if(k>=0){if(!b){b=document.createElement("b");t.appendChild(b)}b.textContent=k+1}else if(b)b.remove()});document.getElementById("sel").textContent=G.sel.map(i=>G.b[i]).join("")||"…";const ok=document.querySelector('button[onclick="submit()"]');if(ok){ok.disabled=G.sel.length<2;ok.textContent="決定 ("+G.sel.length+")"}}
