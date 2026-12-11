
import { db } from "./firebase.js";

import {
  collection,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

const rankingBody = document.getElementById("scrimsRankingBody");

const rankingRef = collection(db, "scrimRanking");

onSnapshot(
  rankingRef,
  (snapshot) => {
    const players = snapshot.docs.map((item) => ({
      id: item.id,
      ...item.data()
    }));

    players.sort((a, b) => {
      const pointsDifference = (b.points || 0) - (a.points || 0);

      if (pointsDifference !== 0) return pointsDifference;

      return (a.nickname || "").localeCompare(b.nickname || "");
    });

    rankingBody.replaceChildren();

    if (players.length === 0) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");

      cell.colSpan = 3;
      cell.textContent = "Todavía no hay puntos registrados.";

      row.appendChild(cell);
      rankingBody.appendChild(row);
      return;
    }

    players.forEach((player, index) => {
      const row = document.createElement("tr");

      const position = document.createElement("td");
      position.textContent = `#${index + 1}`;

      const nickname = document.createElement("td");
      nickname.textContent = player.nickname || "Sin nickname";

      const points = document.createElement("td");
      points.textContent = `${player.points || 0} pts`;

      row.append(position, nickname, points);
      rankingBody.appendChild(row);
    });
  },
  (error) => {
    console.error("Error cargando ranking de scrims:", error);

    rankingBody.innerHTML = `
      <tr>
        <td colspan="3">No se pudo cargar el ranking.</td>
      </tr>
    `;
  }
);
