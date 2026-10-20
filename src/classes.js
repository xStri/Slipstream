import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import {game, delta} from "./globals.js";
import {inputHandlers, pressedInputs} from "./input_handler.js";
import {Vector2, lerp, tween, randFloat, randInt, clamp, xLimit, yLimit} from "./game_math.js";


// Preloads //

const loader = new GLTFLoader();

export var scnEntities = null;
loader.load('assets/models/entities.glb', 
    (gltf) => {
        scnEntities = gltf.scene

        // material overrides & precompilation
        for (const child of scnEntities.children) {
            if (!child.material) continue;

            switch (child.name) {
                case "Arrowfish":
                    child.material = new THREE.MeshPhongMaterial({
                        color: 0xffffff,
                        flatShading: false,
                        shininess: 1024
                    });
            }
        }
        game.renderer.compile(scnEntities, game.camera, game.scene);
    },
    undefined, (error) => console.error(error)
);


export var scnParticles = null;
loader.load('assets/models/particles.glb', 
    (gltf) => {
        scnParticles = gltf.scene

        for (const child of scnParticles.children) {
            if (!child.material) continue;

            switch (child.name) {
                case "Shadow": case "ImpactRing": case "ImpactPuff": case "ImpactDrops":
                    child.material.depthTest = false;
                default:
                    child.material.transparent = true;
                    // child.material.alphaHash = true;
            }
        }

        game.renderer.compile(scnParticles, game.camera, game.scene);
        // console.log(gltf.scene)
    },
    undefined, (error) => console.error(error)
);


// Game Classes //

class GameObject {
    position = new Vector2();
    velocity = new Vector2();

    rotation = 0;  // radians

    bounds = new Vector2();
    model = null;

    zindex = 0;

    seed = performance.now();

    constructor(at = this.position, size = this.bounds){
        this.position = at;
        this.bounds = size;
        
        // this.showBackupModel(true);  // visualize loading times

        game.instanceHandler.instances.push(this);

        // setTimeout(() => this.showBackupModel(false), 1500);
    }

    destroy() {
        if (this.destroyed) return;
        this.destroyed = true;

        /* DEBUG
        if (this.model) {
            if (this.model.children && this.model.children.length > 0)
                console.log("removed ", this.model.children[0].name);
            else
                console.log("removed ", this.model.name);
        } else {
            //console.log("Culprit ", this);
        }
        */

        this.unloadModel();
        game.instanceHandler.instances.splice(game.instanceHandler.instances.indexOf(this), 1);
    }


    tick(dt) {  // for game logic
        this.position.x += this.velocity.x * dt;
        this.position.y += this.velocity.y * dt;
    }

    draw() {
        if (this.model) {
            this.model.position.set(this.position.x, this.zindex*0.1, this.position.y);
            this.model.rotation.y = this.rotation;
        }
    }


    showBackupModel(override) {
        if (this.model && !override) return;
         
        const geometry = new THREE.BoxGeometry(this.bounds.x, 0.01, this.bounds.y);
        const material = new THREE.MeshBasicMaterial({color: 0x00ff00});
        const cube = new THREE.Mesh(geometry, material);
        game.scene.add(cube);

        this.setModel(cube);
    }


    setModel(newModel) {
        this.unloadModel();
        this.model = newModel;
    }

    unloadModel(obj=this.model) {  // Properly disposes of the current 3D model associated with this GameObject to prevent memory leaks
        if (!obj) return;
        
        // remove from scene
        game.scene.remove(obj);

        // dispose geometry
        if (obj.geometry) obj.geometry.dispose();
        
        // dispose textures
        let mtrl = obj.material;
        let mapList = [
            "map", "lightMap", "specularMap", "metalnessMap", "roughnessMap", "normalMap", "bumpMap", "emissiveMap",
            "envMap", "alphaMap", "aoMap", "displacementMap", "gradientMap"
        ];

        if (!obj.material) {  // search recursively if material not found
            for (var idx in obj.children)
                this.unloadModel(obj.children[idx]);
            return;
        }

        for (const mapName in mapList) {
            if (!mtrl[mapName]) continue;
            
            mtrl[mapName].dispose();
            //console.log("Disposed of texture map " + mapName);
        }

        // dispose material
        mtrl.dispose();

        // console.log("Unloaded model " + obj.name);
    }

