import { auth, db } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";
import { collection, query, where, onSnapshot, doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

const ADMIN_UID = "LiiN7uuuEifMcyIqesVq7PNpBXk2";
const tournamentRoot = document.getElementById("officialTournamentAdmin");
if (tournamentRoot) {
  const status = document.getElementById("tournamentAdminMessage");
  const groupsRoot = document.getElementById("adminGroups");
  const qualifiersRoot = document.getElementById("adminQualifiers");
  const bracketRoot = document.getElementById("adminBracket");
  const saveButton = document.getElementById("saveTournament");
  let approvedPlayers = [];
  let state = { groupAssignments: {}, matchWinners: {}, qualifiers: {A:[],B:[],C:[],D:[]}, playoffWinners: {} };
  let ready = false;
  const groupNames = ["A","B","C","D"];
  const docRef = doc(db, "torneo", "oficial");
  const say = (message, error=false) => { status.textContent = message; status.className = `form-message ${error ? "error" : "success"}`; };
  const esc = (s="") => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const playerName = id => approvedPlayers.find(p => p.id === id)?.nickname || "Sin asignar";
  const matchesFor = group => {
    const ids = approvedPlayers.filter(p => state.groupAssignments[p.id] === group).map(p=>p.id);
    const matches=[];
    for(let i=0;i<ids.length;i++) for(let j=i+1;j<ids.length;j++) matches.push({id:`${group}_${ids[i]}_${ids[j]}`,a:ids[i],b:ids[j]});
    return matches;
  };
  function renderGroups(){
    const assignmentPanel=`<section class="t-admin-group t-assignment-panel"><h3>ASIGNACIÓN DE LOS 24 JUGADORES</h3><p>Elegí un grupo para cada participante. Cada grupo debe terminar con 6 jugadores.</p><div class="t-admin-player-list">${approvedPlayers.map(p=>`<label>${esc(p.nickname)}<select data-player-group="${p.id}"><option value="">Sin grupo</option>${groupNames.map(x=>`<option value="${x}" ${state.groupAssignments[p.id]===x?'selected':''}>Grupo ${x}</option>`).join('')}</select></label>`).join('')}</div></section>`;
    groupsRoot.innerHTML = assignmentPanel + groupNames.map(g=>{
      const players=approvedPlayers.filter(p=>state.groupAssignments[p.id]===g);
      const matches=matchesFor(g);
      return `<section class="t-admin-group"><h3>GRUPO ${g} <small>${players.length}/6 jugadores</small></h3><div class="t-group-roster">${players.map(p=>`<span>${esc(p.nickname)}</span>`).join('')||'<p>Sin jugadores asignados.</p>'}</div><h4>Resultados (${matches.filter(m=>state.matchWinners[m.id]).length}/15 cargados)</h4><div class="t-admin-matches">${matches.map(m=>`<label class="t-match"><span>${esc(playerName(m.a))} <b>VS</b> ${esc(playerName(m.b))}</span><select data-match="${esc(m.id)}"><option value="">Pendiente</option><option value="${m.a}" ${state.matchWinners[m.id]===m.a?'selected':''}>Ganó ${esc(playerName(m.a))}</option><option value="${m.b}" ${state.matchWinners[m.id]===m.b?'selected':''}>Ganó ${esc(playerName(m.b))}</option></select></label>`).join('') || '<p>Asigná jugadores a este grupo para generar sus enfrentamientos.</p>'}</div></section>`;
    }).join('');
    groupsRoot.querySelectorAll('[data-player-group]').forEach(el=>el.addEventListener('change',()=>{state.groupAssignments[el.dataset.playerGroup]=el.value; renderGroups(); renderQualifiers();}));
    groupsRoot.querySelectorAll('[data-match]').forEach(el=>el.addEventListener('change',()=>{if(el.value) state.matchWinners[el.dataset.match]=el.value; else delete state.matchWinners[el.dataset.match]; renderGroups(); renderQualifiers();}));
  }
  function standings(group){
    const ids=approvedPlayers.filter(p=>state.groupAssignments[p.id]===group).map(p=>p.id);
    const rows=ids.map(id=>({id,nickname:playerName(id),points:0,wins:0,played:0}));
    const byId=Object.fromEntries(rows.map(r=>[r.id,r]));
    matchesFor(group).forEach(m=>{const winner=state.matchWinners[m.id]; if(!winner)return; byId[m.a].played++;byId[m.b].played++;byId[winner].wins++;byId[winner].points+=2;});
    return rows.sort((a,b)=>b.points-a.points||b.wins-a.wins||a.nickname.localeCompare(b.nickname,"es"));
  }
  function renderQualifiers(){
    qualifiersRoot.innerHTML=groupNames.map(g=>`<section class="t-admin-group"><h3>CLASIFICADOS · GRUPO ${g}</h3><p>Elegí manualmente hasta 4 jugadores. La tabla de puntos es solo una referencia.</p>${[0,1,2,3].map(i=>`<label>Puesto ${i+1}<select data-qualifier="${g}" data-slot="${i}"><option value="">Sin seleccionar</option>${approvedPlayers.filter(p=>state.groupAssignments[p.id]===g).map(p=>`<option value="${p.id}" ${state.qualifiers[g]?.[i]===p.id?'selected':''}>${esc(p.nickname)}</option>`).join('')}</select></label>`).join('')}<div class="t-admin-standings"><h4>Tabla de referencia</h4>${standings(g).map((p,i)=>`<p>${i+1}. ${esc(p.nickname)} <b>${p.points} pts</b> <small>${p.played}/5 PJ</small></p>`).join('')||'<p>Sin jugadores asignados.</p>'}</div></section>`).join('');
    qualifiersRoot.querySelectorAll('[data-qualifier]').forEach(el=>el.addEventListener('change',()=>{const g=el.dataset.qualifier,i=Number(el.dataset.slot);state.qualifiers[g]=state.qualifiers[g]||[];state.qualifiers[g][i]=el.value; const chosen=state.qualifiers[g].filter(Boolean); if(new Set(chosen).size!==chosen.length){state.qualifiers[g][i]="";el.value="";say('No podés elegir al mismo jugador dos veces en un grupo.',true);} renderBracket();}));
    renderBracket();
  }
  const bracketDefs=[
    ["O1","Octavos 1","A",0,"B",3],["O2","Octavos 2","B",1,"A",2],["O3","Octavos 3","B",0,"A",3],["O4","Octavos 4","A",1,"B",2],
    ["O5","Octavos 5","C",0,"D",3],["O6","Octavos 6","D",1,"C",2],["O7","Octavos 7","D",0,"C",3],["O8","Octavos 8","C",1,"D",2]
  ];
  function renderBracket(){
    const q=g=>state.qualifiers[g]||[];
    const rounds=[{title:"OCTAVOS",items:bracketDefs.map(([id,label,g1,i1,g2,i2])=>({id,label,a:q(g1)[i1]||"",b:q(g2)[i2]||""}))}];
    const winner=id=>state.playoffWinners[id]||"";
    rounds.push({title:"CUARTOS",items:[["Q1","Ganador O1","Ganador O2"],["Q2","Ganador O3","Ganador O4"],["Q3","Ganador O5","Ganador O6"],["Q4","Ganador O7","Ganador O8"]].map(([id,a,b])=>({id,label:id,a:winner(a.replace("Ganador ","")),b:winner(b.replace("Ganador ",""))}))});
    rounds.push({title:"SEMIFINALES",items:[{id:"S1",label:"Semifinal 1",a:winner("Q1"),b:winner("Q2")},{id:"S2",label:"Semifinal 2",a:winner("Q3"),b:winner("Q4")}]});
    rounds.push({title:"FINAL",items:[{id:"F",label:"Gran final",a:winner("S1"),b:winner("S2")}]});
    bracketRoot.innerHTML=rounds.map(round=>`<section class="t-admin-round"><h3>${round.title}</h3>${round.items.map(m=>`<div class="t-admin-bracket-match"><strong>${m.label}</strong><span>${esc(m.a?playerName(m.a):"Por definir")} <b>VS</b> ${esc(m.b?playerName(m.b):"Por definir")}</span><select data-playoff="${m.id}" ${!m.a||!m.b?'disabled':''}><option value="">Elegir ganador</option><option value="${m.a}" ${winner(m.id)===m.a?'selected':''}>${esc(playerName(m.a))}</option><option value="${m.b}" ${winner(m.id)===m.b?'selected':''}>${esc(playerName(m.b))}</option></select></div>`).join('')}</section>`).join('')+`<section class="t-admin-round champion-admin"><h3>CAMPEÓN</h3><strong>${esc(winner("F")?playerName(winner("F")):"Por definir")}</strong></section>`;
    bracketRoot.querySelectorAll('[data-playoff]').forEach(el=>el.addEventListener('change',()=>{const id=el.dataset.playoff;state.playoffWinners[id]=el.value; const order={O1:["Q1","a"],O2:["Q1","b"],O3:["Q2","a"],O4:["Q2","b"],O5:["Q3","a"],O6:["Q3","b"],O7:["Q4","a"],O8:["Q4","b"],Q1:["S1","a"],Q2:["S1","b"],Q3:["S2","a"],Q4:["S2","b"],S1:["F","a"],S2:["F","b"]};
      // Clear downstream winners when an upstream result changes.
      const downstream={O1:["Q1","S1","F"],O2:["Q1","S1","F"],O3:["Q2","S1","F"],O4:["Q2","S1","F"],O5:["Q3","S2","F"],O6:["Q3","S2","F"],O7:["Q4","S2","F"],O8:["Q4","S2","F"],Q1:["S1","F"],Q2:["S1","F"],Q3:["S2","F"],Q4:["S2","F"],S1:["F"],S2:["F"]};
      (downstream[id]||[]).forEach(x=>delete state.playoffWinners[x]); renderBracket();}));
  }
  async function load(){
    if(!auth.currentUser||auth.currentUser.uid!==ADMIN_UID)return;
    const snap=await getDoc(docRef); if(snap.exists()){const d=snap.data();state={...state,...d};}
    renderGroups();renderQualifiers();ready=true;
  }
  saveButton.addEventListener('click',async()=>{
    if(!auth.currentUser||auth.currentUser.uid!==ADMIN_UID){say('No tenés permisos.',true);return;}
    const counts=groupNames.map(g=>approvedPlayers.filter(p=>state.groupAssignments[p.id]===g).length);
    if(approvedPlayers.length!==24||counts.some(n=>n!==6)){say('Para publicar la fase de grupos necesitás 24 aprobados y 6 jugadores en cada grupo.',true);return;}
    const duplicateGroups=groupNames.some(g=>new Set((state.qualifiers[g]||[]).filter(Boolean)).size!==(state.qualifiers[g]||[]).filter(Boolean).length);
    if(duplicateGroups){say('Hay jugadores repetidos en los clasificados.',true);return;}
    if(groupNames.some(g=>(state.qualifiers[g]||[]).filter(Boolean).length!==4)){say('Elegí exactamente 4 clasificados en cada grupo para completar los 16 lugares de octavos.',true);return;}
    try{const groupPlayers=Object.fromEntries(groupNames.map(g=>[g,approvedPlayers.filter(p=>state.groupAssignments[p.id]===g).map(p=>p.id)]));
    const playersCache=approvedPlayers.map(p=>({id:p.id,nickname:p.nickname||"Sin nickname"}));
    await setDoc(docRef,{...state,groupPlayers,playersCache,updatedAt:serverTimestamp(),updatedBy:auth.currentUser.uid},{merge:true});say('Torneo guardado. La página pública se actualizará automáticamente.');}catch(e){console.error(e);say('No se pudo guardar. Revisá las reglas de Firestore.',true);}
  });
  onAuthStateChanged(auth,async user=>{
    if(!user||user.uid!==ADMIN_UID){tournamentRoot.hidden=true;return;}
    tournamentRoot.hidden=false;
    onSnapshot(query(collection(db,"inscripciones"),where("estado","==","aprobada")),async snap=>{
      approvedPlayers=snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(a.nickname||"").localeCompare(b.nickname||"","es"));
      try{await load();}catch(e){console.error(e);say('No se pudo cargar la configuración del torneo.',true);}
    },e=>{console.error(e);say('No se pudieron leer los participantes aprobados.',true);});
  });
}
