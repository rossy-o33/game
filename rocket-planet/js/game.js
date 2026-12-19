/* ===== 状態 ===== */
let G=null,lock=false,timer=null,tleft=0;
const app=$=document.getElementById("app");
const h=(t,c,x="")=>`<${t} class="${c}" ${x}`;
function goTitle(){app.classList.remove("defeat");clearInterval(timer);bgm(null);G=null;
 app.innerHTML=`<h1>WORD MONSTERS</h1><div class="sub">言葉を作って、モンスターと戦え!</div>
 <div class="card"><div class="mon">${MON[S.mon].e}</div><div style="text-align:center">相棒:${MON[S.mon].n}${["","★","★★"][evo(S.mon)]}(Lv${S.lv[S.mon]} EXP ${(S.xp&&S.xp[S.mon])||0}/${S.lv[S.mon]*40}) 🪙${S.coins}</div>
 <div class="row" style="margin-top:8px">${Object.keys(MON).filter(own).map(k=>`<button class="${k==S.mon?"g":""}" onclick="S.mon='${k}';save();goTitle()">${MON[k].e}</button>`).join("")}</div>
 <div style="font-size:13px;text-align:center;margin-top:6px">スキル:${MON[S.mon].sk}<br>言葉ボーナス: 攻撃+${Math.round((WB().atk-1)*100)}% HP+${Math.round((WB().hp-1)*100)}% (${Object.keys(S.dex||{}).length}語)</div></div>
 <button class="g" onclick="stageSel()">⚔️ ストーリー</button>
 <button onclick="pouchScreen()" style="background:linear-gradient(#ffb347,#e08a00);box-shadow:0 4px 0 #8a5300">🎒 持ち物・ガチャ</button>
 <button class="s" onclick="vsSel()">👥 対戦(2〜4人)</button>
 <button onclick="startChallenge(0)">⏱ チャレンジ ハイスコア ${S.best5||0}</button>
 <button onclick="startChallenge(1)">📅 デイリー(同じ初期盤面) ${S.dly5&&S.dly5.d==new Date().toISOString().slice(0,10)?"本日 "+S.dly5.s:"未挑戦"}</button>
 <div class="row"><button onclick="monInfo()">📖 仲間</button><button onclick="settings()">⚙ 設定</button><button onclick="dexScreen()">📚 図鑑</button><button onclick="dictScreen()">🔎 辞書</button></div>
 <button onclick="if(confirm('セーブを消去しますか?')){localStorage.removeItem(SV);load();goTitle()}" style="background:#444;box-shadow:0 4px 0 #222">データ初期化</button><div style="font-size:11px;opacity:.6;text-align:center">辞書: SudachiDict (Apache License 2.0) / v19</div>`}
function stageSel(){const un=Math.min(100,S.clear.length?Math.max(...S.clear)+1:1);
 app.innerHTML=`<div class="row" style="flex:0"><button onclick="goTitle()" style="flex:0 0 90px">戻る</button><div style="align-self:center;text-align:center">ステージ選択 (解放 ${un}/100)</div><button onclick="statsScreen()" style="flex:0 0 60px">📊</button></div>
 <div class="stages">${Array.from({length:100},(_,i)=>{const n=i+1,st=stage(n);return `<button class="${S.clear.includes(n)?"c":n%10==0?"g":""}" ${n>un?"disabled":""} onclick="startStory(${n})">${n%10==0?"👑":""}${n}</button>`}).join("")}</div>`}
function mk(mode,n){app.classList.remove("defeat");const N0=NSZ;const b=fill(Array(N0*N0).fill(null));
 G={mode,b,sel:[],used:new Set(),combo:0,turn:0,pow:1,cd:0,coin:0,score:0,pHP:Math.round((100+S.lv[S.mon]*20)*WB().hp),over:false};G.pMax=G.pHP;G.N=N0;G.gg=[0,0];G.sp=[];spawn();
 if(mode=="story"){G.st=stage(n);G.eHP=G.eMax=G.st.hp}
 if(mode=="vs"){G.np=VSN;G.hp=Array(VSN).fill(1000);G.p=0;G.tg=1;G.gg=[0,0,0,0];G.vit=Array.from({length:VSN},()=>VIK[Math.random()*VIK.length|0]);G.viu=Array(VSN).fill(false);G.sh=Array(VSN).fill(false);G.dbl=false}
 if(mode=="ch"){G.tl=60}}
