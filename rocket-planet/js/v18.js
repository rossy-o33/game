/* ===== v18: ガチャ演出(カプセル→開封→結果カード)とガチャ画面 ===== */
function gachaPull(n){const c=n==10?GP.c10:GP.c1;if(S.coins<c){fl("コイン不足","#ff6b6b");return}S.coins-=c;const r=[];for(let i=0;i<n;i++)r.push(gachaRoll());save();gachaScreen();gachaShow(r,()=>gachaScreen(r))}

function gachaShow(res,done){
 const rare=res.some(x=>x.rare),ten=res.length>1,T=[];let closed=false,phase="cap";
 const at=(f,ms)=>T.push(setTimeout(()=>{if(!closed)f()},ms));
 const ov=document.createElement("div");ov.className="gov";
 ov.innerHTML=`<div class="grays"></div><div class="gcap wob"><div class="gtp"></div><div class="gbt"></div><div class="gglow"></div></div><div class="gres"></div><div class="gflash"></div><button class="gskip">スキップ ▶</button>`;
 app.appendChild(ov);
 const q=s=>ov.querySelector(s),resEl=q(".gres"),flash=()=>{const f=q(".gflash");f.classList.remove("on");void f.offsetWidth;f.classList.add("on")};
 const pts=(n,list)=>{for(let i=0;i<n;i++){const d=document.createElement("span"),a=Math.random()*6.283,r=90+Math.random()*170;d.className="gpt";d.textContent=list[i%list.length];d.style.setProperty("--dx",Math.round(Math.cos(a)*r)+"px");d.style.setProperty("--dy",Math.round(Math.sin(a)*r)+"px");ov.appendChild(d);setTimeout(()=>d.remove(),1100)}};
 const chime=()=>[784,988,1175,1568].forEach((f,i)=>setTimeout(()=>beep(f,.18,"triangle",.16),i*70));
 const fanfare=()=>[523,659,784,1046,1318,1568,2093].forEach((f,i)=>setTimeout(()=>beep(f,.22,"triangle",.18),i*95));
 const close=()=>{if(closed)return;closed=true;T.forEach(clearTimeout);ov.remove();done&&done()};
 const showOk=()=>{phase="done";const s=q(".gskip");if(s)s.style.display="none";const b=document.createElement("button");b.className="g gok";b.textContent="OK";b.onclick=close;resEl.appendChild(b)};
 /* 1) カプセルが落ちて揺れる。レアなら途中で金色に光る */
 [150,420,650,850,1010,1150,1270,1380,1480,1570,1650,1720,1790,1850,1910].forEach((t,i)=>at(()=>beep(200+i*32,.05,"square",.07),t));
 at(()=>{beep(300,.25,"sawtooth",.08)},60);
 if(rare)at(()=>{q(".gtp").classList.add("gold");ov.classList.add("rare");flash();beep(1175,.25,"triangle",.14)},1350);
 /* 2) 開封 */
 const burst=()=>{ov.classList.add("open");flash();chime();pts(rare?26:16,rare?["✨","⭐","🌟"]:["✨","💫"])};
 const reveal=()=>{ov.classList.add("shown");
  if(!ten){const x=res[0];resEl.innerHTML=`<div class="gbig ${x.rare?"rr":""}"><div class="gem">${x.e}</div><div class="gnm">${x.n}</div><div class="gtg">${x.rare?"✨ RARE ✨ ":""}${x.tag}</div></div>`;
   if(x.rare){fanfare();confetti();pts(24,["✨","⭐","🌟"])}else beep(880,.15,"triangle",.14);phase="done";at(showOk,600);return}
  resEl.innerHTML=`<div class="gten">${res.map(x=>`<div class="gc ${x.rare?"rr":""}"><div class="gci"><div class="gf">?</div><div class="gb"><div class="gem">${x.e}</div><div class="gnm">${x.n}</div><div class="gtg">${x.rare?"RARE":""}</div></div></div></div>`).join("")}</div>`;
  phase="flip";const cards=[...ov.querySelectorAll(".gc")];let t=500;
  res.forEach((x,i)=>{if(x.rare)t+=450;at(()=>{cards[i].classList.add("flip");if(x.rare){fanfare();flash();pts(14,["✨","⭐"])}else beep(600+i*45,.08,"triangle",.12)},t);t+=x.rare?750:300});
  at(showOk,t+200)};
 at(burst,2000);at(reveal,2350);
 /* スキップ: 演出を飛ばして結果を見せる */
 q(".gskip").onclick=()=>{if(phase=="done"||closed)return;T.forEach(clearTimeout);T.length=0;
  if(phase=="cap"){ov.classList.add("open");reveal();
   if(ten){T.forEach(clearTimeout);T.length=0;[...ov.querySelectorAll(".gc")].forEach(c=>c.classList.add("flip"));showOk()}}
  else if(phase=="flip"){[...ov.querySelectorAll(".gc")].forEach(c=>c.classList.add("flip"));showOk()}};
}

/* ---- ガチャ画面(見た目を整理) ---- */
function gachaScreen(res){const rares=Object.keys(CH).filter(k=>CH[k].r),p=Math.min(GP.pity,S.gp||0);
 app.innerHTML=`<div class="row" style="flex:0"><button onclick="pouchScreen()" style="flex:0 0 90px">戻る</button><div style="align-self:center;text-align:right">🪙${S.coins}</div></div>
 <div class="gbanner">🎰 ふしぎなカプセル</div>
 <div class="card" style="font-size:13px;line-height:1.7;flex:0 0 auto"><b style="color:#ffd86b">✨ レア ${Math.round(GP.rare*100)}%</b><br>${rares.map(k=>`<span style="${S.ch&&S.ch[k]?"opacity:.55":""}">${CH[k].e}${CH[k].n}${S.ch&&S.ch[k]?"✅":""}</span>`).join("<br>")}<hr style="border:0;border-top:1px solid #fff3;margin:6px 0">はずれ枠:🔄シャッフル・🪄変換の杖・🧭羅針盤<br>レアのダブりは🪙300になります</div>
 <div class="card" style="flex:0 0 auto;font-size:12px">レア確定まで ${p} / ${GP.pity}<div class="bar" style="margin-top:4px"><i style="width:${Math.round(p/GP.pity*100)}%;background:linear-gradient(#ffe27a,#ffb300)"></i></div></div>
 <button class="g" onclick="gachaPull(1)" style="flex:0 0 auto">1回 🪙${GP.c1}</button>
 <button class="s" onclick="gachaPull(10)" style="flex:0 0 auto">10連 🪙${GP.c10}(10%OFF)</button>`
 +(res?`<div class="card" style="font-size:15px;line-height:1.8;flex:0 0 auto"><b>結果</b><br>${res.map(x=>x.rare?`<span style="color:#ffd86b;font-weight:800">✨レア! ${x.t}</span>`:x.t).join("<br>")}</div>`:"")}
