/* ===== 入力(フリック)・起動 ===== */
const adj=(a,b)=>Math.max(Math.abs((a>>2)-(b>>2)),Math.abs((a&3)-(b&3)))==1;let dg=null;
app.addEventListener("pointerdown",e=>{const t=e.target.closest(".t");if(!t||lock||!G||G.over)return;dg={s:+t.dataset.i,m:false,l:+t.dataset.i,x:e.clientX,y:e.clientY}});
function hit(x,y){const el=document.elementFromPoint(x,y),t=el&&el.closest?el.closest(".t"):null;if(!t)return -1;const r=t.getBoundingClientRect();if(Math.abs(x-(r.left+r.width/2))>r.width*.38||Math.abs(y-(r.top+r.height/2))>r.height*.38)return -1;return +t.dataset.i}
function flickTo(i){if(i<0||i===dg.l)return;if(!dg.m){dg.m=true;if(!G.sel.includes(dg.s))G.sel.push(dg.s)}const k=G.sel.indexOf(i);if(k<0){if(!adj(G.sel[G.sel.length-1],i))return;G.sel.push(i)}else if(k==G.sel.length-2)G.sel.pop();else return;dg.l=i;sfx.sel();updSel()}
app.addEventListener("pointermove",e=>{if(!dg)return;const x0=dg.x,y0=dg.y,x1=e.clientX,y1=e.clientY,n=Math.max(1,Math.ceil(Math.hypot(x1-x0,y1-y0)/8));for(let s=1;s<=n;s++)flickTo(hit(x0+(x1-x0)*s/n,y0+(y1-y0)*s/n));dg.x=x1;dg.y=y1});
app.addEventListener("pointerup",()=>{if(!dg)return;const d=dg;dg=null;if(d.m)updSel()});
app.addEventListener("pointercancel",()=>{dg=null});
document.addEventListener("touchmove",e=>{if(!e.target.closest(".stages"))e.preventDefault()},{passive:false});
goTitle();
