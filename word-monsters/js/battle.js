/* ===== 戦闘 ===== */
function skill(){if(lock||G.cd>0)return;const a=S.mon;G.cd=4;
 if(a=="火"){G.pow=2+evo(a)*.5;fl("ATK×"+(2+evo(a)*.5),"#ff8a3d")}if(a=="水"){G.pHP=Math.min(G.pMax,G.pHP+Math.round(G.pMax*(.25+evo(a)*.1)));fl("回復","#5dade2")}if(a=="木"){G.combo+=3+evo(a);fl("COMBO+"+(3+evo(a)),"#58d68d")}if(a=="雷"){G.pow=1.5+evo(a)*.3;G.combo++;fl("雷撃","#ffe24a")}if(a=="光"){G.pHP=Math.min(G.pMax,G.pHP+Math.round(G.pMax*(.15+evo(a)*.07)));G.b=fill(Array(16).fill(null));G.sel=[];G.dwn=3;fl("聖光・防御ダウン","#fff6b0")}if(a=="闇"){G.pow=3+evo(a)*.5;G.pHP=Math.max(1,G.pHP-Math.round(G.pMax*.1));fl("闇の契約","#8a4dff")}sfx.ok();draw();fx(ACOL[a],MON[a].sk.split("(")[0]);setTimeout(()=>fx(ACOL[a]),180);[392,523,659,784,1046].forEach((f,i)=>setTimeout(()=>beep(f,.15,"sawtooth",.12),i*70));app.classList.add("shake");setTimeout(()=>app.classList.remove("shake"),300)}
function submit(){if(lock||G.over)return;for(let k=1;k<G.sel.length;k++)if(!adj(G.sel[k-1],G.sel[k])){G.sel=[];draw();return msg("なぞって選んでください");}const w=G.sel.map(i=>G.b[i]).join("");const s=G.st;
 if(w.length<2)return msg("2文字以上選んでください");
 if(s&&s.ab==1&&0)return;
 if(!DSET.has(w)){sfx.ng();return msg(`「${w}」は辞書にありません`)}
 if(G.used.has(w)){sfx.ng();return msg("その言葉は使用済みです")}
 if(G.mode=="ch"&&G.rule==1&&w.length<3){sfx.ng();return msg("3文字以上のみ有効")}G.used.add(w);const L=w.length;
 const sps=G.sel.map(i=>G.sp&&G.sp[i]).filter(Boolean),ec={};sps.forEach(t=>{if("火水木雷光闇".includes(t))ec[t]=(ec[t]||0)+1});
 const topE=Object.keys(ec).sort((a,b)=>ec[b]-ec[a])[0],eN=topE?ec[topE]:0,el=eN>=2?topE:null;
 const nx2=sps.filter(t=>t=="x2").length,ncm=sps.filter(t=>t=="cm").length,nhp=sps.filter(t=>t=="hp").length,ngl=sps.filter(t=>t=="glow").length;
 G.gg=G.gg||[0,0];dexAdd(w);recW(w);G.words=(G.words||0)+1;if(L>=4)G.c4=(G.c4||0)+1;
 G.combo=(L>=3?G.combo+1:1)+ncm*2;G.maxC=Math.max(G.maxC||0,G.combo);G.gg[gi()]=Math.min(100,(G.gg[gi()]||0)+10+(L-2)*8+Math.min(G.combo,10)*2);
 let d=base(L)*cm(G.combo)*Math.pow(2,nx2)*Math.pow(1.3,ngl)*(L==4?1.2:L==5?1.5:L>=6?2:1)*(el?(eN>=3?1.6:1.3):1);
 if(G.mode=="story"){d*=am(el||S.mon,s.attr)*(1+S.lv[S.mon]*.05)*G.pow;if(s.ab==1&&L==2)d*=.5;if(s.ab==5&&L<4)d*=.5;if(s.ab==7&&L<=3)d*=.3;if(s.md==2&&w.includes(s.wk))d*=1.5;if(s.md==3&&w.includes(s.wk))d*=.3;if(s.md==8&&L==G.lastL)d*=.5;if(s.md==9&&L>=6)d*=2;d*=WB().atk*100/(100+s.df*(G.dwn>0?.4:1));G.last5=L>=5;G.lastL=L}
 if(G.mode=="vs"){d*=BAL.vs;if(G.p==1)d*=1.08}
 d=Math.round(d);G.pow=1;const hv=Math.round((nhp*.1+(L>=6?.1:0))*(G.mode=="vs"?1000:G.pMax));if(hv){if(G.mode=="vs")G.hp[G.p]=Math.min(1000,G.hp[G.p]+hv);else if(G.mode=="story")G.pHP=Math.min(G.pMax,G.pHP+hv)}
 G.sel.forEach(i=>{G.b[i]=null;if(G.sp)G.sp[i]=null});G.sel=[];fill(G.b);spawn();if(L>=4){const fr=[...Array(16).keys()].filter(i=>!G.sp[i]);if(fr.length)G.sp[fr[R()()*fr.length|0]]="glow"}sfx.ok();lock=true;
 if(G.mode=="ch"){if(G.rule==2&&L>=6)d*=3;if(G.rule==3)d*=2;G.score+=d;lock=false;draw();fl(w+" "+d,"#ffd86b");msg("");return}
 draw();fx(ACOL[el||S.mon],el?(SPE[el]+"属性攻撃!"):L>=6?"🌟超会心!":L>=5?"✨会心!":L==4?"⭐ボーナス":G.combo>=3?G.combo+" COMBO!":"");fl(d,ACOL[el||S.mon]);proj(MON[el||S.mon].e);
 setTimeout(()=>{
  if(G.mode=="vs"){const o=1-G.p;G.hp[o]=Math.max(0,G.hp[o]-d);lock=false;if(G.hp[o]<=0){G.over=true;clearInterval(timer);return end(`プレイヤー${G.p+1}の勝利!`)}G.p=o;handover();return}
  G.eHP=Math.max(0,G.eHP-d);app.classList.add("shake");setTimeout(()=>app.classList.remove("shake"),300);sfx.hit();draw();
  if(G.eHP<=0)return winStage(s);
  setTimeout(enemyTurn,500)},400)}