    within(centerPos = new Vector2(), rectSize = new Vector2()) {
        // Checks if this GameObject is within the given rectangle
        let rightEdge = centerPos.x + rectSize.x*0.5;
        let leftEdge = centerPos.x - rectSize.x*0.5;
        
        let bottomEdge = centerPos.y + rectSize.y*0.5;
        let topEdge = centerPos.y - rectSize.y*0.5;

        // -y = down, +y = up
        return (
            this.position.x < rightEdge && 
            this.position.x > leftEdge &&
            this.position.y < bottomEdge &&
            this.position.y > topEdge
        );
    }

    // visual effects

    flashMaterial = new THREE.MeshBasicMaterial({color: 0xffffff})
    defaultMaterials = {}

    saveDefaultMaterial(slot) {
        if (!this.defaultMaterials[slot == undefined ? "main" : slot]) {
            this.defaultMaterials[slot == undefined ? "main" : slot] = (
                slot == undefined ? 
                this.model.material : this.model.children[slot].material
            )
        }
    }

    flash(color, slot) {
        if (!this.model) return;
        this.saveDefaultMaterial(slot);

        if (color) this.flashMaterial.color = color;

        if (slot == undefined) this.model.material = this.flashMaterial
        else this.model.children[slot].material = this.flashMaterial
    }

    unflash(slot) {
        if (!this.model) return;

        if (slot == undefined) this.model.material = this.defaultMaterials["main"] || this.model.material
        else this.model.children[slot].material = this.defaultMaterials[slot] || this.model.children[slot].material
    }

    async flicker(duration, slot) {
        this.saveDefaultMaterial(slot);

        if (duration) delay(duration, false, () => this.unflicker())

        const mtrl = slot == undefined ? this.model.material : this.model.children[slot].material; 

        this.flickering = true
        while (this.flickering) {
            await delay(0.04)
            mtrl.visible = false
            await delay(0.02)
            mtrl.visible = true
        }
    }

    unflicker() {
        this.flickering = false;
    }
}


export class Tadpole extends GameObject {

    weight = 4.0;  // influences rate of velocity decay

    swimSpeed = 1.8;
    turnSpeed = 8.76;

    swimCooldown = 250; // ms
    lastSwimTime = 0;

    rotationGoal = Math.PI;

    stateList = {
        Normal: 0,
        TakingDamage: 1,
    }
    
    state = this.stateList.Normal;
    
    constructor(at){
        super(at, new Vector2(0.1, 0.1))
        
        let newModel = scnEntities.getObjectByName("Tadpole")
        newModel = newModel.clone()
        
        this.setModel(newModel)
        
        game.scene.add(newModel)
        console.log(this)

        if (this.model.morphTargetInfluences)
            this.shapeKeys = this.model.morphTargetInfluences;
        else {
            this.shapeKeys = this.model.children[0].morphTargetInfluences;
            for (var idx in this.model.children) {  // sync shape key influences for all sub-meshes of model
                this.model.children[idx].morphTargetInfluences = this.model.children[0].morphTargetInfluences;
            }
        }
    }
    

    tick(dt) {
        this.velocity = this.velocity.multiply(1.0 - this.weight*dt);  // natural velocity decay
        this.rotation = lerp(this.rotation, this.rotationGoal, 0.05);  // smooth rotation

        // keep velocity relative to rotation (for curve-swimming)
        if (this.state == this.stateList.Normal) {
            let length = this.velocity.getLength();
            let angle = lerp(this.rotation, this.rotationGoal, 0.01);
            let newDirection = new Vector2(Math.sin(angle), Math.cos(angle));

            this.velocity = newDirection.multiply(length);            
        }

        super.tick(dt);
        
        // collisions for edges of screen
        this.position.x = Math.min(xLimit, Math.max(-xLimit, this.position.x));
        this.position.y = Math.min(yLimit, Math.max(-yLimit, this.position.y));
    }

