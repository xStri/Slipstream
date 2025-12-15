import {game, delta} from "./globals.js";

export const xLimit = 1.0;
export const yLimit = 3/4;

export const baseFrameTime = 1.0 / 60.0;


// Math Helper Functions

export function randInt(min, max) {
    min = Math.floor(min);
    max = Math.floor(max);

    return (Math.floor(Math.random() * (max-min+1)) + min);
}

export function randFloat(min, max) {
    return (Math.random() * (max - min) + min);
}


export function clamp(num, min, max) {
    return Math.min(max, Math.max(min, num));
}


export function lerp(a, b, t) {
    t = Math.pow(t, Math.min(baseFrameTime/delta, 1));
    return a + (b - a) * t;
}

export function tween(thing, propertyName, from, to, duration, callback) {
    if (from == undefined) from = thing[propertyName];

    let startTime = performance.now();

    function step(currentTime) {
        // TODO: figure out how to properly pause tweens
        //startTime += (currentTime - startTime)*(game.isPaused ? 1 : 0)*(1.0 - game.timeScale)
        let elapsed = (currentTime - startTime)*0.001;

        thing[propertyName] = lerp(from, to, elapsed / duration);

        if (elapsed < duration) requestAnimationFrame(step);
        else {
            thing[propertyName] = to;
            if (callback) callback();
        }
    }

    requestAnimationFrame(step);
}


// Classes

export class Vector2 {
    x = 0;
    y = 0;

    constructor(x, y){
        this.x = x || this.x;
        this.y = y || this.y;
    }

    static fromV2(vector = Vector2()) {  // alternate constructor
        return new Vector2(vector.x, vector.y);
    }

    add(other = Vector2()) {
        let v = new Vector2(this.x, this.y);
        v.x += other.x;
        v.y += other.y;

        return v;
    }

    subtract(other = Vector2()) {
        let v = new Vector2(this.x, this.y);
        v.x -= other.x;
        v.y -= other.y;

        return v;
    }

    multiply(scalar = 1) {
        let v = new Vector2(this.x, this.y);
        v.x *= scalar;
        v.y *= scalar;

        return v;
    }

    normalized() {
        let v = new Vector2(this.x, this.y);
        v.x = v.x / v.getLength();
        v.y = v.y / v.getLength();

        return v;
    }

    getLength() {
        return Math.sqrt(Math.pow(this.x, 2) + Math.pow(this.y, 2));
    }
}

