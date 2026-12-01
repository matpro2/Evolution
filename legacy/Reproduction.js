import { Entity } from './Entity.js'; 

export function handleReproduction(entities, coreConfig) {
    let newborns = []; 

    for (let entity of entities) {
        
        if (entities.length + newborns.length >= coreConfig.MAX_ENTITIES) {
            break; 
        }

        if (entity.status.health > 0 && entity.status.energy >= coreConfig.REPRODUCTION_COST) {
            
            entity.status.energy -= coreConfig.REPRODUCTION_COST;

            // 1. On copie l'ADN du parent
            let mutatedDna = { ...entity.dna };
            let statsKeys = Object.keys(mutatedDna);

            // 2. On évalue chaque statistique indépendamment pour une mutation possible
            for (let stat of statsKeys) {
                if (Math.random() < coreConfig.MUTATION_CHANCE) {
                    
                    // Détermination du nombre de points à gagner
                    let pointsToGain = Math.floor(Math.random() * (coreConfig.MUTATION_MAX_POINTS - coreConfig.MUTATION_MIN_POINTS + 1)) + coreConfig.MUTATION_MIN_POINTS;
                    
                    // On isole les autres stats et on les mélange au hasard 
                    // (Cela permet que le point restant à retirer tombe sur une stat aléatoire)
                    let otherStats = statsKeys.filter(k => k !== stat);
                    otherStats.sort(() => Math.random() - 0.5); 
                    
                    let pointsStolen = 0;
                    
                    // On vole les points un par un, équitablement, tant qu'il nous en faut
                    while (pointsStolen < pointsToGain) {
                        let stoleInThisRound = false;
                        
                        // On fait un tour sur toutes les autres statistiques
                        for (let i = 0; i < otherStats.length && pointsStolen < pointsToGain; i++) {
                            let target = otherStats[i];
                            
                            // On vérifie qu'on ne descend pas en dessous de 0 point
                            if (mutatedDna[target] > 0) {
                                mutatedDna[target]--;
                                pointsStolen++;
                                stoleInThisRound = true;
                            }
                        }
                        
                        // Si on a fait un tour complet et que personne n'a de points à voler (tout est à 0), on arrête
                        if (!stoleInThisRound) break; 
                    }
                    
                    // On ajoute uniquement les points qu'on a réussi à voler pour garder le total intact
                    mutatedDna[stat] += pointsStolen;
                }
            }

            // 3. Création du clone avec l'ADN muté
            let clone = new Entity(
                Math.random().toString(36).substr(2, 9), 
                entity.status.x + (Math.random() - 0.5) * 10, 
                entity.status.y + (Math.random() - 0.5) * 10,
                mutatedDna // On passe l'ADN modifié au nouveau né
            );

            clone.status.vx = (Math.random() - 0.5) * 4; 
            clone.status.vy = (Math.random() - 0.5) * 4;

            newborns.push(clone);
        }
    }

    for (let newborn of newborns) {
        entities.push(newborn);
    }
}