    draw(dt) {  
        super.draw(dt);

        let time = performance.now();

        if (this.model) {  // wavy underwater effect
            this.model.position.set(  
                this.position.x + Math.sin(this.seed + time*0.003)*0.01, 
                this.zindex*0.1, 
                this.position.y //- Math.sin(this.seed + time*0.003)*0.005
            );

            if (this.shapeKeys) {  // idle + steering animations
                // animate
                for (var idx in this.shapeKeys) {
                    if (idx < 3) continue;
                    this.shapeKeys[idx] = 0.25 + Math.sin(this.seed + time*(0.003 + idx*0.001)) * 0.25;
                }

                this.shapeKeys[0] = Math.sin(this.seed + time*0.004) * 0.2;
                this.shapeKeys[1] = Math.sin(this.seed + time*0.004 + Math.PI/2) * 0.2;
                
                this.shapeKeys[0] += Math.max(this.rotationGoal - this.rotation, 0) / (this.turnSpeed) * 10.0;
                this.shapeKeys[1] += Math.max(this.rotation - this.rotationGoal, 0) / (this.turnSpeed) * 10.0;

                this.shapeKeys[0] = clamp(this.shapeKeys[0], -0.5, 1.0);
                this.shapeKeys[1] = clamp(this.shapeKeys[1], -0.5, 1.0);
            }
        }
    }

    swim(force = this.swimSpeed) {
        game.playSound("swim" + randInt(1, 5));

        let trueAngle = lerp(this.rotation, this.rotationGoal, 0.5);

        let direction = new Vector2(Math.sin(trueAngle), Math.cos(trueAngle));
        this.velocity = this.velocity.add(direction.multiply(force));

        tween(this.shapeKeys, 2, 1.0, 0.0, 0.3);
    }

    steer(amount) {
        this.rotationGoal += amount;
        this.velocity = this.velocity.multiply(1+delta);
    }
}


export class Player extends Tadpole {  // implements input handling

    inputConnected = false;
    
    constructor(at){
        super(at);

        // connect local input
        inputHandlers.push((inputName, pressed) => this.handleInput(inputName, pressed));
    }

    destroy() {
        super.destroy()
        inputHandlers.length = 0
    }
    
    handleInput(inputName, pressed) {
        if (game.isPaused) return;
        
        if (inputName == "swim" && pressed) {
            let swimTime = performance.now();

            if (this.state == this.stateList.Normal && swimTime - this.lastSwimTime > this.swimCooldown) {
                this.swim();
                this.lastSwimTime = swimTime;
            }
        }
    }

    pollInput(dt) {
        if (game.isPaused) return;

        if (pressedInputs.steerLeft) {
            this.steer(this.turnSpeed*dt);
        }
        if (pressedInputs.steerRight) {
            this.steer(-this.turnSpeed*dt);
        }
    }

    tick(dt) {
        this.pollInput(dt);
        super.tick(dt);
    }

    flash(color) {
        super.flash(color, 0);
        super.flash(color, 1);
    }

    unflash() {
        super.unflash(0);
        super.unflash(1);
    }

    flicker(duration) {
        super.flicker(duration, 0);
        super.flicker(duration, 1);
    }

    // health system

    hp = 5;

    async takeDamage(amount = 1, knockback = new Vector2(), enemy) {
        if (this.destroyed) return;

        this.hp -= amount;

        new Effect("Damage", 0.12, this.position.multiply(1))

        game.playSound("damage" + amount);
        
        // hit-stop
        game.screenShake(randFloat(-5.0, 5.0)*amount, randFloat(-1.0, 1.0)*amount, 1.4, 0.5)

        game.timeScale = 0.015

        if (enemy) enemy.flash();
        this.flash()

        if (game.settings.screenShake == "mid" || game.settings.screenShake == "high") {
            game.renderer.setClearColor(0x000000, 1);
        }

        await delay(0.1*amount, true);

        game.renderer.setClearColor(game.backgroundColor, 0);

        if (enemy) enemy.unflash();
        this.unflash();

        game.timeScale = 1.0;

        if (this.hp < 1) {
            game.playSound("end_jingle");
            game.endRun();
            return;
        }

        // knockback & screen shake
        this.flicker(0.75);

        this.state = this.stateList.TakingDamage;

        if (knockback) {
            this.velocity = this.velocity.multiply(-1.0).add(knockback);
            game.screenShake(knockback.normalized().x*amount, knockback.normalized().y*amount, 1.4, 0.5);
        }
        else {
            game.screenShake(randFloat(-1.0, 1.0)*amount, randFloat(-1.0, 1.0)*amount, 1.4, 0.5);
        }

        await delay(0.75);

        this.state = this.stateList.Normal;
    }

