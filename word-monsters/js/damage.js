/* ===== ダメージ ===== */
const BAL={base:{2:10,3:20,4:35,5:55,6:80,7:110},combo:[[10,2],[5,1.5],[3,1.2]],adv:1.5,dis:.75,vs:5,hpMul:1.58,atkMul:1.57,bonusFrom:5};
const base=l=>BAL.base[Math.min(7,l)];
const cm=c=>{for(const[t,m]of BAL.combo)if(c>=t)return m;return 1};
const am=(me,en)=>ADV[me]===en?BAL.adv:ADV[en]===me?BAL.dis:1;
