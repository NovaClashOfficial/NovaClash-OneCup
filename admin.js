
import { auth, db } from "./firebase.js";

import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

import {
  collection,
  query,
  orderBy,
  onSnapshot,
  updateDoc,
  doc,
  setDoc,
  increment
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

const ADMIN_UID = "LiiN7uuuEifMcyIqesVq7PNpBXk2";
const MAX_PLAYERS = 32;

const loginSection = document.getElementById("loginSection");
const dashboardSection = document.getElementById("dashboardSection");
const loginForm = document.getElementById("loginForm");
const loginMessage = document.getElementById("loginMessage");
const dashboardMessage = document.getElementById("dashboardMessage");
const registrationsList = document.getElementById("registrationsList");

const approvedCount = document.getElementById("approvedCount");
const pendingCount = document.getElementById("pendingCount");
const rejectedCount = document.getElementById("rejectedCount");

// SCRIMS
const scrimPlayerSelect = document.getElementById("scrimPlayerSelect");
const addTwoPoints = document.getElementById("addTwoPoints");
const addFourPoints = document.getElementById("addFourPoints");
const scrimMessage = document.getElementById("scrimMessage");

let unsubscribeRegistrations = null;
let currentRegistrations = [];

function showMessage(element, text, type = "") {
  element.textContent = text;
  element.className = `form-message ${type}`;
}

function showLogin() {
  if (unsubscribeRegistrations) {
    unsubscribeRegistrations();
    unsubscribeRegistrations = null;
  }

  loginSection.hidden = false;
  dashboardSection.hidden = true;
}

function showDashboard() {
  loginSection.hidden = true;
  dashboardSection.hidden = false;
  startListeningToRegistrations();
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;
  const loginButton = document.getElementById("loginButton");

  loginButton.disabled = true;
  showMessage(loginMessage, "Verificando acceso...");

  try {
    const result = await signInWithEmailAndPassword(auth, email, password);

    if (result.user.uid !== ADMIN_UID) {
      await signOut(auth);
      showMessage(
        loginMessage,
        "Esta cuenta no tiene permisos de administrador.",
        "error"
      );
    }
  } catch (error) {
    console.error(error);
    showMessage(
      loginMessage,
      "No se pudo iniciar sesión. Revisá tus datos.",
      "error"
    );
  } finally {
    loginButton.disabled = false;
  }
});

onAuthStateChanged(auth, (user) => {
  if (user && user.uid === ADMIN_UID) {
    showDashboard();
  } else {
    if (user) signOut(auth);
    showLogin();
  }
});

document.getElementById("logoutButton").addEventListener("click", async () => {
  await signOut(auth);
});

function startListeningToRegistrations() {
  if (unsubscribeRegistrations) return;

  const registrationsQuery = query(
    collection(db, "inscripciones"),
    orderBy("createdAt", "desc")
  );

  unsubscribeRegistrations = onSnapshot(
    registrationsQuery,
    (snapshot) => {
      currentRegistrations = snapshot.docs.map((item) => ({
        id: item.id,
        ...item.data()
      }));

      renderDashboard();
    },
    (error) => {
      console.error("Error leyendo inscripciones:", error);
      showMessage(
        dashboardMessage,
        "No se pudieron cargar las solicitudes. Revisá las reglas de Firestore.",
        "error"
      );
    }
  );
}

function renderDashboard() {
  const approved = currentRegistrations.filter(
    (item) => item.estado === "aprobada"
  ).length;

  const pending = currentRegistrations.filter(
    (item) => item.estado === "pendiente"
  ).length;

  const rejected = currentRegistrations.filter(
    (item) => item.estado === "rechazada"
  ).length;

  approvedCount.textContent = `${approved} / ${MAX_PLAYERS}`;
  pendingCount.textContent = pending;
  rejectedCount.textContent = rejected;

  renderRegistrations();
  renderScrimPlayers();
}

function renderRegistrations() {
  registrationsList.replaceChildren();

  if (currentRegistrations.length === 0) {
    const empty = document.createElement("p");
    empty.textContent = "Todavía no hay inscripciones.";
    registrationsList.appendChild(empty);
    return;
  }

  currentRegistrations.forEach((player) => {
    const card = document.createElement("article");
    card.className = "registration-item";

    const info = document.createElement("div");
    info.className = "registration-info";

    const nickname = document.createElement("h3");
    nickname.textContent = player.nickname || "Sin nickname";

    const country = document.createElement("p");
    country.textContent = `País: ${player.pais || "No indicado"}`;

    const phone = document.createElement("p");
    phone.textContent = `WhatsApp: ${player.whatsapp || "No indicado"}`;

    const status = document.createElement("span");
    status.className = `player-status status-${player.estado}`;
    status.textContent = player.estado || "Sin estado";

    info.append(nickname, country, phone, status);
    card.appendChild(info);

    const actions = document.createElement("div");
    actions.className = "registration-actions";

    if (player.estado === "pendiente") {
      const approveButton = document.createElement("button");
      approveButton.type = "button";
      approveButton.textContent = "APROBAR";
      approveButton.className = "approve-button";
      approveButton.addEventListener("click", () =>
        changeStatus(player.id, "aprobada")
      );

      const rejectButton = document.createElement("button");
      rejectButton.type = "button";
      rejectButton.textContent = "RECHAZAR";
      rejectButton.className = "reject-button";
      rejectButton.addEventListener("click", () =>
        changeStatus(player.id, "rechazada")
      );

      actions.append(approveButton, rejectButton);
    } else {
      const restoreButton = document.createElement("button");
      restoreButton.type = "button";
      restoreButton.textContent = "VOLVER A PENDIENTE";
      restoreButton.className = "secondary-button";
      restoreButton.addEventListener("click", () =>
        changeStatus(player.id, "pendiente")
      );

      actions.appendChild(restoreButton);
    }

    card.appendChild(actions);
    registrationsList.appendChild(card);
  });
}