    async heal(amount = 1) {
        if (this.destroyed) return;

        game.playSound("impact" + randInt(1, 2));
        game.playSound("charge_up");

        this.hp += amount;

        new Effect("Damage", 0.12, this.position.multiply(1));
        
        // hit-stop
        game.screenShake(randFloat(-5.0, 5.0)*amount, randFloat(-1.0, 1.0)*amount, 1.4, 0.5)

        game.timeScale = 0.015
        this.flash()

        if (game.settings.screenShake == "mid" || game.settings.screenShake == "high") {
            game.renderer.setClearColor(0x12aa22, 1);
        }

        await delay(0.2*amount, true);

        game.renderer.setClearColor(game.backgroundColor, 0);

        this.unflash()

        game.timeScale = 1.0
    }

    async buff(duration) {
        game.playSound("spinchirp");
        
        new Effect("Damage", 0.1, this.position.multiply(1));

        // hit-stop
        game.screenShake(randFloat(-5.0, 5.0), randFloat(-1.0, 1.0), 1.4, 0.5);

        game.timeScale = 0.18;
        this.flash();

        if (game.settings.screenShake == "mid" || game.settings.screenShake == "high") {
            game.renderer.setClearColor(0x44afbb, 1);
        }

        await delay(0.15, true);

        game.renderer.setClearColor(game.backgroundColor, 0);

        this.unflash()

        game.timeScale = 1.0

        this.swimSpeed *= 1.25;
        this.turnSpeed *= 1.3;

        if (this.defaultMaterials) {
            this.defaultMaterials[0].color.r += 0.05;
            this.defaultMaterials[0].color.g += 0.18;
            this.defaultMaterials[0].color.b += 0.4;
        }

        await delay(duration);

        if (this.defaultMaterials) {
            this.defaultMaterials[0].color.r -= 0.05;
            this.defaultMaterials[0].color.g -= 0.18;
            this.defaultMaterials[0].color.b -= 0.4;
        }

        this.swimSpeed /= 1.25;
        this.turnSpeed /= 1.3;
    }
}


// Enemy Classes //

class Enemy extends GameObject {
    
    damageCooldown = 0;

    hitboxes = [];

    constructor(hbArray, speed=1.0, at=null, hardTarget=false){
        if (!hbArray) hbArray = [
            { size: new Vector2(0.3, 0.45), offset: new Vector2(0, 0) }  // default hitbox
        ];

        let rootHitbox = hbArray[0];

        if (!at) {  // Generate random offscreen spawn position
            at = new Vector2();
            
            switch (randInt(1, 4)) {
                case 1:  // top edge of screen
                    at.x = randFloat(-xLimit, xLimit);
                    at.y = -(yLimit*4);
                    break;
                case 2:  // bottom edge of screen
                    at.x = randFloat(-xLimit, xLimit);
                    at.y = (yLimit*4);
                    break;
                case 3:  // left edge of screen
                    at.y = randFloat(-yLimit, yLimit);
                    at.x = -(xLimit*3);
                    break;
                case 4:  // right edge of screen
                    at.y = randFloat(-yLimit, yLimit);
                    at.x = (xLimit*3);
                    break;
            }
        }

        if (randInt(1, 3) == 1) {  // targeted spawn position
            at = new Vector2();
            
            switch (randInt(1,4)) {
                case 1:  // top edge of screen
                    at.x = game.player.position.x;
                    at.y = -(yLimit*4);
                    break;
                case 2:  // bottom edge of screen
                    at.x = game.player.position.x;
                    at.y = (yLimit*4);
                    break;
                case 3:  // left edge of screen
                    at.y = game.player.position.y;
                    at.x = -(xLimit*3);
                    break;
                case 4:  // right edge of screen
                    at.y = game.player.position.y;
                    at.x = (xLimit*3);
                    break;
            }
        }

        super(at, rootHitbox.size);

        this.hitboxes = hbArray;
        this.speed = clamp(speed, 0.45, 3);
        this.hardTarget = hardTarget;

        this.enemyInit();
        this.initializeHitboxes(false);
    }

