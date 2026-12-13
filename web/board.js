// The board of the page, in two rows:
//   Code      the six colors (the "palette", 2 x 3) and the four slots of
//             the guess,
//   Response  a black and a white peg (the "key palette") and four small
//             slots (2 x 2) for the response.
// A peg is put into a slot in two ways:
//   - drag it from a palette onto a slot of its row (mouse or finger), or
//   - tap (click) it in the palette, then tap the slot.
// A peg in a slot can be dragged onto another slot of its row (it moves
// there) or out of the board (the slot is empty again). A tap on a filled
// slot with no peg chosen empties the slot, too.
// The board is shown as text below it ("acde:12", see boardText).
//
// Dragging uses "pointer events": one kind of event for mouse, finger and
// pen (pointerdown, pointermove, pointerup). The older HTML5 drag and drop
// (draggable, dragstart, drop) does not work with fingers on phones.
// Taps are found with the same events: a press without moving is a tap.
//
// The colors are letters as everywhere else ("a" = white ... "f" = black).
// Every peg and slot keeps two things in its `dataset`:
//   letter   its color ("" = an empty slot),
//   group    its row: "code" or "key" (a peg can only go into a slot of
//            its own row).
// The response pegs use the letters of the colors, too: "f" = black (right
// color, right position), "a" = white (right color, wrong position).

const LETTERS = ["a", "b", "c", "d", "e", "f"];
const COLOR_NAMES = ["white", "yellow", "red", "green", "blue", "black"];
const KEY_LETTERS = ["f", "a"];   // black left, white right
const KEY_NAMES = ["black: right color, right position",
                   "white: right color, wrong position"];

// Distance in pixels the pointer must move before a press counts as dragging.
const DRAG_DISTANCE = 5;

let chosen = "";        // peg chosen by a tap, "" = none
let chosenGroup = "";   // its row: "code" or "key"

// While the pointer is pressed: what is going on. null = nothing.
//   source   the element pressed: a peg in a palette or a slot
//   letter   its color ("" for an empty slot)
//   group    its row: "code" or "key"
//   startX, startY   where the press started
//   peg      the peg that follows the pointer (null until it moves)
let press = null;

// ---------------------------------------------------------------------------
// Building the board

// The CSS classes of a peg or slot of row `group` with color `letter`
// ("" = an empty slot): "big" pegs in the code row, small "key" pegs in
// the response row.
function pegClasses(group, letter) {
  const size = group === "code" ? "big" : "key";
  if (letter === "") {
    return "slot " + size;
  }
  return "slot peg " + size + " color-" + letter;
}

// Makes a peg of a palette that can be pressed.
function palettePeg(group, letter, title) {
  const span = pegSpan(letter);   // pegSpan: see app.js
  span.classList.add(group === "code" ? "big" : "key");
  span.title = title;
  span.dataset.letter = letter;
  span.dataset.group = group;
  span.onpointerdown = pointerDown;
  return span;
}

// Puts the six colors into the palette. The palette is a grid of 2 columns
// and 3 rows (style.css): the colors fill it row by row,
//   white  yellow
//   red    green
//   blue   black
// Each color sits in a cell together with its letter, as a small hint at
// the lower right of the peg.
function buildPalette() {
  const palette = document.getElementById("palette");
  for (let i = 0; i < LETTERS.length; i++) {
    const span = palettePeg("code", LETTERS[i], COLOR_NAMES[i] + " (" + LETTERS[i] + ")");
    const letter = document.createElement("span");
    letter.className = "letter";
    letter.textContent = LETTERS[i];
    const cell = document.createElement("span");
    cell.className = "cell";
    cell.appendChild(span);
    cell.appendChild(letter);
    palette.appendChild(cell);
  }
}

// Puts the black and the white peg into the key palette (side by side).
function buildKeyPalette() {
  const palette = document.getElementById("key-palette");
  for (let i = 0; i < KEY_LETTERS.length; i++) {
    palette.appendChild(palettePeg("key", KEY_LETTERS[i], KEY_NAMES[i]));
  }
}