// ======================================
// SCRIMS: JUGADORES APROBADOS
// ======================================

function renderScrimPlayers() {
  if (!scrimPlayerSelect) return;

  const previousValue = scrimPlayerSelect.value;

  const approvedPlayers = currentRegistrations
    .filter((player) => player.estado === "aprobada")
    .sort((a, b) =>
      (a.nickname || "").localeCompare(b.nickname || "", "es")
    );

  scrimPlayerSelect.replaceChildren();

  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = approvedPlayers.length
    ? "Seleccioná un jugador..."
    : "No hay jugadores aprobados";

  scrimPlayerSelect.appendChild(placeholder);

  approvedPlayers.forEach((player) => {
    const option = document.createElement("option");
    option.value = player.id;
    option.textContent = player.nickname || "Sin nickname";
    scrimPlayerSelect.appendChild(option);
  });

  if (approvedPlayers.some((player) => player.id === previousValue)) {
    scrimPlayerSelect.value = previousValue;
  }

  const hasPlayers = approvedPlayers.length > 0;

  addTwoPoints.disabled = !hasPlayers;
  addFourPoints.disabled = !hasPlayers;
}


// ======================================
// SCRIMS: SUMAR PUNTOS
// ======================================

addTwoPoints.addEventListener("click", () => addScrimPoints(2));
addFourPoints.addEventListener("click", () => addScrimPoints(4));

async function addScrimPoints(points) {
  if (!auth.currentUser || auth.currentUser.uid !== ADMIN_UID) {
    showMessage(scrimMessage, "No tenés permisos para realizar esta acción.", "error");
    return;
  }

  const playerId = scrimPlayerSelect.value;

  if (!playerId) {
    showMessage(scrimMessage, "Primero seleccioná un jugador.", "error");
    return;
  }

  const player = currentRegistrations.find(
    (item) => item.id === playerId && item.estado === "aprobada"
  );

  if (!player) {
    showMessage(scrimMessage, "El jugador seleccionado no está aprobado.", "error");
    return;
  }

  addTwoPoints.disabled = true;
  addFourPoints.disabled = true;

  try {
    const rankingRef = doc(db, "scrimRanking", playerId);

    await setDoc(
      rankingRef,
      {
        nickname: player.nickname || "Sin nickname",
        points: increment(points),
        updatedAt: new Date()
      },
      { merge: true }
    );

    showMessage(
      scrimMessage,
      `¡Listo! ${player.nickname} recibió +${points} puntos.`,
      "success"
    );

  } catch (error) {
    console.error("Error sumando puntos de scrims:", error);

    showMessage(
      scrimMessage,
      "No se pudieron sumar los puntos. Revisá las reglas de Firestore.",
      "error"
    );
  } finally {
    const hasPlayers = currentRegistrations.some(
      (item) => item.estado === "aprobada"
    );

    addTwoPoints.disabled = !hasPlayers;
    addFourPoints.disabled = !hasPlayers;
  }
}


// ======================================
// CAMBIAR ESTADO DE INSCRIPCIÓN
// ======================================

async function changeStatus(playerId, newStatus) {
  if (!["aprobada", "rechazada", "pendiente"].includes(newStatus)) return;

  const player = currentRegistrations.find((item) => item.id === playerId);
  if (!player) return;

  if (player.estado === newStatus) return;

  if (newStatus === "aprobada") {
    const approved = currentRegistrations.filter(
      (item) => item.estado === "aprobada"
    ).length;

    if (approved >= MAX_PLAYERS) {
      showMessage(
        dashboardMessage,
        "Ya se alcanzó el límite de 32 participantes aprobados.",
        "error"
      );
      return;
    }
  }

  try {
    await updateDoc(doc(db, "inscripciones", playerId), {
      estado: newStatus
    });

    showMessage(
      dashboardMessage,
      `Estado actualizado: ${newStatus}.`,
      "success"
    );
  } catch (error) {
    console.error(error);
    showMessage(
      dashboardMessage,
      "No se pudo actualizar la inscripción.",
      "error"
    );
  }
}