    async enemyInit() {
        let direction = new Vector2(
            (this.position.x < -xLimit) ? 1 : 0,
            (this.position.y < -yLimit) ? 1 : 0
        );
    
        if (direction.getLength() < 0.1) {
            direction = new Vector2(
                (this.position.x > xLimit) ? -1 : 0,
                (this.position.y > yLimit) ? -1 : 0
            );
        }

        if (this.hardTarget && game.player) {
            direction = game.player.position.subtract(this.position).normalized();
        }

        this.shadowEffect = new Effect("Shadow", null,
            new Vector2(
                clamp(this.position.x, -xLimit, xLimit), 
                clamp(this.position.y, -yLimit, yLimit)
            ), 
            this.hitboxes[0].size.multiply(18.0), 
            Math.atan2(direction.x, direction.y)
        );

        waitUntilExists(this, "model", async () => {
            this.velocity = direction.multiply(this.speed);

            await delay(0.85)
            if (this.shadowEffect) this.shadowEffect.destroy();
        });

        await delay(3)

        this.attemptDespawn();
    }

    async attemptDespawn() {
        // check if already destroyed
        if (this.destroyed) return;

        if ( !this.within(new Vector2(), new Vector2(xLimit*4, yLimit*4)) ) {
            // is offscreen, despawn this enemy
            this.destroy();
            return;
        }
        
        // otherwise, try again later
        await delay(2)
        this.attemptDespawn();
    }


    tick(dt) {
        super.tick(dt);
        
        // auto-rotate based on velocity
        this.rotation = Math.atan2(this.velocity.x, this.velocity.y);

        this.updateHitboxes();

        // base hit detection
        if (this.damageCooldown > 0) {
            this.damageCooldown -= dt;
            return;
        }
        if (!game.player) return;

        for (var idx in this.visualBoxes) {
            let visualBox = this.visualBoxes[idx];
            let hitbox = this.hitboxes[idx];
            
            var boundingBox = new THREE.Box3(); // for re-use
            boundingBox.setFromObject(visualBox);

            if (boundingBox.containsPoint(new THREE.Vector3(game.player.position.x, 0.0, game.player.position.y))) {
                let dmg = (hitbox.damage || 1);

                this.damageCooldown = 0.9 + dmg*0.25;
                this.flicker(this.damageCooldown);

                let knockback = this.velocity.multiply(dmg*0.3*7.25);
                
                game.player.takeDamage(dmg, knockback, this);
            }
        }
    }


    visualBoxes = [];

    initializeHitboxes(visualize=false) {
        for (const hitbox of this.hitboxes) {
            const geometry = new THREE.BoxGeometry(hitbox.size.x, 0.01, hitbox.size.y);
            const material = new THREE.MeshBasicMaterial({color: "red", wireframe: true, opacity: Number(visualize), alphaTest: true});
            const cube = new THREE.Mesh(geometry, material);
            game.scene.add(cube);

            this.visualBoxes.push(cube);
        }
    }
    
    updateHitboxes() { 
        for (var idx in this.visualBoxes) {
            let visual = this.visualBoxes[idx];
            let hitbox = this.hitboxes[idx];

            let finalPos = this.toLocalSpace(hitbox.offset);

            visual.position.set(finalPos.x, 0.0, finalPos.y);
            visual.rotation.y = this.rotation;
        }
    }

