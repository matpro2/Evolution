import { Core } from './Core.js';

function hexToRgb(hex) {
    let result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16)
    } : { r: 255, g: 255, b: 255 };
}

export class Entity {
    constructor(id, x, y, config = {}) {
        this.id = id;
        
        this.dna = {};   
        this.stats = {}; 

        let totalColoredPoints = 0;
        let maxColoredPoints = 0;

        for (let statName in Core.DEFAULT_STATS) {
            let pointsInvestis = config[statName] ?? 0; 
            this.dna[statName] = pointsInvestis;
            
            let baseValue = Core.DEFAULT_STATS[statName].base;
            let perPointValue = Core.DEFAULT_STATS[statName].perPoint;
            this.stats[statName] = baseValue + (pointsInvestis * perPointValue);

            if (Core.DEFAULT_STATS[statName].color) {
                totalColoredPoints += pointsInvestis;
                if (pointsInvestis > maxColoredPoints) {
                    maxColoredPoints = pointsInvestis;
                }
            }
        }

        let rSum = 0, gSum = 0, bSum = 0;
        for (let statName in Core.DEFAULT_STATS) {
            if (Core.DEFAULT_STATS[statName].color) { 
                let pts = this.dna[statName];
                let rgb = hexToRgb(Core.DEFAULT_STATS[statName].color);
                rSum += rgb.r * pts;
                gSum += rgb.g * pts;
                bSum += rgb.b * pts;
            }
        }

        let spectrumR = totalColoredPoints > 0 ? Math.round(rSum / totalColoredPoints) : 255;
        let spectrumG = totalColoredPoints > 0 ? Math.round(gSum / totalColoredPoints) : 255;
        let spectrumB = totalColoredPoints > 0 ? Math.round(bSum / totalColoredPoints) : 255;

        let specialization = 0;
        if (totalColoredPoints > 0) {
            let highestRatio = maxColoredPoints / totalColoredPoints; 
            specialization = Math.min(1.0, highestRatio / Core.COLOR_PURETY_THRESHOLD);
        }

        let finalR = Math.round(spectrumR * specialization + 255 * (1 - specialization));
        let finalG = Math.round(spectrumG * specialization + 255 * (1 - specialization));
        let finalB = Math.round(spectrumB * specialization + 255 * (1 - specialization));

        this.color = `rgb(${finalR}, ${finalG}, ${finalB})`;

        this.status = {
            x: x,
            y: y,
            vx: 0, 
            vy: 0,
            ax: 0,
            ay: 0,
            collisionVx: 0,
            collisionVy: 0,
            health: this.stats.maxHealth,
            energy: 0, 
            collidingWith: [],
            age: 0 // Commence à 0
        };
    }

    getEfficiency() {
        let primeAge = this.stats.longevity * 0.5;
        if (this.status.age <= primeAge) return 1.0; 
        
        let declinePhase = this.stats.longevity - primeAge;
        let timeInDecline = this.status.age - primeAge;
        let ratio = 1.0 - (timeInDecline / declinePhase);
        
        return Math.max(0.1, ratio); 
    }

    isHostileTowards(other, tolerance) {
        let totalDifference = 0;
        for (let statName in Core.DEFAULT_STATS) {
            let myPoints = this.dna[statName];
            let theirPoints = other.dna[statName];
            totalDifference += Math.abs(myPoints - theirPoints);
        }
        return totalDifference >= tolerance;
    }

    draw(ctx) {
        // --- NOUVEAU : OPACITÉ ---
        // On lie la transparence de l'entité à son efficacité (donc sa vieillesse)
        let efficiency = this.getEfficiency();
        ctx.globalAlpha = efficiency; 

        // Dessin du corps
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.status.x, this.status.y, this.stats.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#2f3640';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Dimensions
        const barWidth = Math.max(45, this.stats.radius * 2.5); 
        const barHeight = 10;
        
        // Positions Y empilées pour les 3 barres
        const ageY = this.status.y - this.stats.radius - 37;
        const hpY = this.status.y - this.stats.radius - 25;
        const enY = this.status.y - this.stats.radius - 13;

        ctx.font = '9px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        // --- NOUVEAU : BARRE D'ÂGE (Se remplit avec le temps) ---
        ctx.fillStyle = '#2c3e50'; // Fond sombre
        ctx.fillRect(this.status.x - barWidth / 2, ageY, barWidth, barHeight);
        
        ctx.fillStyle = '#9b59b6'; // Violet temporel
        let ageRatio = Math.max(0, Math.min(1, this.status.age / this.stats.longevity));
        ctx.fillRect(this.status.x - barWidth / 2, ageY, barWidth * ageRatio, barHeight);
        
        ctx.fillStyle = 'white';
        let currentAge = Math.floor(this.status.age);
        let maxAge = Math.floor(this.stats.longevity);
        ctx.fillText(`${currentAge}/${maxAge}`, this.status.x, ageY + barHeight / 2);

        // --- BARRE DE VIE ---
        ctx.fillStyle = '#e74c3c';
        ctx.fillRect(this.status.x - barWidth / 2, hpY, barWidth, barHeight);
        ctx.fillStyle = '#2ecc71';
        let healthRatio = Math.max(0, this.status.health / this.stats.maxHealth);
        ctx.fillRect(this.status.x - barWidth / 2, hpY, barWidth * healthRatio, barHeight);
        
        ctx.fillStyle = 'white';
        let currentHp = Math.floor(Math.max(0, this.status.health));
        let maxHp = Math.floor(this.stats.maxHealth);
        ctx.fillText(`${currentHp}/${maxHp}`, this.status.x, hpY + barHeight / 2);

        // --- BARRE D'ÉNERGIE ---
        ctx.fillStyle = '#7f8c8d'; 
        ctx.fillRect(this.status.x - barWidth / 2, enY, barWidth, barHeight);
        ctx.fillStyle = '#3498db'; 
        let energyRatio = Math.max(0, Math.min(1, this.status.energy / this.stats.maxEnergy));
        ctx.fillRect(this.status.x - barWidth / 2, enY, barWidth * energyRatio, barHeight);

        ctx.fillStyle = 'white';
        let currentEn = Math.floor(this.status.energy);
        let maxEn = Math.floor(this.stats.maxEnergy);
        ctx.fillText(`${currentEn}/${maxEn}`, this.status.x, enY + barHeight / 2);

        // --- IMPORTANT : RAZ DE L'OPACITÉ ---
        // On remet globalAlpha à 1 pour ne pas rendre tout le reste du jeu transparent !
        ctx.globalAlpha = 1.0;
    }
}