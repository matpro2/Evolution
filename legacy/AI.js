export function updateAI(entities, coreConfig) {
    for (let entity of entities) {
        if (entity.status.health <= 0) continue;

        let nearestTarget = null;
        let minDistanceSq = entity.stats.vision * entity.stats.vision; 

        for (let other of entities) {
            if (entity === other || other.status.health <= 0) continue;

            // --- NOUVEAU : On ignore ceux de la même espèce ---
            if (!entity.isHostileTowards(other, coreConfig.SPECIES_TOLERANCE)) continue;

            let dx = other.status.x - entity.status.x;
            let dy = other.status.y - entity.status.y;
            let squaredDistance = dx * dx + dy * dy;

            if (squaredDistance < minDistanceSq) {
                minDistanceSq = squaredDistance;
                nearestTarget = other;
            }
        }

        if (nearestTarget) {
            let dx = nearestTarget.status.x - entity.status.x;
            let dy = nearestTarget.status.y - entity.status.y;
            let distance = Math.sqrt(dx * dx + dy * dy);

            if (distance > 0) {
                let nx = dx / distance;
                let ny = dy / distance;

                let currentSpeed = entity.stats.speed * entity.getEfficiency();

                entity.status.vx += nx * currentSpeed * 0.1;
                entity.status.vy += ny * currentSpeed * 0.1;
            }
        }
    }
}