    toLocalSpace(offset) {
        let localOffset = new Vector2(
            Math.sin(this.rotation)*offset.y - Math.cos(this.rotation)*offset.x,
            Math.cos(this.rotation)*offset.y + Math.sin(this.rotation)*offset.x 
        );
        return this.position.add(localOffset);
    }
}


export class Algae extends GameObject {

    constructor(blue=false, at, size = new Vector2(0.15, 0.1)) {
        if (!at) {
            at = new Vector2();
            switch (randInt(1,4)) {
                case 1:  // top edge of screen
                    at.x = randFloat(-xLimit, xLimit);
                    at.y = -(yLimit*2);
                    break;
                case 2:  // bottom edge of screen
                    at.x = randFloat(-xLimit, xLimit);
                    at.y = (yLimit*2);
                    break;
                case 3:  // left edge of screen
                    at.y = randFloat(-yLimit, yLimit);
                    at.x = -(xLimit*1.7);
                    break;
                case 4:  // right edge of screen
                    at.y = randFloat(-yLimit, yLimit);
                    at.x = (xLimit*1.7);
                    break;
            }
        }

        super(at, size);
        
        let newModel = scnEntities.getObjectByName(blue ? "BlueAlgae" : "Algae");
        newModel = newModel.clone();
        newModel.material = newModel.material.clone();
        
        this.setModel(newModel);
        game.scene.add(newModel);

        this.shapeKeys = this.model.morphTargetInfluences;

        this.init();
        this.blue = blue;
    }

    async init() {
        let direction = new Vector2(
            (this.position.x < -xLimit) ? 1 : 0,
            (this.position.y < -yLimit) ? 1 : 0
        );
    
        if (direction.getLength() < 0.1) {
            direction = new Vector2(
                (this.position.x > xLimit) ? -1 : 0,
                (this.position.y > yLimit) ? -1 : 0
            );
        }

        waitUntilExists(this, "model", async () => {
            this.velocity = direction.multiply(0.29);
        });

        await delay(3);

        this.attemptDespawn();
    }

    async attemptDespawn() {
        if (this.destroyed) return;

        if ( !this.within(new Vector2(), new Vector2(xLimit*4, yLimit*4)) ) {
            this.destroy();
            return;
        }
        
        await delay(2)
        this.attemptDespawn();
    }

    // logic

    tick(delta) {
        super.tick(delta);

        if (!game.player) return;

        if (game.player.within(this.position, this.bounds)) {
            if (this.blue) game.player.buff(12.0);
            else game.player.heal(1);
            
            this.destroy();
        }
    }

    draw() {
        super.draw();

        let time = performance.now();
        
        if (!this.shapeKeys) return;
        
        // animate
        for (var idx in this.shapeKeys) {
            this.shapeKeys[idx] = 0.5 + Math.sin(this.seed + time*(0.003 + idx*0.001)) * 0.5;
        }
    }
}


export class Arrowfish extends Enemy {

    constructor(speedFactor = 1.0, hardTarget=false) {
        super(
            [   // Hitboxes
                {size: new Vector2(0.18, 0.23), offset: new Vector2()}
            ], 
            clamp(0.82 * speedFactor, 0.9, 1.8),
            null,
            hardTarget
        );

        let newModel = scnEntities.getObjectByName("Arrowfish")
        newModel = newModel.clone()
        newModel.material = newModel.material.clone()

        let colorChoice = randInt(1,8);
        switch (colorChoice) {
            case 1: newModel.material.color = new THREE.Color(0xe2dcde); break;
            case 2: newModel.material.color = new THREE.Color(0x087e8b); break;
            case 3: newModel.material.color = new THREE.Color(0xeaf8bf); break;
            case 4: newModel.material.color = new THREE.Color(0xa0ccda); break;
            case 5: newModel.material.color = new THREE.Color(0x9cffd9); break;
            case 6: newModel.material.color = new THREE.Color(0x8e6c88); break;
            case 7: newModel.material.color = new THREE.Color(0xe36414); break;
            case 8: newModel.material.color = new THREE.Color(0xa59132); break;
        }
        
        this.setModel(newModel)
        
        game.scene.add(newModel)
        this.shapeKeys = this.model.morphTargetInfluences
    }