function startStory(n){mk("story",n);const s=G.st;G.assist=Math.min(.3,Math.max(0,((S.fl||{})[n]||0)-1)*.1);G.t0=Date.now();rec(n,"try");if(s.boss)[80,70,60].forEach((f,i)=>setTimeout(()=>beep(f,.4,"sawtooth",.3),i*250));
 app.innerHTML=`<div class="ov" onclick="bt()"><div class="${s.boss?"boss":""}" style="font-size:${s.boss?34:22}px">${s.boss?"⚠️ BOSS ⚠️":"STAGE "+s.n}</div><div class="mon ${s.boss?"boss":""}" style="font-size:${s.boss?84:56}px">${s.name.split(" ").pop()}</div><div style="font-size:16px">${s.area} / 属性:${s.attr}<br>能力:${ABIL[s.ab][0]} + ${MOD[s.md][0]}<br>${s.tip}${charmLine()}${G.assist?`<br>🛡負けが続いたので、敵の攻撃を${Math.round(G.assist*100)}%弱めています`:""}</div><button>戦う</button></div>`;window.bt=()=>{bgm(s.boss?"b":"n");draw();if(s.md==1)setTimeout(enemyTurn,900);if(TL(s))tick(TL(s),enemyTurn)}}
function startVs(n){VSN=n||2;mk("vs");bgm("v");G.pHP=0;G.bt=1;handover()}
function startChallenge(dl,sz){NSZ=sz||5;mk("ch");G.rule=dl?0:Math.random()*4|0;if(dl){G.daily=1;G.rng=mulb(+new Date().toISOString().slice(0,10).replace(/-/g,""));G.sp=[];G.b=fill(Array(G.N*G.N).fill(null));spawn()}bgm("v");draw();clearInterval(timer);tleft=60;timer=setInterval(()=>{tleft--;const e=document.getElementById("tm");if(e)e.textContent="⏱"+tleft;if(tleft<=0){clearInterval(timer);G.over=true;const sk=G.N==5?"5":"";if(G.daily){const dd=new Date().toISOString().slice(0,10),o=S["dly"+sk];if(!o||o.d!=dd||G.score>o.s)S["dly"+sk]={d:dd,s:G.score};save()}else if(G.score>(S["best"+sk]||0)){S["best"+sk]=G.score;save()}end(`タイムアップ!<br>スコア ${G.score}<br>${G.score>=(G.N==5?S.best5:S.best)?"ハイスコア!":""}`)}},1000)}
function tick(sec,fn){clearInterval(timer);tleft=sec;timer=setInterval(()=>{tleft--;const e=document.getElementById("tm");if(e)e.textContent="⏱"+tleft;if(tleft<=0){clearInterval(timer);if(!G.over&&!lock)fn()}},1000)}
function alive(){return G.hp.map((x,i)=>x>0?i:-1).filter(i=>i>=0)}
function nextAlive(p){for(let k=1;k<=G.np;k++){const q=(p+k)%G.np;if(G.hp[q]>0)return q}return p}
function handover(){clearInterval(timer);G.sel=[];G.tg=nextAlive(G.p);app.innerHTML=`<div class="ov"><div>プレイヤー${G.p+1}の番</div><div style="font-size:15px">${G.hp.map((x,i)=>"P"+(i+1)+" HP "+x).join(" / ")}<br>画面を渡してください</div><div style="font-size:15px">${G.viu&&G.viu[G.p]?"アイテム: 使用済み":"アイテム: "+VI[G.vit[G.p]].slice(0,3).join(" ")}</div><button class="g" onclick="draw();tick(30,vsPass)">準備OK</button></div>`}
function vsPass(){G.dbl=false;G.cv=false;G.p=nextAlive(G.p);handover()}
function setTg(i){if(!G||G.mode!="vs"||i==G.p||G.hp[i]<=0)return;G.tg=i;draw()}
function vsHit(d){if(G.dbl){d*=2;G.dbl=false}const cap=(G.vsT||0)<G.np?BAL.vsCap1:BAL.vsCap;G.vsT=(G.vsT||0)+1;if(d>cap){d=cap;fl("ダメージ上限 "+cap,"#ffd86b")}let o=G.tg;if(o==G.p||G.hp[o]<=0)o=nextAlive(G.p);if(G.sh&&G.sh[o]){d=Math.round(d/2);G.sh[o]=false}G.hp[o]=Math.max(0,G.hp[o]-d);lock=false;if(alive().length<=1){G.over=true;clearInterval(timer);return end(`プレイヤー${alive()[0]+1}の勝利!`)}vsPass()}
