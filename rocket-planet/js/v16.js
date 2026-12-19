/* ===== v16: 持ち物(石・宝珠)・ガチャ・羅針盤・開始マス ===== */
/* 持ち物: r=0 はショップで購入、r=1 はレア(ガチャ限定)。出撃前に1つだけ装備(ストーリーのみ有効) */
const CH={
 daku:{e:"🪨",n:"濁点の石",p:200,r:0,d:"が・ざ・だ・ば行など、濁音の文字が盤面に出やすくなります。"},
 kome:{e:"🔹",n:"小文字の石",p:200,r:0,d:"ゃ・ゅ・ょ・っ が盤面に出やすくなります。"},
 vow:{e:"🌱",n:"母音の石",p:150,r:0,d:"あ・い・う・え・お が盤面に出やすくなります。"},
 heal:{e:"💚",n:"癒しの石",p:250,r:0,d:"開始時に、💚回復マスがさらに2つ置かれます。"},
 elem:{e:"🔮",n:"属性の石",p:250,r:0,d:"開始時に、相棒と同じ属性のマスが2つ置かれます。同じ属性を2つ通ると×1.3です。"},
 star:{e:"🌟",n:"星の宝珠",r:1,d:"開始時に、⭐マスが3つ置かれます。⭐を通ると×1.3です。"},
 chain:{e:"🔗",n:"連鎖の宝珠",r:1,d:"開始時に、🔗マスが3つ置かれます。通るとコンボ+2です。"},
 long:{e:"📜",n:"長文の宝珠",r:1,d:"5文字以上の言葉が、盤面に常に2つ以上並びやすくなります。"}};
const curCh=()=>S.charm&&S.ch&&S.ch[S.charm]&&CH[S.charm]?S.charm:null;
function charmLine(){const k=curCh();return k?"<br>持ち物:"+CH[k].e+CH[k].n:""}

/* ---- ストーリー開始時の特殊マス(💚3つ+持ち物の効果) ---- */
function placeSp(k,n){const fr=[...Array(G.N*G.N).keys()].filter(i=>!G.sp[i]);for(let j=0;j<n&&fr.length;j++){const q=Math.random()*fr.length|0;G.sp[fr[q]]=k;fr.splice(q,1)}}
function applyStart(){if(!G||G.mode!="story")return;G.sp=G.sp||[];placeSp("hp",3);const c=curCh();
 if(c=="heal")placeSp("hp",2);if(c=="elem")placeSp(S.mon,2);if(c=="star")placeSp("glow",3);if(c=="chain")placeSp("cm",3)}
const mk0=mk;mk=function(mode,n){CHM=(mode=="story")?curCh():null;VSB=(mode=="vs");mk0(mode,n);applyStart()};

/* ---- 🧭 羅針盤: 5文字以上の言葉の「最初のマス」を光らせる ---- */
function findLongStart(){const N=G.N,b=G.b,u=G.used,cand=new Set();
 const dfs=(i,s,vis,st)=>{s+=b[i];if(!LP.has(s))return;if(s.length>=5&&LSET.has(s)&&!u.has(s))cand.add(st);if(s.length>=7)return;vis.add(i);const y=(i/N)|0,x=i%N;
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dy&&!dx)continue;const yy=y+dy,xx=x+dx;if(yy<0||yy>=N||xx<0||xx>=N)continue;const j=yy*N+xx;if(!vis.has(j))dfs(j,s,vis,st)}vis.delete(i)};
 for(let i=0;i<b.length;i++)dfs(i,"",new Set(),i);const a=[...cand];return a.length?a[Math.random()*a.length|0]:-1}
function useHint(){if(lock||!G||G.over||!(S.items&&S.items.hint>0))return;const i=findLongStart();
 if(i<0)return msg("5文字以上の言葉が見つかりません。シャッフルしてみよう");
 S.items.hint--;G.hint=i;G.sel=[];save();sfx.ok();draw();msg("🧭 光っているマスから、5文字以上の言葉が作れます")}