// Four empty slots of row `group` into the element with the id `id`.
function buildSlots(id, group) {
  const slots = document.getElementById(id);
  for (let i = 0; i < 4; i++) {
    const slot = document.createElement("span");
    slot.className = pegClasses(group, "");
    slot.dataset.letter = "";
    slot.dataset.group = group;
    slot.onpointerdown = pointerDown;
    slots.appendChild(slot);
  }
}

// ---------------------------------------------------------------------------
// Pressing, dragging, releasing (for the palettes and the slots)

// The pointer goes down on a peg of a palette or on a slot.
function pointerDown(event) {
  event.preventDefault();   // no text selection, no scrolling
  const source = event.currentTarget;
  press = {
    source: source,
    letter: source.dataset.letter,
    group: source.dataset.group,
    startX: event.clientX,
    startY: event.clientY,
    peg: null,
  };
  // All further pointer events go to this element, even when the pointer
  // has left it ("capture").
  source.setPointerCapture(event.pointerId);
  source.onpointermove = pointerMove;
  source.onpointerup = pointerUp;
  source.onpointercancel = pointerUp;   // e.g. the browser took over
}

// The pointer moves. Once it has moved far enough, a peg of the pressed
// color follows it; a slot it was taken from is empty now.
function pointerMove(event) {
  if (press === null || press.letter === "") {
    return;   // nothing pressed, or an empty slot: nothing to drag
  }
  if (press.peg === null) {
    if (distance(event) < DRAG_DISTANCE) {
      return;
    }
    press.peg = pegSpan(press.letter);
    press.peg.className = pegClasses(press.group, press.letter) + " dragged";
    document.body.appendChild(press.peg);
    if (press.source.classList.contains("slot")) {
      setSlot(press.source, "");   // the peg is taken out of the slot
    }
  }
  // The center of the peg follows the pointer.
  const half = press.peg.offsetWidth / 2;
  press.peg.style.left = (event.clientX - half) + "px";
  press.peg.style.top = (event.clientY - half) + "px";
}

// The pointer goes up: the end of a drag or a tap.
function pointerUp(event) {
  if (press === null) {
    return;
  }
  const source = press.source;
  source.onpointermove = null;
  source.onpointerup = null;
  source.onpointercancel = null;

  if (press.peg !== null) {
    // A drag: on a slot of the same row, the slot gets the peg. Elsewhere
    // the peg is just gone (from a slot: dragged out of the board).
    press.peg.remove();
    // Which element is under the pointer? (The dragged peg is gone, so it
    // does not hide the slot.)
    const target = document.elementFromPoint(event.clientX, event.clientY);
    if (target !== null && target.classList.contains("slot") &&
        target.dataset.group === press.group) {
      setSlot(target, press.letter);
    }
  } else if (distance(event) >= DRAG_DISTANCE) {
    // Pressed on an empty slot and moved away: neither a drag nor a tap.
  } else if (source.classList.contains("slot")) {
    // A tap on a slot: put the chosen peg in, or, with no peg chosen,
    // empty the slot. (A peg of the other row chosen: nothing happens.)
    if (chosen === "") {
      setSlot(source, "");
    } else if (chosenGroup === press.group) {
      setSlot(source, chosen);
    }
  } else if (chosen === press.letter && chosenGroup === press.group) {
    choose("", "");   // a second tap on the chosen peg: unchoose
  } else {
    choose(press.letter, press.group);   // a tap on a palette: choose
  }
  press = null;
}

// How far the pointer is from where the press started (in pixels, along
// x plus along y: simpler than the straight line, and good enough here).
function distance(event) {
  return Math.abs(event.clientX - press.startX) + Math.abs(event.clientY - press.startY);
}

