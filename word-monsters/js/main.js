/* ===== 入力(フリック)・起動 ===== */
const adj=(a,b)=>Math.max(Math.abs((a>>2)-(b>>2)),Math.abs((a&3)-(b&3)))==1;let dg=null;
app.addEventListener("pointerdown",e=>{const t=e.target.closest(".t");if(!t||lock||!G||G.over)return;dg={s:+t.dataset.i,m:false,l:+t.dataset.i}});
app.addEventListener("pointermove",e=>{if(!dg)return;const el=document.elementFromPoint(e.clientX,e.clientY),t=el&&el.closest?el.closest(".t"):null;if(!t)return;const i=+t.dataset.i;if(i===dg.l)return;if(!dg.m){dg.m=true;if(!G.sel.includes(dg.s))G.sel.push(dg.s)}const k=G.sel.indexOf(i);if(k<0){if(!adj(G.sel[G.sel.length-1],i))return;G.sel.push(i)}else if(k==G.sel.length-2)G.sel.pop();dg.l=i;sfx.sel();updSel()});
app.addEventListener("pointerup",()=>{if(!dg)return;const d=dg;dg=null;if(d.m)updSel()});
app.addEventListener("pointercancel",()=>{dg=null});
document.addEventListener("touchmove",e=>{if(!e.target.closest(".stages"))e.preventDefault()},{passive:false});
goTitle();