    initModel(gltf) {
        game.scene.add(gltf.scene);
        this.setModel(gltf.scene);
        
        this.shapeKeys = this.rootMesh.morphTargetInfluences;

        this.rootMesh.material = new THREE.MeshPhongMaterial({
            color: 0x131422,
            flatShading: false,
            shininess: 4096
        });
    }

    draw() {
        super.draw();

        let time = performance.now();
        
        if (!this.shapeKeys) return;
        
        // swim anim
        for (var idx in this.shapeKeys) {
            this.shapeKeys[idx] = Math.sin(this.seed + time*(0.008 + idx*0.001)) * 0.3;
        }
    }
}

export class MiniRay extends Enemy {
    constructor(speedFactor = 1.0, at) {
        let hitboxes = [
            { size: new Vector2(0.4, 0.4), offset: new Vector2(), damage: 2 },
        ]

        super(hitboxes, clamp(0.55 * speedFactor, 0.72, 1.46), at)
        
        let newModel = scnEntities.getObjectByName("MiniRay")
        newModel = newModel.clone()
        newModel.material = newModel.material.clone()
        
        this.setModel(newModel)
        
        game.scene.add(newModel)
        this.shapeKeys = this.model.morphTargetInfluences

        async function cry() {
            await delay(2.45);
            game.playSound("enemy_swim" + randInt(1, 2));
        }
        cry();
    }

    draw() {
        super.draw();

        let time = performance.now();
        
        if (!this.shapeKeys) return;
        
        // swim anim
        for (var idx in this.shapeKeys) {
            this.shapeKeys[idx] = Math.sin(this.seed + time*(0.0023 + idx*0.001)) * 0.785;
        }
    }
}


export class Eel extends Enemy {
    constructor(speedFactor = 1.0, at) {
        let hitboxes = [
            { size: new Vector2(0.22, 1), offset: new Vector2(0, -0.5) },  // tail
            { size: new Vector2(0.24, 0.24), offset: new Vector2(0, 0), damage: 3 }  // head
        ]

        super(hitboxes, clamp(0.871 * speedFactor, 1.05, 1.67), at)
        
        let newModel = scnEntities.getObjectByName("Eel")
        newModel = newModel.clone()
        newModel.material = newModel.material.clone()
        
        this.setModel(newModel)
        
        game.scene.add(newModel)
        this.shapeKeys = this.model.morphTargetInfluences
        
        async function cry() {
            await delay(2.0);
            game.playSound("eel_cry" + randInt(1, 2));
        }
        cry();
    }

    draw() {
        super.draw();

        let time = performance.now();
        
        if (!this.shapeKeys) return;
        
        // swim anim
        for (var idx in this.shapeKeys) {
            this.shapeKeys[idx] = Math.sin(this.seed + time*(0.006 + idx*0.001)) * 0.785;
        }
    }
}


export class ElectricEel extends Enemy {

    constructor(speedFactor = 1.0, at) {
        let hitboxes = [
            { size: new Vector2(0.15, 0.8), offset: new Vector2(0, -0.4) },  // tail
            { size: new Vector2(0.2, 0.2), offset: new Vector2(0, 0), damage: 3 }  // head
        ]

        super(hitboxes, clamp(0.86 * speedFactor, 1, 1.23), at)
        
        let newModel = scnEntities.getObjectByName("ElectricEel")
        newModel = newModel.clone()
        // newModel.material = newModel.material.clone()
        
        this.setModel(newModel)
        
        game.scene.add(newModel)
        this.shapeKeys = this.model.morphTargetInfluences
    }

    maxCharge = 192
    charge = 0

    tick(delta) {
        super.tick(delta)

        if (!game.player) return;

        if (this.charge < this.maxCharge) {  // electricity buildup
            if (game.player.velocity.getLength() < 0.18) this.static += delta
        } else {
            charge = 0
            shockPlayer()
        }
    }

    shockPlayer() {
        // TODO: vfx + make this deal 2 dmg
    }

