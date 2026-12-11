/* ===== ダメージ ===== */
const BASE={2:10,3:20,4:35,5:55,6:80};
const base=l=>l>=7?110:BASE[l];
const cm=c=>c>=10?2:c>=5?1.5:c>=3?1.2:1;
const am=(me,en)=>ADV[me]===en?1.5:ADV[en]===me?.75:1;
