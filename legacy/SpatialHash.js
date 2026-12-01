export class SpatialHash {
    constructor(cellSize, width, height) {
        this.cellSize = cellSize;
        this.cols = Math.ceil(width / cellSize);
        this.rows = Math.ceil(height / cellSize);
        this.cells = new Map();
    }

    _generateKey(x, y) {
        return `${x},${y}`;
    }

    reset() {
        this.cells.clear();
    }

    insert(entity) {
        // MAJ : On accède à status.x et status.y
        let cellX = Math.floor(entity.status.x / this.cellSize);
        let cellY = Math.floor(entity.status.y / this.cellSize);
        
        cellX = Math.max(0, Math.min(this.cols - 1, cellX));
        cellY = Math.max(0, Math.min(this.rows - 1, cellY));
        
        let key = this._generateKey(cellX, cellY);
        if (!this.cells.has(key)) {
            this.cells.set(key, []);
        }
        this.cells.get(key).push(entity);
    }

    findAllPairs(callback) {
        const neighborOffsets = [[1, 0], [0, 1], [1, 1], [-1, 1]];

        for (let [key, cellEntities] of this.cells.entries()) {
            let [cellX, cellY] = key.split(',').map(Number);

            for (let i = 0; i < cellEntities.length; i++) {
                for (let j = i + 1; j < cellEntities.length; j++) {
                    callback(cellEntities[i], cellEntities[j]);
                }
            }

            for (let offset of neighborOffsets) {
                let neighborX = cellX + offset[0];
                let neighborY = cellY + offset[1];
                
                if (neighborX >= 0 && neighborX < this.cols && neighborY >= 0 && neighborY < this.rows) {
                    let neighborKey = this._generateKey(neighborX, neighborY);
                    
                    if (this.cells.has(neighborKey)) {
                        let neighborEntities = this.cells.get(neighborKey);
                        for (let entityA of cellEntities) {
                            for (let entityB of neighborEntities) {
                                callback(entityA, entityB);
                            }
                        }
                    }
                }
            }
        }
    }
}