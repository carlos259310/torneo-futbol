/**
 * results.js — Match results + scorers table
 * Data sources: results.json (playerId refs) + roster.json (player details)
 */

document.addEventListener('DOMContentLoaded', initResults);

// ─── State ───────────────────────────────────────────────────────────────────
let roster = {};   // roster.players map, keyed by id

// ─── Bootstrap ───────────────────────────────────────────────────────────────
function initResults() {
    Promise.all([
        fetch('./data/results.json').then(r => r.json()),
        fetch('./data/roster.json').then(r => r.json()),
        fetch('./data/positions.json').then(r => r.json()).catch(() => null)
    ])
    .then(([resultsData, rosterData, positionsData]) => {
        roster = rosterData.players || {};
        if (positionsData) renderPositionsTable(positionsData);
        renderResults(resultsData.matches);
        renderScorersTable(resultsData.matches);
    })
    .catch(err => console.error('[Results] Error cargando datos:', err));
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Direct O(1) lookup by playerId — no fuzzy matching needed */
const getPlayer = (playerId) => roster[playerId] || null;

/** "Juan (SENA)" → badge + name, plus vet tag if applicable */
function playerTag(playerId) {
    const p = getPlayer(playerId);
    if (!p) return `Jugador #${playerId}`;
    const vet = p.veteran ? ' <span class="vet-badge">VET</span>' : '';
    return `${p.name}${vet}`;
}

/** Build inline scorer chips for match details */
function buildScorerChips(scorers) {
    if (!scorers?.length) return '';
    const chips = scorers.map(s => {
        const p = getPlayer(s.playerId);
        const name = p ? p.name : `#${s.playerId}`;
        const balls = '⚽'.repeat(s.goals);
        return `<span class="scorer-chip">${balls} ${name} (${s.goals})</span>`;
    }).join('');
    return `<div class="match-scorers-inline">
                <span class="detail-title">Goleadores:</span>
                <div class="scorer-chips">${chips}</div>
            </div>`;
}

/** Lightweight confetti within a card */
function spawnConfetti(card) {
    const layer = card.querySelector('.confetti-layer');
    if (!layer || layer.dataset.fired) return;
    layer.dataset.fired = '1';
    const colors = ['#22c55e','#facc15','#3b82f6','#f43f5e','#a855f7','#fb923c'];
    for (let i = 0; i < 24; i++) {
        const dot = document.createElement('span');
        dot.className = 'confetti-dot';
        dot.style.cssText = `left:${Math.random()*100}%;background:${colors[i%colors.length]};
            animation-delay:${(Math.random()*1).toFixed(2)}s;
            width:${6+Math.random()*6}px;height:${6+Math.random()*6}px;`;
        layer.appendChild(dot);
    }
}

// ─── Render: Positions Table ──────────────────────────────────────────────────
function renderPositionsTable(data) {
    const container = document.getElementById('positions-container');
    if (!container || !data || !data.tabla_posiciones) return;

    if (!data.tabla_posiciones.length) {
        container.innerHTML = buildEmptyState(
            'fa-list-ol',
            'La tabla comienza en cero',
            'Las posiciones aparecerán aquí cuando se registre la primera jornada del nuevo torneo.'
        );
        container.classList.add('empty-section');
        container.style.display = 'block';
        return;
    }
    
    // Sort table by points (descending), then goal difference, then goals scored
    const sorted = [...data.tabla_posiciones].sort((a, b) => {
        if (b.puntos !== a.puntos) return b.puntos - a.puntos;
        if (b.dg !== a.dg) return b.dg - a.dg;
        return b.gf - a.gf;
    });

    const rows = sorted.map((t, index) => {
        const rank = index + 1;
        const normalizedName = t.equipo.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const isOurTeam = normalizedName === 'transito giron' || normalizedName === 'transito de giron';
        const rowClass = isOurTeam ? `our-team` : '';
        
        return `
            <tr class="${rowClass}">
                <td>
                    <div class="pos-team">
                        <span class="pos-rank-box">${rank}</span>
                        ${t.equipo}
                    </div>
                </td>
                <td>${t.pj}</td>
                <td>${t.pg}</td>
                <td>${t.pe}</td>
                <td>${t.pp}</td>
                <td>${t.gf}</td>
                <td>${t.gc}</td>
                <td>${t.dg > 0 ? '+'+t.dg : t.dg}</td>
                <td class="pos-pts">${t.puntos}</td>
            </tr>
        `;
    }).join('');

    container.innerHTML = `
        <div class="positions-header">
            <i class="fas fa-list-ol"></i>
            <span>Tabla de Posiciones - ${data.torneo || 'Torneo'}</span>
        </div>
        <div class="positions-info">
            <i class="fas fa-info-circle"></i>
            <span>La actualización depende del organizador oficial. (Info del: ${data.ultima_actualizacion || 'Reciente'})</span>
        </div>
        <div class="positions-table-wrap">
            <table class="pos-table">
                <thead>
                    <tr>
                        <th style="text-align: left; padding-left: 1rem; width: 40%;">POSICIÓN / EQUIPO</th>
                        <th>PJ</th>
                        <th>PG</th>
                        <th>PE</th>
                        <th>PP</th>
                        <th>GF</th>
                        <th>GC</th>
                        <th>DG</th>
                        <th>PTS</th>
                    </tr>
                </thead>
                <tbody>
                    ${rows}
                </tbody>
            </table>
        </div>
    `;
    container.style.display = 'block';
}

// ─── Render: Match Cards ──────────────────────────────────────────────────────
function renderResults(matches) {
    const grid = document.getElementById('results-grid');
    const playoffGrid = document.getElementById('quarterfinals-grid');
    const playoffSection = document.getElementById('quarterfinals-section');
    if (!grid || !playoffGrid || !playoffSection) return;
    grid.innerHTML = '';
    playoffGrid.innerHTML = '';
    playoffSection.style.display = 'none';

    if (!matches.length) {
        grid.innerHTML = buildEmptyState(
            'fa-calendar-plus',
            'Nuevo torneo, nueva historia',
            'Los resultados se mostrarán aquí después del primer partido.'
        );
        return;
    }

    const regularMatches = matches.filter(match => match.phase !== 'Cuartos de final');
    const quarterfinalMatches = matches.filter(match => match.phase === 'Cuartos de final');

    if (!regularMatches.length) {
        grid.innerHTML = buildEmptyState(
            'fa-calendar-plus',
            'Sin partidos de fase regular',
            'Los resultados de fase regular aparecerán aquí.'
        );
    }

    matches.forEach(match => {
        const isWin  = match.homeScore > match.awayScore;
        const isDraw = match.homeScore === match.awayScore;
        const resultClass = isWin ? 'match-win' : isDraw ? 'match-draw' : 'match-loss';
        const badge = isWin
            ? '<span class="result-badge win-badge">Victoria</span>'
            : isDraw
                ? '<span class="result-badge draw-badge">Empate</span>'
                : '<span class="result-badge loss-badge">Derrota</span>';

        const card = document.createElement('div');
        const specialClass = match.specialAnimation ? ` match-special match-special-${match.specialAnimation}` : '';
        card.className = `match-card ${resultClass}${specialClass}`;

        card.innerHTML = `
            <div class="match-header">
                <div class="match-top-row">
                    <div class="match-date-wrap">
                        ${match.phase ? `<span class="match-phase">${match.phase}</span>` : ''}
                        <span class="match-date">${formatDate(match.date)}</span>
                    </div>
                    ${badge}
                </div>
                <div class="scoreboard">
                    <span class="team">${match.homeTeam}</span>
                    <span class="score${isWin?' score-win':''}">${match.homeScore}</span>
                    <span class="vs">VS</span>
                    <span class="score${(!isWin&&!isDraw)?' score-loss':''}">${match.awayScore}</span>
                    <span class="team">${match.awayTeam}</span>
                </div>
                <span class="match-status">${match.status}</span>
                ${match.specialMotivation ? `
                    <div class="motivation-message" role="note">
                        <i class="fas fa-futbol"></i>
                        <span>${match.specialMotivation}</span>
                    </div>
                ` : ''}
            </div>
            <div class="match-details">
                ${buildScorerChips(match.scorers)}
                <div class="detail-section">
                    <span class="detail-title">Fortalezas:</span>
                    <div class="detail-items">
                        ${(match.strengths||[]).map(s => `<div class="detail-item strength-item">${s}</div>`).join('')}
                    </div>
                </div>
                <div class="detail-section">
                    <span class="detail-title">Aspectos a Mejorar:</span>
                    <div class="detail-items">
                        ${(match.improvements||[]).map(i => `<div class="detail-item improvement-item">${i}</div>`).join('')}
                    </div>
                </div>
            </div>
            <div class="details-toggle">
                <span class="toggle-text">Ver detalles</span>
                <i class="fas fa-chevron-down toggle-icon"></i>
            </div>
            ${isWin ? '<div class="confetti-layer" aria-hidden="true"></div>' : ''}
        `;

        // Confetti fires on render, not on click
        if (isWin) requestAnimationFrame(() => spawnConfetti(card));

        card.onclick = () => {
            const expanded = card.classList.contains('expanded');
            // Close all other open cards
            document.querySelectorAll('.match-card.expanded').forEach(c => {
                if (c !== card) {
                    c.classList.remove('expanded');
                    c.querySelector('.toggle-text').textContent = 'Ver detalles';
                }
            });
            // Toggle this one
            card.classList.toggle('expanded', !expanded);
            card.querySelector('.toggle-text').textContent = expanded ? 'Ver detalles' : 'Ocultar';
        };

        if (match.phase === 'Cuartos de final') {
            playoffGrid.appendChild(card);
        } else {
            grid.appendChild(card);
        }
    });

    if (quarterfinalMatches.length) {
        playoffSection.style.display = 'block';
    }
}

function buildEmptyState(icon, title, copy) {
    return `
        <div class="empty-state">
            <span class="empty-state-icon"><i class="fas ${icon}"></i></span>
            <h3>${title}</h3>
            <p>${copy}</p>
        </div>
    `;
}

// ─── Render: Scorers Table ────────────────────────────────────────────────────
function renderScorersTable(matches) {
    const section = document.getElementById('scorers-section');
    if (!section) return;

    // Aggregate goals by playerId
    const totals = {};
    matches.forEach(m => {
        (m.scorers || []).forEach(({ playerId, goals }) => {
            totals[playerId] = (totals[playerId] || 0) + goals;
        });
    });

    if (!Object.keys(totals).length) { section.style.display = 'none'; return; }

    const sorted = Object.entries(totals).sort((a, b) => b[1] - a[1]);

    const rows = sorted.map(([id, goals], i) => {
        const p = getPlayer(id);
        const name    = p ? p.name : `#${id}`;
        const number  = p ? `#${p.number}` : '';
        const rating  = p ? `⭐ ${p.rating}` : '';
        const vet     = p?.veteran ? '<span class="vet-badge">VET</span>' : '';
        const rank    = i + 1;
        const balls   = '⚽'.repeat(Math.min(goals, 5)) + (goals > 5 ? '+' : ''); // cap balls visually if too many
        const topClass= i < 3 ? ` rank-${rank}-scorer` : '';
        
        return `
        <div class="scorer-row${topClass}">
            <div class="sc-rank-col">
                <span class="scorer-rank-box">${rank}</span>
            </div>
            <div class="sc-info-col">
                <span class="scorer-fullname">${name} ${vet}</span>
                <span class="scorer-meta">${number}${rating ? ' · '+rating : ''}</span>
            </div>
            <div class="sc-goals-col">
                <span class="scorer-balls" title="${goals} goles">${balls}</span>
                <span class="scorer-count">${goals}</span>
            </div>
        </div>`;
    }).join('');

    section.innerHTML = `
        <div class="scorers-header">
            <i class="fas fa-futbol"></i>
            <span>Tabla de Goleadores</span>
        </div>
        <div class="scorers-table-wrap">
            <div class="scorers-cols">
                <div class="sc-col-center">POS</div>
                <div>JUGADOR</div>
                <div class="sc-col-right">GOLES</div>
            </div>
            <div class="scorers-list">${rows}</div>
        </div>
    `;
    section.style.display = 'block';
}

// ─── Utils ────────────────────────────────────────────────────────────────────
function formatDate(dateStr) {
    return new Date(dateStr + 'T00:00:00').toLocaleDateString('es-ES', {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
    });
}
