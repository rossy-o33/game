/* ===== v4: 特殊マス・4文字ボーナス・必殺ゲージ・図鑑・デイリー・進化 ===== */
const evo=k=>S.lv[k]>=20?2:S.lv[k]>=10?1:0;
const gi=()=>G.mode=="vs"?G.p:0;
const R=()=>(G&&G.rng)||Math.random;
function mulb(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const SPE={x2:"×2",cm:"🔗",hp:"💚",glow:"⭐",火:"🔥",水:"💧",木:"🌿",雷:"⚡",光:"✨",闇:"🌑"};
function spawn(){G.sp=G.sp||[];const r=R();for(let i=0;i<16;i++)if(!G.sp[i]&&r()<.15){const q=r();G.sp[i]=q<.18?"x2":q<.32?"cm":q<.44?"hp":["火","水","木","雷","光","闇"][r()*6|0]}}
const DEXC={"どうぶつ":"いぬ,ねこ,とり,さかな,くま,さる,うま,しか,とら,ぞう,きりん,らいおん,ひよこ,たこ,いか,かに,うさぎ,かえる,かめ,わに,らくだ,いるか,くじら,ふくろう,へび,ひつじ,やぎ,はと,すずめ,からす".split(","),"たべもの":"りんご,みかん,すし,ごはん,ぱん,たまご,おにぎり,ぶどう,すいか,めろん,みそ,さとう,ばなな,いちご,もも,なし,かき,うどん,そば,だんご,もち,ぷりん,おでん,てんぷら,からあげ,ぎょうざ".split(","),"しぜん":"さくら,みず,そら,ほし,かみなり,かぜ,ゆき,つき,うみ,やま,かわ,はな,くも,あめ,にじ,ひかり,ほのお,こおり,もり,いわ,たいよう,ふじさん,たいふう,ほしぞら".split(","),"のりもの":"くるま,でんしゃ,ひこうき,ふね,じてんしゃ,ばす,きしゃ,ばいく,ちかてつ,ろけっと".split(",")};
function dexAdd(w){S.dex=S.dex||{};if(S.dex[w])return;S.dex[w]=1;const n=Object.keys(S.dex).length;let t="";if(n%10==0){S.coins+=50;t="図鑑"+n+"語! 🪙+50"}S.dexr=S.dexr||{};for(const c in DEXC)if(!S.dexr[c]&&DEXC[c].every(x=>S.dex[x])){S.dexr[c]=1;S.coins+=200;t="📖「"+c+"」コンプ! 🪙+200"}save();if(t)setTimeout(()=>fl(t,"#ffd86b"),400)}
function dexScreen(){const all=Object.keys(S.dex||{}),oth=all.filter(x=>!Object.values(DEXC).some(l=>l.includes(x)));app.innerHTML=`<div class="row" style="flex:0"><button onclick="goTitle()" style="flex:0 0 90px">戻る</button><div style="align-self:center">言葉の図鑑 (${all.length}語)</div></div><div style="overflow:auto;flex:1;display:flex;flex-direction:column;gap:8px">`+Object.keys(DEXC).map(c=>{const f=DEXC[c].filter(x=>S.dex&&S.dex[x]);return `<div class="card"><b>${c}</b> ${f.length}/${DEXC[c].length}${S.dexr&&S.dexr[c]?" ✅":""}<br><small>${DEXC[c].map(x=>S.dex&&S.dex[x]?x:"？？").join(" ")}</small></div>`}).join("")+`<div class="card"><b>その他</b> ${oth.length}語<br><small>${oth.slice(-60).join(" ")}</small></div></div>`}
function ult(){if(lock||!G||G.over||(G.gg[gi()]||0)<100)return;G.gg[gi()]=0;lock=true;const a=S.mon;
 [523,659,784,1046,1318,1568].forEach((f,i)=>setTimeout(()=>beep(f,.2,"sawtooth",.14),i*80));
 app.classList.add("shake");setTimeout(()=>app.classList.remove("shake"),400);
 if(G.mode=="ch"){G.score+=300;lock=false;draw();fx(ACOL[a],"★必殺! +300");return}
 draw();fx(ACOL[a],"★必殺技!");
 setTimeout(()=>{
  if(G.mode=="vs"){const o=1-G.p;G.hp[o]=Math.max(0,G.hp[o]-250);lock=false;if(G.hp[o]<=0){G.over=true;clearInterval(timer);return end(`プレイヤー${G.p+1}の勝利!`)}G.p=o;handover();return}
  const s=G.st,d=Math.round(G.eMax*.35*am(a,s.attr)*(1+evo(a)*.15));G.eHP=Math.max(0,G.eHP-d);sfx.hit();draw();fl(d,ACOL[a]);
  if(G.eHP<=0){G.over=true;clearInterval(timer);lock=false;sfx.win();S.clear.includes(s.n)||S.clear.push(s.n);S.coins+=s.reward;const xp=15+s.n*4+(s.boss?60:0),lu=addXp(xp),ch=chest(s);save();return end(`勝利!<br>🪙+${s.reward} ✨EXP+${xp}${lu}${ch}`,s.n)}
  setTimeout(enemyTurn,500)},700)}
function potion(){if(lock||!G||G.over||!(S.items&&S.items.potion>0))return;S.items.potion--;G.pHP=Math.min(G.pMax,G.pHP+Math.round(G.pMax*.4));save();fl("回復","#58d68d");sfx.ok();draw()}
function updSel(){const g=document.getElementById("grid");if(!g)return;[...g.children].forEach((t,i)=>{const k=G.sel.indexOf(i);t.classList.toggle("on",k>=0);let b=t.querySelector("b");if(k>=0){if(!b){b=document.createElement("b");t.appendChild(b)}b.textContent=k+1}else if(b)b.remove()});document.getElementById("sel").textContent=G.sel.map(i=>G.b[i]).join("")||"…";const ok=document.querySelector('button[onclick="submit()"]');if(ok){ok.disabled=G.sel.length<2;ok.textContent="決定 ("+G.sel.length+")"}}
