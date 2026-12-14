import { db } from "./firebase.js";
import { doc, onSnapshot } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";
const root=document.getElementById('officialTournamentPublic');
if(root){
 const groups=['A','B','C','D'];
 const name=(id,players)=>players.find(p=>p.id===id)?.nickname||'Por definir';
 const esc=s=>String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const matchList=(group,players,assign,winners)=>{const ids=players.filter(p=>assign[p.id]===group).map(p=>p.id),out=[];for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){const id=`${group}_${ids[i]}_${ids[j]}`,win=winners[id];out.push({a:ids[i],b:ids[j],win});}return out;};
 function render(data){const players=data.playersCache||[]; const assignments=data.groupAssignments||{}; const wins=data.matchWinners||{}; const qualifiers=data.qualifiers||{}; const pw=data.playoffWinners||{};
 // Public group membership comes from the admin's saved roster snapshot, avoiding a public read of phone/registration records.
 const rowsByGroup={};
 groups.forEach(g=>{const ids=(data.groupPlayers?.[g]||[]);const rows=ids.map(id=>({id,nickname:name(id,players),points:0,played:0,wins:0}));const by=Object.fromEntries(rows.map(r=>[r.id,r]));matchList(g,players,assignments,wins).forEach(m=>{if(!m.win||!by[m.a]||!by[m.b])return;by[m.a].played++;by[m.b].played++;by[m.win].wins++;by[m.win].points+=2;});rowsByGroup[g]=rows.sort((a,b)=>b.points-a.points||b.wins-a.wins||a.nickname.localeCompare(b.nickname,'es'));});
 document.getElementById('publicGroups').innerHTML=groups.map(g=>`<article class="public-group"><h3>GRUPO ${g}</h3><table><thead><tr><th>#</th><th>JUGADOR</th><th>PJ</th><th>PTS</th></tr></thead><tbody>${(rowsByGroup[g]||[]).map((p,i)=>`<tr><td>${i+1}</td><td>${esc(p.nickname)}</td><td>${p.played}/5</td><td>${p.points}</td></tr>`).join('')||'<tr><td colspan="4">Grupo aún no publicado</td></tr>'}</tbody></table></article>`).join('');
 const q=g=>(qualifiers[g]||[]);const winner=id=>pw[id]||'';
 const rounds=[{title:'OCTAVOS',items:[['O1','1.º A',q('A')[0],'4.º B',q('B')[3]],['O2','2.º B',q('B')[1],'3.º A',q('A')[2]],['O3','1.º B',q('B')[0],'4.º A',q('A')[3]],['O4','2.º A',q('A')[1],'3.º B',q('B')[2]],['O5','1.º C',q('C')[0],'4.º D',q('D')[3]],['O6','2.º D',q('D')[1],'3.º C',q('C')[2]],['O7','1.º D',q('D')[0],'4.º C',q('C')[3]],['O8','2.º C',q('C')[1],'3.º D',q('D')[2]]]},
 {title:'CUARTOS',items:[['Q1','Ganador O1',winner('O1'),'Ganador O2',winner('O2')],['Q2','Ganador O3',winner('O3'),'Ganador O4',winner('O4')],['Q3','Ganador O5',winner('O5'),'Ganador O6',winner('O6')],['Q4','Ganador O7',winner('O7'),'Ganador O8',winner('O8')]]},
 {title:'SEMIFINALES',items:[['S1','Ganador Q1',winner('Q1'),'Ganador Q2',winner('Q2')],['S2','Ganador Q3',winner('Q3'),'Ganador Q4',winner('Q4')]]},
 {title:'FINAL',items:[['F','Ganador S1',winner('S1'),'Ganador S2',winner('S2')]]}];
 document.getElementById('publicBracket').innerHTML=rounds.map((r,ri)=>`<section class="bracket-column"><h3>${r.title}</h3>${r.items.map(([id,la,a,lb,b])=>`<article class="bracket-match"><small>${id}</small><div class="bracket-player ${winner(id)===a&&a?'is-winner':''}">${esc(a?name(a,players):la)}</div><div class="bracket-player ${winner(id)===b&&b?'is-winner':''}">${esc(b?name(b,players):lb)}</div></article>`).join('')}</section>`).join('')+`<section class="bracket-column champion-column"><h3>CAMPEÓN</h3><div class="champion-card">🏆<strong>${esc(winner('F')?name(winner('F'),players):'Por definir')}</strong></div></section>`;
 }
 onSnapshot(doc(db,'torneo','oficial'),snap=>{if(!snap.exists()){document.getElementById('publicGroups').innerHTML='<p class="tournament-empty">El torneo todavía no fue publicado.</p>';return;}const d=snap.data(); const players=(d.playersCache||[]); // Current schema stores a safe public roster snapshot.
 render(d);},error=>{console.error(error);document.getElementById('publicGroups').innerHTML='<p class="tournament-empty">No se pudo cargar el torneo.</p>';});
}