    draw() {
        super.draw();

        let time = performance.now();
        
        if (!this.shapeKeys) return;
        
        // swim anim
        for (var idx in this.shapeKeys) {
            this.shapeKeys[idx] = Math.sin(this.seed + time*(0.006 + idx*0.001)) * 0.785;
        }
    }
}


// Effect Classes //

class Effect extends GameObject {

    effectType = null;
    effectScale = null;
    duration = null;

    rotVelocity = 0.0;

    constructor(effectName, duration=null, at=null, scale=null, rotation=null, zindex=null){
        scale = scale || new Vector2(1.0, 1.0);

        super(at, new Vector2(scale.x, scale.y));

        let newEffect = scnParticles.getObjectByName(effectName)
        if (newEffect) {
            newEffect = newEffect.clone();

            this.setModel(newEffect);

            newEffect.material = this.model.material.clone();
        }
        
        this.effectScale = scale || new Vector2(1.0, 1.0);
        this.rotation = rotation || this.rotation;
        this.zindex = zindex || 0;

        this.effectType = effectName;
        this.duration = duration;

        if (this[this.effectType]) this[this.effectType]();
    }

    destroy() {
        if (this["destroy" + this.effectType]) this["destroy" + this.effectType]();
        else super.destroy();
    }

    tick(delta) {
        super.tick(delta);
        this.rotation += this.rotVelocity*delta;
    }

    draw(delta) {
        super.draw(delta);
        if (this.model) {
            this.model.scale.set(this.effectScale.x, 1.0, this.effectScale.y);
        }
    }

    // Effect Functionality

    async Damage() {
        let ring = new Effect("ImpactRing", this.duration*3.0, this.position, this.effectScale.multiply(1), randFloat(-Math.PI, Math.PI));
        let drops = new Effect("ImpactDrops", this.duration*3.0, this.position, this.effectScale.multiply(1), randFloat(-Math.PI, Math.PI));
        ring.rotVelocity = randFloat(-10.0, 10.0);
        drops.rotVelocity = randFloat(-10.0, 10.0);
        
        tween(ring.model.material, "opacity", 0.0, 1.0, 0.13);
        tween(drops.model.material, "opacity", 0.0, 1.0, 0.13);

        waitUntilExists(this, "effectScale", () => {
            tween(ring.effectScale, "x", 0.0, ring.effectScale.x*3.0, ring.duration);
            tween(ring.effectScale, "y", 0.0, ring.effectScale.y*3.0, ring.duration);
            tween(drops.effectScale, "x", 0.0, drops.effectScale.x*5.0, drops.duration);
            tween(drops.effectScale, "y", 0.0, drops.effectScale.y*5.0, drops.duration);
        })
        
        await delay(0.03, true);

        game.scene.add(ring.model);
        game.scene.add(drops.model);

        await delay(0.1);

        tween(ring.model.material, "opacity", null, 0.0, this.duration);
        tween(drops.model.material, "opacity", null, 0.0, this.duration);

        await delay(this.duration);

        ring.destroy();
        drops.destroy();
        this.destroy();
    }

    async Shadow() {
        // fade in
        tween(this.model.material, "opacity", 0.0, 0.5, 0.85);
        
        await delay(0.02);
        game.scene.add(this.model);
    }
    
    destroyShadow() {
        // fade out
        tween(this.model.material, "opacity", null, 0.0, 3.5, () => {super.destroy()});
    }

}


// Helper Functions //

export async function delay(seconds, ignoreTimeScale = false, callback) {
    var resolvePromise;

    let prom = new Promise(
        (resolve, reject) => {
            resolvePromise = resolve;
        }
    );

    let startTime = performance.now();
    
    function step(currentTime) {
        let elapsed = (currentTime - startTime)*(ignoreTimeScale ? 1 : game.timeScale)*(game.isPaused ? 0 : 1);

        if (elapsed < seconds*1000) requestAnimationFrame(step);
        else {
            resolvePromise()
            if (callback) callback();
        }
    }
    requestAnimationFrame(step);

    return prom;
}


export function waitUntilExists(thing, propertyName, callback) {
    function step() {
        if (thing[propertyName]) callback();
        else requestAnimationFrame(step);
    }

    requestAnimationFrame(step);
}
