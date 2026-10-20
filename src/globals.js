import * as THREE from 'three';
import {lerp, clamp, randFloat, randInt, Vector2, baseFrameTime} from './game_math.js';
import {Player} from "./classes.js";  
import * as classes from "./classes.js";

import {  // Enemy Imports
    Algae,
    Arrowfish,
    Eel,
    MiniRay
} from "./classes.js";


// Shortcuts //

const titleScreen = document.getElementById("game-title");
const pauseMenu = document.getElementById("pause-menu");
const endScreen = document.getElementById("game-over");

const settings = document.getElementById("game-settings");
const leaderboard = document.getElementById("leaderboard");

const scoreLabel = document.getElementById("score");
const hpDisplay = document.getElementById("health");


// Game Singleton //

export var lastTime = performance.now();
export var delta = 0.1666667;

export const game = {
    settings: {
        playerName: "",
        screenShake: "mid",
        mute: false
    },

    renderer: new THREE.WebGLRenderer(),
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(25, window.innerWidth / window.innerHeight, 0.1, 1000),
    cameraDistance: 4,
    backgroundColor: 0x474B7D,
    
    player: null,  // player object
    runSeed: null,
    score: 0,
    difficultyMultiplier: 1.0,

    timeScale: 1.0,
    isPaused: false,

    ambience: new Audio("assets/audio/ambience/underwater.mp3"),

    playSound: function(fname) {
        if (this.settings.mute) return;

        let audio = new Audio(`assets/audio/sfx/${fname}.mp3`)
        audio.play();
        audio.addEventListener('ended', function() {
            audio.remove();
        });
    },

    loadSettings: function() {
        let previousName = grabFromCookie("username");
        
        if (previousName) 
            this.setPlayerName(previousName);
        else 
            doNamePrompt();

        this.settings.mute = grabFromCookie("mute") || this.settings.mute;
        if (this.settings.mute == "false") this.settings.mute = false;

        this.settings.screenShake = grabFromCookie("screenShake") || this.settings.screenShake;
        
        // update settings ui
        document.getElementById("mute-toggle").checked = this.settings.mute;

        let dropdownOptions = document.querySelectorAll("#screen-shake option");
        for (const option of dropdownOptions) {
            if (option.value == this.settings.screenShake) option.selected = true;
            else option.selected = false;
        }
    },

    initialize: function() {
        this.ambience.loop = true;
        this.loadSettings();
        
        this.showTitle();
        
        // Title Screen

        document.getElementById("btn-start").addEventListener("click", () => { 
            this.startRun(); 
        });

        document.getElementById("btn-leaderboard").addEventListener("click", () => { 
            this.showLeaderboard(); 
        });

        // Settings

        document.getElementById("btn-settings").addEventListener("click", () => { 
            titleScreen.style.visibility = "hidden";
            settings.style.visibility = "visible";
        });

        document.getElementById("name-change").addEventListener("click", () => { 
            doNamePrompt(true);
        });
        document.getElementById("mute-toggle").addEventListener("change", function() {
            game.settings.mute = this.checked;
            updateCookie("mute", this.checked);
        });
        document.getElementById("screen-shake").onchange = () => {
            let shakeValue = "";
            let dropdownOptions = document.querySelectorAll("#screen-shake option");
            for (const option of dropdownOptions) {
                if (option.selected) shakeValue = option.value;
            }

            this.settings.screenShake = shakeValue;
            updateCookie("screenShake", shakeValue);
        };

        document.getElementById("settings-cancel").addEventListener("click", () => { 
            settings.style.visibility = "hidden";
            titleScreen.style.visibility = "visible";
        });

        // Leaderboard

        document.getElementById("leaderboard-cancel").addEventListener("click", () => { 
            leaderboard.style.visibility = "hidden";
            titleScreen.style.visibility = "visible";
        });

        document.getElementById("rank-limit").onchange = () => {
            this.showLeaderboard();
        };

        // Pause Menu
        
        document.getElementById("pause-resume").addEventListener("click", () => { 
            this.togglePause(false); 
        });

        document.getElementById("pause-quit").addEventListener("click", () => {
            this.togglePause(false);

            this.endRun(true);
            this.showTitle();
        });

        // Game Over

        document.getElementById("gameover-confirm").addEventListener("click", () => { 
            this.showTitle();
        });

        // auto-pause on unfocus

        document.addEventListener("visibilitychange", () => { 
            if (document.hidden) this.togglePause(true); 
        });
    },


    setPlayerName: function(name) {
        this.settings.playerName = name;
        document.getElementById("name-display").innerHTML = name;
    },


    showTitle: function() {
        // Clear the scene & show title screen
        for (const instance of this.instanceHandler.instances) {
            instance.destroy();
        }

        pauseMenu.style.visibility = "hidden";
        endScreen.style.visibility = "hidden";
        titleScreen.style.visibility = "visible";
    },


    showLeaderboard: function() {
        titleScreen.style.visibility = "hidden";
        leaderboard.style.visibility = "visible";

        var req = new XMLHttpRequest();
        
        let table = document.querySelector("#leaderboard table");
        let limit = 1000;

        let dropdownOptions = document.querySelectorAll("#leaderboard select option");
        for (const option of dropdownOptions) {
            if (option.selected) limit = option.value;
        }
        
        let self = this;
        req.onreadystatechange = function() {
            if (this.readyState == 4 && this.status == 200) {
                if (!self._defaultTableHeader) self._defaultTableHeader = table.innerHTML; 
                table.innerHTML = self._defaultTableHeader + this.responseText;
            }
        };

        req.open("GET", "leaderboard.php?limit=" + limit, true);
        req.send();
    },

    uploadScore: function() {
        let msg = document.querySelector("#game-over .message");
        if (!msg) console.error("Game over message element not found");

        var req = new XMLHttpRequest();
        req.open('POST', "highscore.php", true);
        req.setRequestHeader('Content-type', 'application/x-www-form-urlencoded');

        req.onreadystatechange = function() {
            if (this.readyState == 4 && this.status == 200) msg.innerHTML = this.responseText;
        };
        
        req.send(`displayName=${this.settings.playerName}&highScore=${Math.floor(this.score)}`);
    },


    togglePause: function(override=false) {
        if (titleScreen.style.visibility == "visible") return;
        if (endScreen.style.visibility == "visible") return;
        if (leaderboard.style.visibility == "visible") return;
        if (settings.style.visibility == "visible") return;

        if (!this.isPaused || override){
            this.isPaused = true;
            pauseMenu.style.visibility = "visible";
            this.ambience.pause();
        }
        else {
            this.isPaused = false;
            pauseMenu.style.visibility = "hidden";
            if (!this.settings.mute) this.ambience.play();
        }
    },


    // Gameplay Functions //

    startRun: async function() {
        if (this.player) return;
        titleScreen.style.visibility = "hidden";

        if (!this.settings.mute) this.ambience.play();

        let rseed = randInt(1, 50000);
        this.runSeed = rseed;

        this.score = 0;
        this.difficultyMultiplier = 1.0;

        // make sure classes.js is ready
        classes.waitUntilExists(classes, "scnEntities", () => {
            this.player = new Player(new Vector2(0, 0.25));

            setTimeout(() => this.spawnEnemy(rseed), 650);
            this.spawn2(rseed);

            this.timeScale = 1.0;
        })
    },

    spawnEnemy: async function(rseed) {
        if (!this.player || rseed != this.runSeed) return;

        // if (this.isPaused) {
        //     setTimeout(() => this.spawnEnemy(rseed), 20);
        //     return;
        // }

        let spawnSwarm = async () => {
            let cap = Math.floor(Math.max(10, 18 - this.difficultyMultiplier*1.8 + 1.8));
            for (var i = 0; i < randInt(8, cap); i++) {
                if (!this.player) return;
                new Arrowfish(speedMult, true);

                await classes.delay(randFloat(0.25, 1.08));
            }
        }

        let influence = Math.max(this.difficultyMultiplier-1.4, 0) * 0.2;
        let speedMult = 1.0 + randFloat(-0.5, 0.9)*influence;

        let enemyCap = Math.min(10, Math.floor(4 + this.difficultyMultiplier*0.85));
        let enemy = randInt(1, enemyCap);
        //console.log("ENEMY CAP: ", enemyCap);
        switch (enemy) {
            case 1: case 2: case 3: case 4: case 5:
                enemy = new Arrowfish(speedMult);
                break;
            case 6: 
                if (this.difficultyMultiplier < 5.6) spawnSwarm();
                break;
            case 7:
                spawnSwarm();
                break;
            case 8: case 9:
                enemy = new MiniRay(speedMult);
                break;
            case 10:
                enemy = new Eel(speedMult);
                break;
        }
        
        let difficultyInterval = (65*(this.difficultyMultiplier-1.0)) 
        let spawnWait = 1000 + Math.floor(Math.random() * 2000) - difficultyInterval;

        await classes.delay(Math.max( spawnWait, randInt(300, 700) ) * 0.001);
        
        this.spawnEnemy(rseed);
    },

    spawn2: async function(rseed) {  // alternate spawning thread
        let milestones = [0, 500, 1820, 2500, 3400, 4200, 4900, 5500, 6000, 6400, 6750, 7000, 7500];
        let milestoneIdx = 0;
        while (this.player && rseed == this.runSeed) {
            if (this.score > milestones[milestoneIdx]) {
                milestoneIdx++;

                new Algae();  // consistently spawn green algae at each milestone

                if (milestoneIdx == milestones.length-1) {  // generate new milestones
                    milestones.push(milestones[milestoneIdx]+(360-Math.floor(this.difficultyMultiplier*2)));
                }

            }
            await classes.delay(0.05);

            if (randInt(1, 1280) == 100) {
                new Algae(true);  // spawn blue algae at random
            }
        }
    },

    endRun: function(forfeit=false) {
        if (!this.player) return;
        
        this.ambience.pause();

        this.player.destroy();
        this.player = null;

        if (!forfeit) {  // show game-over screen
            endScreen.style.visibility = "visible";
            this.uploadScore();
        }
    },

    screenShake: function(powerX, powerY, speed, lifetime, isCircular) {
        let swing = false;

	    if (this.settings.screenShake == "off") return;
	
        if (new Vector2(powerX,powerY).getLength() > 6) swing = true;
        
        if (this.settings.screenShake == "low") {
            isCircular = false;
            powerX = powerY*0.025;
            powerY = powerY*0.025;
        }
        else if (this.settings.screenShake == "mid") {
            powerX = powerX*0.05;
            powerY = powerY*0.05;
        }
        else if (this.settings.screenShake == "high") {
            powerX = powerX*0.08;
            powerY = powerY*0.08;
        }
        
        var maxLifetime = lifetime;
        
        var xLerp = 0.5
        var xAdd = speed*20;
        var yLerp = 0.0
        var yAdd = speed*20;
        
        if (isCircular == false) yLerp = xLerp;

        let self = this;
        let shakeOffset = new Vector2();

        let lastTickTime = performance.now();

        function step(currentTime) {
            self.camera.position.set(
                self.camera.position.x - shakeOffset.x, 
                self.cameraDistance,
                self.camera.position.z - shakeOffset.y
            );

            let elapsed = (currentTime - lastTickTime) * 0.001;
            lastTickTime = currentTime;

            lifetime -= elapsed;
            
            xLerp = clamp(xLerp+(xAdd*elapsed),0,1)
            yLerp = clamp(yLerp+(yAdd*elapsed),0,1)
            
            if (xLerp >= 1 || xLerp <= 0) xAdd = -xAdd;
            if (yLerp >= 1 || yLerp <= 0) yAdd = -yAdd;
            
            var right = new Vector2(1, 0);
            var up = new Vector2(0, -1);
            
            shakeOffset = right.multiply(lerp(powerX, -powerX, xLerp)).add(
                up.multiply(lerp(powerY, -powerY, yLerp))
            ).multiply(lifetime/maxLifetime);

            if (lifetime > 0) {
                self.camera.position.set(
                    self.camera.position.x + shakeOffset.x, 
                    self.cameraDistance,
                    self.camera.position.z + shakeOffset.y
                );

                requestAnimationFrame(step);
            }
        }

        requestAnimationFrame(step);
    },


    // Game Loop //

    instanceHandler: {
        instances: [],

        tickInstances: function(delta) {
            this.instances.forEach(
                (instance, idx) => instance.tick(delta)
            );
        },

        drawInstances: function (delta) {
            this.instances.forEach(
                (instance, idx) => instance.draw(delta)
            );
        }
    },

    updateUI: function() {
        updateDisplayNumber(scoreLabel, Math.floor(this.score));

        if (this.player)
            updateDisplayNumber(hpDisplay, Math.max(this.player.hp, 0));
        else
            updateDisplayNumber(hpDisplay, 0);
    },

    process: function(){    
        const currentTime = performance.now();
        const elapsed = currentTime - lastTime;
        lastTime = currentTime;

        delta = (elapsed/1000);

        if (this.isPaused) return;

        this.instanceHandler.tickInstances(delta*game.timeScale*(game.isPaused ? 0 : 1));
        this.instanceHandler.drawInstances(delta*game.timeScale*(game.isPaused ? 0 : 1));

        this.renderer.render(this.scene, this.camera);

        if (this.player) {
            this.score += 0.5*(delta/baseFrameTime);

            this.difficultyMultiplier += delta*0.08;
            //console.log(this.difficultyMultiplier);
            
            // cool 3d effect
            //this.camera.lookAt(this.player.position.x, 0, this.player.position.y);

            this.updateUI();
        }

        if (this.composer) this.composer.render();
    }
}