// Marks the peg `letter` of row `group` in its palette as chosen
// ("" = none).
function choose(letter, group) {
  chosen = letter;
  chosenGroup = group;
  const pegs = document.querySelectorAll(".palette .peg");
  for (let i = 0; i < pegs.length; i++) {
    const isChosen = pegs[i].dataset.letter === letter && pegs[i].dataset.group === group;
    pegs[i].classList.toggle("chosen", isChosen);
  }
}

// ---------------------------------------------------------------------------
// The guess and the response on the board

// Gives the slot the color `letter` ("" = empty).
function setSlot(slot, letter) {
  slot.dataset.letter = letter;
  slot.className = pegClasses(slot.dataset.group, letter);
  boardChanged();
}

// Puts the code (e.g. "acde") on the board.
function setBoard(code) {
  const slots = document.getElementById("slots").children;
  for (let i = 0; i < slots.length; i++) {
    slots[i].dataset.letter = code[i];
    slots[i].className = pegClasses("code", code[i]);
  }
  boardChanged();
}

// Empties the board: the code and the response.
function clearBoard() {
  const slots = document.querySelectorAll("#slots .slot, #key-slots .slot");
  for (let i = 0; i < slots.length; i++) {
    slots[i].dataset.letter = "";
    slots[i].className = pegClasses(slots[i].dataset.group, "");
  }
  choose("", "");
  boardChanged();
}

// The code on the board, e.g. "acde"; "" if a slot is still empty.
function boardCode() {
  const slots = document.getElementById("slots").children;
  let code = "";
  for (let i = 0; i < slots.length; i++) {
    if (slots[i].dataset.letter === "") {
      return "";
    }
    code += slots[i].dataset.letter;
  }
  return code;
}

// The response on the board as "XO", e.g. "12" = 1 black (X), 2 white (O).
// Where the pegs sit in the 2 x 2 slots does not matter.
function boardResponse() {
  const slots = document.getElementById("key-slots").children;
  let x = 0;
  let o = 0;
  for (let i = 0; i < slots.length; i++) {
    if (slots[i].dataset.letter === "f") {
      x++;
    } else if (slots[i].dataset.letter === "a") {
      o++;
    }
  }
  return "" + x + o;
}

// What is wrong with the response on the board, "" = nothing.
// X = 3 with O = 1 is impossible: if 3 pegs are right, the 4th cannot be
// right at another place. X = 4: the secret is found, nothing to analyze.
function responseProblem() {
  const response = boardResponse();
  if (response === "31") {
    return "3 black and 1 white is impossible: if 3 pegs are right, the 4th cannot be right at another place.";
  }
  if (response === "40") {
    return "4 black: the code is found, there is nothing left to analyze.";
  }
  return "";
}

// True if the board holds a situation that can be added: a full code and
// a possible response.
function boardReady() {
  return boardCode() !== "" && responseProblem() === "";
}

// The board as text, e.g. "acde:12"; an empty slot is shown as "_",
// e.g. "a_c_:12". (Add sends this text, see app.js.)
function boardText() {
  const slots = document.getElementById("slots").children;
  let text = "";
  for (let i = 0; i < slots.length; i++) {
    if (slots[i].dataset.letter === "") {
      text += "_";
    } else {
      text += slots[i].dataset.letter;
    }
  }
  return text + ":" + boardResponse();
}

// Called after every change of the board: shows the board as text, tells
// what is wrong with the response, enables or disables the buttons.
function boardChanged() {
  document.getElementById("situation-text").textContent = boardText();
  showMessage(responseProblem());   // app.js
  updateButtons();                  // app.js
}

buildPalette();
buildKeyPalette();
buildSlots("slots", "code");
buildSlots("key-slots", "key");
document.getElementById("situation-text").textContent = boardText();
// The button "Clear" is not on the page any more (see index.html); the
// board is still cleared after Add (clearBoard, called in app.js).
// document.getElementById("clear-button").onclick = clearBoard;