const submit0=submit;submit=function(){const hs=G?G.hint:null,n=G?G.used.size:0;if(G)G.hint=null;submit0();if(G&&G.used.size==n&&hs!=null)G.hint=hs};
const useShuf0=useShuf;useShuf=function(){if(!lock&&G&&!G.over&&S.items&&S.items.shuf>0)G.hint=null;useShuf0()};
const skill0=skill;skill=function(){if(!lock&&G&&G.cd<=0&&S.mon=="光")G.hint=null;skill0()};

/* ---- ガチャ ---- */
const GP={rare:.06,pity:30,c1:100,c10:900};
function gachaRoll(){S.gp=(S.gp||0)+1;S.items=S.items||{};S.ch=S.ch||{};
 if(S.gp>=GP.pity||Math.random()<GP.rare){S.gp=0;const all=Object.keys(CH).filter(k=>CH[k].r),un=all.filter(k=>!S.ch[k]),pool=un.length?un:all,k=pool[Math.random()*pool.length|0];
  if(S.ch[k]){S.coins+=300;return{rare:1,e:CH[k].e,n:CH[k].n,tag:"ダブり→🪙300",t:CH[k].e+CH[k].n+" ダブり→🪙300"}}S.ch[k]=1;return{rare:1,e:CH[k].e,n:CH[k].n,tag:"NEW!",t:CH[k].e+CH[k].n+" NEW!"}}
 const q=Math.random(),k=q<.35?"shuf":q<.65?"conv":"hint";S.items[k]=(S.items[k]||0)+1;const nm={shuf:["🔄","シャッフル"],conv:["🪄","変換の杖"],hint:["🧭","羅針盤"]}[k];return{rare:0,e:nm[0],n:nm[1],tag:"",t:nm[0]+" "+nm[1]}}
function gachaPull(n){const c=n==10?GP.c10:GP.c1;if(S.coins<c){fl("コイン不足","#ff6b6b");return}S.coins-=c;const r=[];for(let i=0;i<n;i++)r.push(gachaRoll());save();sfx.win();gachaScreen(r)}
function gachaScreen(res){const rares=Object.keys(CH).filter(k=>CH[k].r),left=GP.pity-(S.gp||0);
 app.innerHTML=`<div class="row" style="flex:0"><button onclick="pouchScreen()" style="flex:0 0 90px">戻る</button><div style="align-self:center">🎰 ガチャ 🪙${S.coins}</div></div>
 <div class="card" style="font-size:13px;line-height:1.6;flex:0 0 auto"><b>レア(${Math.round(GP.rare*100)}%)</b>:${rares.map(k=>CH[k].e+CH[k].n+(S.ch&&S.ch[k]?"✅":"")).join(" / ")}<br>はずれ枠:🔄シャッフル・🪄変換の杖・🧭羅針盤のどれか1つ<br>レアが出ないまま${GP.pity}回目で、レア確定(あと${left}回)<br>レアのダブりは🪙300になります</div>
 <button class="g" onclick="gachaPull(1)" style="flex:0 0 auto">1回 🪙${GP.c1}</button>
 <button class="s" onclick="gachaPull(10)" style="flex:0 0 auto">10連 🪙${GP.c10}(10%OFF)</button>`
 +(res?`<div class="card" style="font-size:15px;line-height:1.8;flex:0 0 auto"><b>結果</b><br>${res.map(x=>x.rare?`<span style="color:#ffd86b;font-weight:700">✨レア! ${x.t}</span>`:x.t).join("<br>")}</div>`:"")}