// Global Helper Functions //

function updateDisplayNumber(domElement, newNumber) {
    let numberPattern = /\d+/g;
    let numeric = domElement.innerHTML.match(numberPattern);
    if (numeric.length > 0) {
        domElement.innerHTML = domElement.innerHTML.replace(numeric[0], String(newNumber));
    }
}


function grabFromCookie(key="username") {
    if (key.substring(key.length-1, key.length) != "=") key += "=";  // ensure key string ends with "="

    let decodedCookie = decodeURIComponent(document.cookie);
    let cookieStatements = decodedCookie.split(';');

    for(var kvPair of cookieStatements) {
        while (kvPair.charAt(0) == ' ') kvPair = kvPair.substring(1);  // remove whitespace at start of statement

        if (kvPair.indexOf(key) == 0) 
            return kvPair.substring(key.length, kvPair.length);
    }
    
    return "";
}

function updateCookie(key, value) {
    if (key.substring(key.length-1, key.length) != "=") key += "=";

    const date = new Date();
    date.setTime(date.getTime() + (365*24*60*60*1000));

    let expiry = "expires=" + date.toUTCString();

    document.cookie = key + value + ";" + expiry + ";" + "path=/";

    console.log(key + value + ";" + expiry + ";" + "path=/");
    console.log(document.cookie);
}


