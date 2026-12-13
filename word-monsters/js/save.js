/* ===== セーブ ===== */
const SV="wm_save_v1";let S;
function load(){try{S=JSON.parse(localStorage.getItem(SV));if(!S||S.v!==1)throw 0}catch(e){S={v:1,clear:[],coins:0,mon:"火",lv:{火:1,水:1,木:1},best:0}}for(const k of "雷光闇")S.lv[k]=S.lv[k]||1;if(!S.mig8){S.items=S.items||{};S.items.shuf=(S.items.shuf||0)+3;S.items.conv=(S.items.conv||0)+3;S.mig8=1}
 if(!S.mig15){S.items=S.items||{};const rf=(S.items.potion||0)*30+(S.items.bomb||0)*50+(S.items.elixir||0)*120;if(rf)S.coins=(S.coins||0)+rf;S.rf15=rf;delete S.items.potion;delete S.items.bomb;delete S.items.elixir;S.mig15=1}
 if(!S.mig16){S.items=S.items||{};S.items.hint=(S.items.hint||0)+2;S.ch=S.ch||{};S.mig16=1}}
function save(){try{localStorage.setItem(SV,JSON.stringify(S))}catch(e){}}
load();
