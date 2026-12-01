export function updateVitals(entities, deltaTime) {
    for (let entity of entities) {
        if (entity.status.health <= 0) continue;

        let efficiency = entity.getEfficiency();

        // 1. Régénération d'Énergie
        if (entity.status.energy < entity.stats.maxEnergy) {
            entity.status.energy += entity.stats.energyRegen * efficiency * deltaTime;
            if (entity.status.energy > entity.stats.maxEnergy) {
                entity.status.energy = entity.stats.maxEnergy;
            }
        }

        // 2. Régénération de Vie
        if (entity.status.health < entity.stats.maxHealth) {
            // La régénération est affectée par la vieillesse (efficiency)
            entity.status.health += entity.stats.healthRegen * efficiency * deltaTime;
            
            // On s'assure de ne pas dépasser les PV max
            if (entity.status.health > entity.stats.maxHealth) {
                entity.status.health = entity.stats.maxHealth;
            }
        }

        // 3. L'âge avance
        entity.status.age += deltaTime;

        // 4. Mort de vieillesse
        if (entity.status.age > entity.stats.longevity) {
            let overAge = entity.status.age - entity.stats.longevity;
            
            // Le taux de dégénérescence : 5% de base (0.05) + 1% (0.01) par seconde dépassée
            let degenerationRate = 0.05 + (overAge * 0.01);
            
            // Les dégâts sont calculés en fonction des PV maximum de l'entité
            entity.status.health -= (entity.stats.maxHealth * degenerationRate) * deltaTime; 
        }
    }
}

export function applyDamage(entities, coreConfig) {
    for (let a of entities) {
        if (a.status.health <= 0) continue;

        for (let b of a.status.collidingWith) {
            if (b.status.health <= 0) continue; 
            if (a.id >= b.id) continue; 

            if (!a.isHostileTowards(b, coreConfig.SPECIES_TOLERANCE)) continue;

            let effA = a.getEfficiency();
            let effB = b.getEfficiency();

            // 1. Dégâts bruts
            let rawDamageToB = a.stats.damage * effA;
            let rawDamageToA = b.stats.damage * effB;

            // 2. Application de l'Armure (Réduction fixe)
            let armorA = a.stats.armor * effA;
            let armorB = b.stats.armor * effB;

            let actualDamageToB = Math.max(0, rawDamageToB - armorB);
            let actualDamageToA = Math.max(0, rawDamageToA - armorA);

            // 3. Calcul du Lifesteal (% des dégâts réellement infligés)
            let lifestealA = actualDamageToB * ((a.stats.lifesteal * effA) / 100);
            let lifestealB = actualDamageToA * ((b.stats.lifesteal * effB) / 100);

            // 4. Calcul du Reflect (% des dégâts subis renvoyés à l'attaquant)
            let reflectA = actualDamageToA * ((a.stats.reflect * effA) / 100); // A renvoie des dégâts à B
            let reflectB = actualDamageToB * ((b.stats.reflect * effB) / 100); // B renvoie des dégâts à A

            // 5. Application des blessures (Dégâts subis + Dégâts renvoyés par l'autre)
            if (actualDamageToA > 0 || reflectB > 0) {
                a.status.health -= (actualDamageToA + reflectB);
            }
            if (actualDamageToB > 0 || reflectA > 0) {
                b.status.health -= (actualDamageToB + reflectA);
            }

            // 6. Application des soins (Lifesteal)
            // On s'assure que l'entité n'est pas morte sous le coup avant de se soigner
            if (a.status.health > 0 && lifestealA > 0) {
                a.status.health = Math.min(a.stats.maxHealth, a.status.health + lifestealA);
            }
            if (b.status.health > 0 && lifestealB > 0) {
                b.status.health = Math.min(b.stats.maxHealth, b.status.health + lifestealB);
            }

            // 7. Récompenses d'assassinat (Énergie et Soin sur Kill)
            if (b.status.health <= 0) {
                // Le vainqueur (A) vole l'énergie du vaincu (B)
                if (b.status.energy > 0) {
                    a.status.energy = Math.min(a.stats.maxEnergy, a.status.energy + b.status.energy);
                    b.status.energy = 0; 
                }
                
                // Le vainqueur (A) se soigne (Health Per Kill)
                if (a.status.health > 0 && a.stats.healthPerKill > 0) {
                    let healAmount = a.stats.healthPerKill * effA;
                    a.status.health = Math.min(a.stats.maxHealth, a.status.health + healAmount);
                }
            }

            if (a.status.health <= 0) {
                // Le vainqueur (B) vole l'énergie du vaincu (A)
                if (a.status.energy > 0) {
                    b.status.energy = Math.min(b.stats.maxEnergy, b.status.energy + a.status.energy);
                    a.status.energy = 0; 
                }
                
                // Le vainqueur (B) se soigne (Health Per Kill)
                if (b.status.health > 0 && b.stats.healthPerKill > 0) {
                    let healAmount = b.stats.healthPerKill * effB;
                    b.status.health = Math.min(b.stats.maxHealth, b.status.health + healAmount);
                }
            }
        }
    }
}

export function cleanDeadEntities(entities) {
    for (let i = entities.length - 1; i >= 0; i--) {
        if (entities[i].status.health <= 0) {
            entities.splice(i, 1);
        }
    }
}