/* ===== ダメージ ===== */
const BAL={base:{2:10,3:20,4:35,5:55,6:80,7:110},combo:[[10,2],[5,1.5],[3,1.2]],adv:1.5,dis:.75,vs:5,vsCap:400,vsCap1:250,hpMul:1.35,atkMul:1.3,bossHp:1.7,bossAtk:1.1,lateHp:.008,lateAtk:.013,ab4:1.25,md7:1.2,bonusFrom:5};
const base=l=>BAL.base[Math.min(7,l)];
const cm=c=>{for(const[t,m]of BAL.combo)if(c>=t)return m;return 1};
const am=(me,en)=>ADV[me]===en?BAL.adv:ADV[en]===me?BAL.dis:1;