function equipCh(k){S.charm=S.charm==k?null:k;save();pouchScreen()}
function pouchScreen(){const own=Object.keys(CH).filter(k=>S.ch&&S.ch[k]),c=curCh();
 app.innerHTML=`<div class="row" style="flex:0"><button onclick="goTitle()" style="flex:0 0 90px">戻る</button><div style="align-self:center">🎒 持ち物 🪙${S.coins}</div></div>
 <div class="card" style="font-size:13px;flex:0 0 auto">ストーリーに持っていく石を1つ選べます(選んだ石はもう一度押すと外せます)。<br>装備中:<b>${c?CH[c].e+CH[c].n:"なし"}</b></div>`
 +(own.map(k=>`<button onclick="equipCh('${k}')" class="${k==c?"g":""}" style="text-align:left;flex:0 0 auto">${CH[k].r?"✨":""}${CH[k].e} ${CH[k].n}${k==c?"(装備中)":""}<br><small style="font-weight:400">${CH[k].d}</small></button>`).join("")||`<div class="card" style="font-size:13px;flex:0 0 auto">まだ持っていません。ショップで石を買うか、ガチャでレアの宝珠を手に入れよう。</div>`)
 +`<div class="row" style="flex:0 0 auto"><button class="g" onclick="gachaScreen()">🎰 ガチャ</button><button class="s" onclick="shopScreen()">🛒 ショップ</button></div>
 <div class="card" style="font-size:12px;flex:0 0 auto">所持アイテム: 🔄${(S.items&&S.items.shuf)||0} 🪄${(S.items&&S.items.conv)||0} 🧭${(S.items&&S.items.hint)||0}</div>`}

/* ---- ショップ(消耗品+石) ---- */
SHOP.push(["hint","🧭","羅針盤",60,"押すと、5文字以上の言葉の「最初のマス」が光ります(ストーリー・チャレンジ)。見つからないときは消費しません。"]);
function shopRow(k,l,r){return `<button onclick="shopSel('${k}')" class="${k==SHSEL?"g":""}" style="display:flex;justify-content:space-between;text-align:left;flex:0 0 auto"><span>${l}</span><span>${r}</span></button>`}
function shopScreen(){const it=SHOP.find(x=>x[0]==SHSEL),ck=CH[SHSEL]&&!CH[SHSEL].r?SHSEL:null,nr=Object.keys(CH).filter(k=>!CH[k].r);
 app.innerHTML=`<div class="row" style="flex:0"><button onclick="pouchScreen()" style="flex:0 0 90px">戻る</button><div style="align-self:center">ショップ 🪙${S.coins}</div></div>
 <div style="font-size:13px;opacity:.8">消耗品</div>`
 +SHOP.map(([k,e,n,p])=>shopRow(k,e+" "+n,"所持"+((S.items&&S.items[k])||0)+" / 🪙"+p)).join("")
 +`<div style="font-size:13px;opacity:.8">石(持ち物・買い切り)</div>`
 +nr.map(k=>shopRow(k,CH[k].e+" "+CH[k].n,S.ch&&S.ch[k]?"所持済み":"🪙"+CH[k].p)).join("")
 +(it?`<div class="card" style="font-size:14px;line-height:1.6;flex:0 0 auto"><b>${it[1]} ${it[2]}</b>(🪙${it[3]})<br>${it[4]}<br><button class="g" onclick="buyItem('${it[0]}',${it[3]})" style="margin-top:8px;width:100%">🪙${it[3]}で買う</button></div>`
 :ck?`<div class="card" style="font-size:14px;line-height:1.6;flex:0 0 auto"><b>${CH[ck].e} ${CH[ck].n}</b>(🪙${CH[ck].p})<br>${CH[ck].d}<br>${S.ch&&S.ch[ck]?`<small>持ち物の画面で装備できます。</small>`:`<button class="g" onclick="buyCh('${ck}')" style="margin-top:8px;width:100%">🪙${CH[ck].p}で買う</button>`}</div>`
 :`<div class="card" style="font-size:13px;flex:0 0 auto">アイテムをタップすると、説明が出ます。レアの宝珠はガチャでのみ手に入ります。</div>`)}
function buyCh(k){const c=CH[k];if(!c||c.r)return;if(S.ch&&S.ch[k])return;if(S.coins<c.p)return fl("コイン不足","#ff6b6b");S.coins-=c.p;S.ch=S.ch||{};S.ch[k]=1;save();shopScreen()}