function enemyTurn(){if(!G||!G.st||G.over)return;lock=true;const s=G.st;G.turn++;if(s.cc==2&&(G.words||0)>s.lim){G.over=true;clearInterval(timer);lock=false;finishRec(0);return end(`手数切れ…<br><small>条件: ${s.cond}</small>`,s.n,2)}
 const r=Math.random(),pt=s.pt,p=pt==1?(r<.4?.5:r<.9?1:1.8):(r<.2?.5:r<.8?1:1.6);let a=Math.round(s.atk*p*(s.ab==4?1.5:1)*(s.ab==8&&G.eHP<G.eMax/2?2:1)*(am(s.attr,S.mon)==1.5?1:1)*(s.md==7?1.4:1)*(s.n==100&&G.eHP<G.eMax/2?2:1))+(s.md==4&&G.last5?10:0);G.last5=false;if(s.md==6)G.combo=0;if(s.md==5)G.eHP=Math.min(G.eMax,G.eHP+Math.round(G.eMax*.03));
 if(pt==2&&G.turn%3==0)a*=2;if(pt==3&&G.pHP<G.pMax*.4)a=Math.round(a*1.3);if(s.ab==2)G.eHP=Math.min(G.eMax,G.eHP+Math.round(G.eMax*.04));
 a=Math.max(1,Math.round(a*100/(100+pdef())));if(G.dwn>0)G.dwn--;G.pHP=Math.max(0,G.pHP-a);if(s.ab==6)G.pHP=Math.max(0,G.pHP-5);if(G.cd>0)G.cd--;lock=false;sfx.hit();draw();fx("#ff2020");proj("💥",1);fl("-"+a,"#ff6b6b");
 if(G.pHP<=0){G.over=true;clearInterval(timer);finishRec(0);return end("敗北…",s.n,1)}
 if(TL(s))tick(TL(s),enemyTurn)}
function end(t,n,lose){clearInterval(timer);bgm(null);const o=document.createElement("div");o.className="ov";
 o.innerHTML=`<div>${t}</div>${n&&!lose&&n<100?`<button class="g" onclick="startStory(${n+1})">次のステージ</button>`:""}${n?`<button onclick="startStory(${n})">リトライ</button>`:""}<button onclick="goTitle()">タイトルへ</button>`;app.appendChild(o);lose?(sfx.ng(),lose===1&&app.classList.add("defeat")):(sfx.win(),confetti())}
