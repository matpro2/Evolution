import { Core } from './Core.js';
import { SpatialHash } from './SpatialHash.js';
import { Entity } from './Entity.js';
import { updateAI } from './AI.js'; 
import { resolveCollisions, updateMovement } from './Physics.js';
import { updateVitals, applyDamage, cleanDeadEntities } from './Combat.js';
import { handleReproduction } from './Reproduction.js';

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

let camera = { x: 0, y: 0, zoom: 1 };
let drag = { active: false, startX: 0, startY: 0 };

function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    constrainCamera();
}
window.addEventListener('resize', resizeCanvas);

function constrainCamera() {
    const minZoomX = canvas.width / Core.MAP_WIDTH;
    const minZoomY = canvas.height / Core.MAP_HEIGHT;
    const minZoom = Math.max(minZoomX, minZoomY);
    camera.zoom = Math.max(minZoom, Math.min(camera.zoom, 4));

    const minX = canvas.width - (Core.MAP_WIDTH * camera.zoom);
    const minY = canvas.height - (Core.MAP_HEIGHT * camera.zoom);
    camera.x = Math.max(minX, Math.min(camera.x, 0));
    camera.y = Math.max(minY, Math.min(camera.y, 0));
}

canvas.addEventListener('mousedown', (e) => { drag.active = true; drag.startX = e.clientX - camera.x; drag.startY = e.clientY - camera.y; });
window.addEventListener('mousemove', (e) => { if (drag.active) { camera.x = e.clientX - drag.startX; camera.y = e.clientY - drag.startY; constrainCamera(); }});
window.addEventListener('mouseup', () => { drag.active = false; });
canvas.addEventListener('wheel', (e) => {
    e.preventDefault(); 
    const mouseWorldX = (e.clientX - camera.x) / camera.zoom;
    const mouseWorldY = (e.clientY - camera.y) / camera.zoom;
    camera.zoom += (e.deltaY > 0 ? -1 : 1) * 0.1;
    camera.x = e.clientX - mouseWorldX * camera.zoom;
    camera.y = e.clientY - mouseWorldY * camera.zoom;
    constrainCamera(); 
}, { passive: false });

// --- VARIABLES GRAPHIQUE CHART.JS ---
let historyTimer = 0;
const HISTORY_INTERVAL = 1.0;     
const MAX_HISTORY_POINTS = 100;   
let chartInstance = null;

// 1. Initialisation du graphique Chart.js
function initChart() {
    const chartCanvas = document.getElementById('statsChart');
    if (!chartCanvas) return;
    
    const ctxChart = chartCanvas.getContext('2d');
    
    const datasets = Object.keys(Core.DEFAULT_STATS).map(key => {
        return {
            label: key,
            data: [],
            borderColor: Core.DEFAULT_STATS[key].color || '#ecf0f1',
            borderWidth: 2,
            tension: 0.3,    
            pointRadius: 0,  
            fill: false
        };
    });

    // eslint-disable-next-line no-undef
    chartInstance = new Chart(ctxChart, {
        type: 'line',
        data: { labels: [], datasets: datasets },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false, 
            scales: {
                x: { display: false }, 
                y: { display: true, beginAtZero: true, grid: { color: 'rgba(255,255,255,0.1)' }, ticks: { color: '#bdc3c7' } }
            },
            plugins: {
                legend: { display: false }, 
                tooltip: { enabled: true, mode: 'index', intersect: false } 
            },
            interaction: {
                mode: 'index',
                intersect: false,
            }
        }
    });
}
initChart();