function doNamePrompt(cancelable=false) {
    let newName = prompt("Enter your player name! \n(Will be used for display on the leaderboard)", "");

    if (cancelable && newName == null) return;

    if (newName == "" || newName == null) {
        alert("Name cannot be empty!");
        if (!cancelable) doNamePrompt();
        return;
    }

    if (newName.length < 3) {
        alert("That name is too short!");
        if (!cancelable) doNamePrompt();
        return;
    }

    if (newName.length > 20) {
        alert("That name is too long!");
        if (!cancelable) doNamePrompt();
        return;
    }

    if (newName.match(/\d+/g) >= newName.length/2) {
        alert("This username has too many numbers!");
        if (!cancelable) doNamePrompt();
        return;
    }

    game.setPlayerName(newName);
    updateCookie("username", newName);
}


// Initialization ////////////////////////////////////////////////////////////

export function init() {
    let scene = game.scene;

    let renderer = game.renderer;
    renderer.setClearColor(game.backgroundColor, 0);
    renderer.domElement.id = "game-canvas";
    document.getElementById("game-ui").after(renderer.domElement);
    
    let gameUi = document.getElementById("game-ui");
    renderer.setSize(gameUi.offsetWidth, gameUi.offsetHeight);
    new ResizeObserver(
        function(){
            renderer.setSize(gameUi.offsetWidth, gameUi.offsetHeight);
            camera.aspect = gameUi.offsetWidth / gameUi.offsetHeight;
            camera.updateProjectionMatrix();
        }
    ).observe(gameUi);

    // scene
    scene.add(new THREE.AmbientLight(0x8FBCD4, 1.5));
    
    let camera = game.camera;
    camera.position.set(0, game.cameraDistance, 0);
    camera.rotation.set(-Math.PI/2, 0, 0);
    scene.add(camera);

    const light = new THREE.DirectionalLight(0xffffff, 1.0);
    scene.add(light);
    camera.add(light);

    // game clock
    renderer.setAnimationLoop(() => {game.process()});
    //setInterval(() => game.process(), 32);  // DEBUG

    game.initialize();
}


// EXTRA DEBUG STUFF (TODO: comment this out)

// window.instances = game.instanceHandler.instances;
