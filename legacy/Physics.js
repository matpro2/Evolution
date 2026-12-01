export function resolveCollisions(entities, spatialHash, coreConfig) {
    spatialHash.reset();
    
    for (let entity of entities) {
        spatialHash.insert(entity);
        entity.status.collidingWith = []; 
    }

    spatialHash.findAllPairs((entityA, entityB) => {
        let dx = entityB.status.x - entityA.status.x;
        let dy = entityB.status.y - entityA.status.y;
        let squaredDistance = dx * dx + dy * dy;
        let combinedRadius = entityA.stats.radius + entityB.stats.radius;

        if (squaredDistance < combinedRadius * combinedRadius && squaredDistance > 0.0001) {
            entityA.status.collidingWith.push(entityB);
            entityB.status.collidingWith.push(entityA);

            let distance = Math.sqrt(squaredDistance);
            let normalX = dx / distance;
            let normalY = dy / distance;
            
            let overlapDistance = distance - combinedRadius; 
            
            let totalMass = entityA.stats.mass + entityB.stats.mass;
            if (totalMass === 0) return;
            
            let massRatioA = entityB.stats.mass / totalMass; 
            let massRatioB = entityA.stats.mass / totalMass; 

            // Force d'Anti-chevauchement
            entityA.status.collisionVx += overlapDistance * normalX * massRatioA;
            entityA.status.collisionVy += overlapDistance * normalY * massRatioA;
            entityB.status.collisionVx -= overlapDistance * normalX * massRatioB;
            entityB.status.collisionVy -= overlapDistance * normalY * massRatioB;

            // Knockback (Impulsion)
            let knockbackConst = coreConfig.KNOCKBACK_MULTIPLIER;
            entityA.status.ax -= knockbackConst * massRatioA * normalX * entityB.stats.knockbackScale;
            entityA.status.ay -= knockbackConst * massRatioA * normalY * entityB.stats.knockbackScale;
            entityB.status.ax += knockbackConst * massRatioB * normalX * entityA.stats.knockbackScale;
            entityB.status.ay += knockbackConst * massRatioB * normalY * entityA.stats.knockbackScale;
        }
    });
}

export function updateMovement(entities, coreConfig) {
    for (let entity of entities) {
        // 1. Friction naturelle
        entity.status.vx *= coreConfig.FRICTION;
        entity.status.vy *= coreConfig.FRICTION;
        
        // 2. Ajout de l'intention de mouvement (IA ou knockback)
        entity.status.vx += entity.status.ax;
        entity.status.vy += entity.status.ay;

        // 3. Bridage du mouvement classique à MAX_SPEED (4.0)[cite: 19]
        let speedMagnitude = Math.sqrt(entity.status.vx * entity.status.vx + entity.status.vy * entity.status.vy);
        if (speedMagnitude > coreConfig.MAX_SPEED) {
            entity.status.vx = (entity.status.vx / speedMagnitude) * coreConfig.MAX_SPEED;
            entity.status.vy = (entity.status.vy / speedMagnitude) * coreConfig.MAX_SPEED;
        }

        // 4. NOUVEAU : On ajoute la force anti-chevauchement APRÈS le bridage !
        entity.status.x += entity.status.vx + entity.status.collisionVx;
        entity.status.y += entity.status.vy + entity.status.collisionVy;

        // Blocage aux murs
        if (entity.status.x < entity.stats.radius) { entity.status.x = entity.stats.radius; entity.status.vx *= -1; }
        if (entity.status.x > coreConfig.MAP_WIDTH - entity.stats.radius) { entity.status.x = coreConfig.MAP_WIDTH - entity.stats.radius; entity.status.vx *= -1; }
        if (entity.status.y < entity.stats.radius) { entity.status.y = entity.stats.radius; entity.status.vy *= -1; }
        if (entity.status.y > coreConfig.MAP_HEIGHT - entity.stats.radius) { entity.status.y = coreConfig.MAP_HEIGHT - entity.stats.radius; entity.status.vy *= -1; }

        entity.status.collisionVx = 0;
        entity.status.collisionVy = 0;
        entity.status.ax = 0; 
        entity.status.ay = 0;
    }
}