// 2. Mise à jour de l'UI des statistiques et du graphique
function updateStatsUI(entities, deltaTime) {
    const statsContent = document.getElementById('statsContent');
    if (!statsContent) return;

    let totalEntities = entities.length;
    if (totalEntities === 0) {
        statsContent.innerHTML = '<p style="color: #bdc3c7; font-style: italic; margin: 0;">Population : 0</p>';
        return;
    }

    let sums = {};
    for (let key in Core.DEFAULT_STATS) sums[key] = 0;

    for (let entity of entities) {
        for (let key in Core.DEFAULT_STATS) sums[key] += entity.dna[key];
    }

    let averages = {};
    for (let key in Core.DEFAULT_STATS) {
        averages[key] = sums[key] / totalEntities;
    }

    // --- ALIMENTER CHART.JS ---
    historyTimer += deltaTime;
    if (historyTimer >= HISTORY_INTERVAL && chartInstance) {
        
        chartInstance.data.labels.push('');
        if (chartInstance.data.labels.length > MAX_HISTORY_POINTS) {
            chartInstance.data.labels.shift();
        }

        let i = 0;
        for (let key in Core.DEFAULT_STATS) {
            chartInstance.data.datasets[i].data.push(averages[key]);
            if (chartInstance.data.datasets[i].data.length > MAX_HISTORY_POINTS) {
                chartInstance.data.datasets[i].data.shift();
            }
            i++;
        }
        chartInstance.update(); 
        historyTimer = 0;
    }

    // --- MISE À JOUR DU TEXTE ---
    let statsList = Object.keys(Core.DEFAULT_STATS).map(key => {
        return { key: key, avg: averages[key], color: Core.DEFAULT_STATS[key].color || '#ecf0f1' };
    });

    statsList.sort((a, b) => b.avg - a.avg);

    let html = `<p style="margin: 0 0 10px 0; font-weight: bold; text-align: center;">Population : ${totalEntities} / ${Core.MAX_ENTITIES}</p>`;
    for (let stat of statsList) {
        html += `
        <div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
            <span style="color: ${stat.color}; text-transform: capitalize; font-weight: bold;">${stat.key}</span>
            <span>${stat.avg.toFixed(1)} pts</span>
        </div>`;
    }
    statsContent.innerHTML = html;
}

// Création d'entité aléatoire avec distribution pondérée exponentielle
function createRandomEntity(id, x, y, totalPoints) {
    let statsKeys = Object.keys(Core.DEFAULT_STATS);
    let dna = {};
    
    statsKeys.forEach(key => dna[key] = 0);
    let pointsLeft = totalPoints; 

    let weights = {};
    let totalWeight = 0;
    statsKeys.forEach(key => {
        let weight = Math.pow(Math.random(), 3); 
        weights[key] = weight;
        totalWeight += weight;
    });

    let pointsGiven = 0;
    statsKeys.forEach(key => {
        let pts = Math.floor((weights[key] / totalWeight) * pointsLeft);
        dna[key] += pts;
        pointsGiven += pts;
    });

    let remainder = pointsLeft - pointsGiven;
    for (let i = 0; i < remainder; i++) {
        let randomStat = statsKeys[Math.floor(Math.random() * statsKeys.length)];
        dna[randomStat]++;
    }

    return new Entity(id, x, y, dna);
}

const spatialHash = new SpatialHash(Core.CELL_SIZE, Core.MAP_WIDTH, Core.MAP_HEIGHT);
const entities = [];

// GESTION DU SPAWN MANUEL
let entityIdCounter = 0;
const spawnButton = document.getElementById('spawnButton');

if (spawnButton) {
    spawnButton.addEventListener('click', () => {
        let spawnX = (Core.MAP_WIDTH / 2) + (Math.random() - 0.5) * 400;
        let spawnY = (Core.MAP_HEIGHT / 2) + (Math.random() - 0.5) * 400;

        let newSpecies = createRandomEntity(
            'species_' + entityIdCounter, 
            spawnX, 
            spawnY, 
            200 
        );
        
        entities.push(newSpecies);
        entityIdCounter++;
    });
}

resizeCanvas();
camera.zoom = Math.max(canvas.width / Core.MAP_WIDTH, canvas.height / Core.MAP_HEIGHT); 
camera.x = (canvas.width - (Core.MAP_WIDTH * camera.zoom)) / 2;
camera.y = (canvas.height - (Core.MAP_HEIGHT * camera.zoom)) / 2;
constrainCamera();

let lastTime = 0;

// Boucle Principale
function gameLoop(timestamp) {
    let deltaTime = (timestamp - lastTime) / 1000;
    if (lastTime === 0) deltaTime = 0; 
    lastTime = timestamp;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.translate(camera.x, camera.y);
    ctx.scale(camera.zoom, camera.zoom);

    ctx.fillStyle = '#2c3e50'; 
    ctx.fillRect(0, 0, Core.MAP_WIDTH, Core.MAP_HEIGHT);
    ctx.strokeStyle = '#718093'; 
    ctx.lineWidth = 10;
    ctx.strokeRect(0, 0, Core.MAP_WIDTH, Core.MAP_HEIGHT);

    // Mises à jour Logiques
    updateAI(entities, Core);
    resolveCollisions(entities, spatialHash, Core);
    updateMovement(entities, Core);

    updateVitals(entities, deltaTime);
    applyDamage(entities, Core); 
    cleanDeadEntities(entities);
    
    handleReproduction(entities, Core);

    // Interface
    updateStatsUI(entities, deltaTime);

    // Rendu Visuel
    for (let entity of entities) {
        entity.draw(ctx);
    }

    requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);