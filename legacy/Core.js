export const Core = {
    MAP_WIDTH: window.innerWidth * 2,  
    MAP_HEIGHT: window.innerHeight * 2, 
    CELL_SIZE: 250,    
    
    FRICTION: 0.92, 
    MAX_SPEED: 4.0, 
    
    KNOCKBACK_MULTIPLIER: 1.0, 
    REPRODUCTION_COST: 100,
    SPECIES_TOLERANCE: 40, 
    MAX_ENTITIES: 200, 

    COLOR_PURETY_THRESHOLD: 0.5,

    MUTATION_CHANCE: 0.1,     
    MUTATION_MIN_POINTS: 1,    
    MUTATION_MAX_POINTS: 25,   
    DEFAULT_STATS: {
        
        radius:         { base: 10,   perPoint: 1,   color: null },       
        mass:           { base: 1,    perPoint: 1,   color: null },   

        maxHealth:      { base: 50,  perPoint: 25,   color: '#00ff00' }, 
        damage:         { base: 10,   perPoint: 5,   color: '#ff0000' },  
        speed:          { base: 5,    perPoint: 5,   color: '#0000ff' },  
        energyRegen:    { base: 10,   perPoint: 5,   color: '#00ffff' },   
        longevity:      { base: 10,   perPoint: 1,   color: '#aa00ff' },
        vision:         { base: 100,  perPoint: 50,  color: null },  

        healthRegen:    { base: 0,    perPoint: 1,   color: '#ff88ff' },
        armor:          { base: 0,    perPoint: 0.1,   color: '#ffaa00' },  
        lifesteal:      { base: 0,    perPoint: 1,   color: '#ff0055' },  
        reflect:        { base: 0,    perPoint: 1,   color: '#ffff00' },
        healthPerKill:  { base: 0,    perPoint: 1,   color: '#27ae60' },
        knockbackScale: { base: 0,    perPoint: 1, color: null },

        maxEnergy:      { base: 100,  perPoint: 5,   color: null },  

    }
};