/* ===== 入力(フリック)・起動 ===== */
const adj=(a,b)=>{const N=(G&&G.N)||4;return Math.max(Math.abs(((a/N)|0)-((b/N)|0)),Math.abs(a%N-b%N))==1};let dg=null;
app.addEventListener("pointerdown",e=>{const t=e.target.closest(".t");if(!t||lock||!G||G.over)return;dg={s:+t.dataset.i,m:false,l:+t.dataset.i,x:e.clientX,y:e.clientY}});
function hit(x,y){const el=document.elementFromPoint(x,y),t=el&&el.closest?el.closest(".t"):null;if(!t)return -1;const r=t.getBoundingClientRect();if(Math.abs(x-(r.left+r.width/2))>r.width*.38||Math.abs(y-(r.top+r.height/2))>r.height*.38)return -1;return +t.dataset.i}
function flickTo(i){if(i<0||i===dg.l)return;if(!dg.m){dg.m=true;if(!G.sel.includes(dg.s))G.sel.push(dg.s)}const k=G.sel.indexOf(i);if(k<0){if(!adj(G.sel[G.sel.length-1],i))return;G.sel.push(i)}else if(k==G.sel.length-2)G.sel.pop();else return;dg.l=i;sfx.sel();updSel()}
app.addEventListener("pointermove",e=>{if(!dg)return;const x0=dg.x,y0=dg.y,x1=e.clientX,y1=e.clientY,n=Math.max(1,Math.ceil(Math.hypot(x1-x0,y1-y0)/8));for(let s=1;s<=n;s++)flickTo(hit(x0+(x1-x0)*s/n,y0+(y1-y0)*s/n));dg.x=x1;dg.y=y1});
app.addEventListener("pointerup",()=>{if(!dg)return;const d=dg;dg=null;if(d.m)flickSubmit()});
app.addEventListener("pointercancel",()=>{dg=null});
function fitGrid(){const g=document.getElementById("grid");if(!g||typeof getComputedStyle!=="function")return;
 const calc=()=>{const cs=getComputedStyle(app),pad=parseFloat(cs.paddingTop)+parseFloat(cs.paddingBottom),gap=parseFloat(cs.rowGap)||6;g.style.width="0px";g.style.height="0px";let others=0,n=0;[...app.children].forEach(c=>{if(c===g||getComputedStyle(c).position==="absolute")return;others+=c.offsetHeight;n++});return Math.min(app.clientWidth-20,app.clientHeight-pad-others-gap*n-2)};
 app.classList.remove("compact");let s=calc();if(s<270){app.classList.add("compact");s=calc()}
 s=Math.max(90,s);g.style.width=s+"px";g.style.height=s+"px";
 const ov=app.scrollHeight-app.clientHeight;if(ov>1){s=Math.max(80,s-ov);g.style.width=s+"px";g.style.height=s+"px"}}
const draw0=draw;draw=function(){draw0();fitGrid()};
window.addEventListener("resize",()=>{if(G&&document.getElementById("grid"))fitGrid()});
if(window.visualViewport)visualViewport.addEventListener("resize",()=>{if(G&&document.getElementById("grid"))fitGrid()});
function canScroll(el){while(el&&el!==document.body){const s=getComputedStyle(el).overflowY;if((s=="auto"||s=="scroll")&&el.scrollHeight>el.clientHeight)return true;el=el.parentElement}return false}
document.addEventListener("touchmove",e=>{if(!canScroll(e.target))e.preventDefault()},{passive:false});
function loadJSON(u,f){try{fetch(u+"?v=19").then(r=>r.json()).then(f).catch(()=>{})}catch(e){}}
loadJSON("data/balance.json",j=>{Object.assign(BAL,j)});
loadJSON("data/monsters.json",j=>{for(const k in j)MON[k]=Object.assign(MON[k]||{},j[k])});
loadJSON("data/stages.json",j=>{const sw=(a,b)=>{if(b){a.length=0;a.push(...b)}};sw(AREAS,j.areas);sw(ABIL,j.abilities);sw(MOD,j.modifiers);sw(BOSSN,j.bosses)});
loadJSON("data/dictionary-goi.json",j=>{(j.words||j).forEach(w=>{if(w.length>1&&!DSET.has(w)){DICT.push(w);DSET.add(w);if(!BANR.test(w))DC.push([w,CNT(w)])}})});
goTitle();
