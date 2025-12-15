import {game} from "./globals.js";


export const pressedInputs = {
    swim: false,
    steerLeft: false,
    steerRight: false
}

export var inputHandlers = []  // array of callback functions that handle input [ARGS: (inputName, pressed))]


const inputMap = {
    " ": "swim",  // ["swim", "select"],
    "ArrowLeft": "steerLeft",
    "ArrowRight": "steerRight"
}

document.body.addEventListener('keydown', 
    function(event) {
        if (event.key == "Escape") game.togglePause();

        if (pressedInputs[inputMap[event.key]] == false) {
            inputHandlers.forEach(
                (inputHandler, idx) => {
                    inputHandler(inputMap[event.key], true);
                }
            )

            pressedInputs[inputMap[event.key]] = true;
        }
        
        // TODO: only prevent default when game is focused probably...?
        event.preventDefault();
    }
);

document.body.addEventListener('keyup', 
    function(event) {
        pressedInputs[inputMap[event.key]] = false;

        inputHandlers.forEach(
            (inputHandler, idx) => {
                inputHandler(inputMap[event.key], false);
            }
        )

        event.preventDefault();
    }
);
