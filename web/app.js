// Behavior of the Mastermind analysis page (index.html).
//
// The page keeps the list of situations, e.g. ["aabb:10", "abcd:12"].
// The server keeps nothing: every request sends all situations, e.g.
//   /api/state?s=aabb:10,abcd:12
// The situations are also kept in the address (#s=aabb:10,abcd:12),
// so reloading the page or a bookmark keeps them.

let situations = [];

// ---------------------------------------------------------------------------
// Talking to the server

// Asks the server: `path` is e.g. "/api/state", `list` the situations,
// `extra` more parameters (e.g. "&n=20"). Returns the answer as an object.
// If the server answers with an error (status 400), this throws an Error
// with the server's message.
//
// `async` and `await`: fetch() takes a while; `await` waits for the answer
// without blocking the page. A function that uses `await` must be `async`.
async function askServer(path, list, extra) {
  const url = path + "?s=" + encodeURIComponent(list.join(",")) + extra;
  const response = await fetch(url);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error);
  }
  return data;
}

// ---------------------------------------------------------------------------
// Situations

// Adds a situation (e.g. "acde:12") after the server has checked it.
async function addSituation(text) {
  const newList = situations.concat([text]);
  try {
    await askServer("/api/state", newList, "");
  } catch (error) {
    showMessage(error.message);   // invalid or contradicting: not added
    return;
  }
  setSituations(newList);
  clearBoard();   // empties the board (board.js)
}

// Enables a button only if it has something to do (disabled buttons are
// gray and cannot be pressed):
//   Add   a code is on the board (all 4 slots filled) with a possible
//         response,
//   Undo  there is a situation to take back,
//   New   there is a situation, or something on the board.
// Called when the situations or the board change.
function updateButtons() {
  const boardEmpty = boardText() === "____:00";   // board.js
  document.getElementById("add-button").disabled = !boardReady();
  document.getElementById("undo-button").disabled = situations.length === 0;
  document.getElementById("reset-button").disabled =
    situations.length === 0 && boardEmpty;
}

// Replaces the situations and shows the new state.
async function setSituations(list) {
  situations = list;
  location.hash = "s=" + situations.join(",");
  updateButtons();
  showMessage(responseProblem());   // board.js: "" if the response is fine
  document.getElementById("result").textContent = "";

  // the situations as rows of a game board (style.css: brown, with a frame):
  //   number   code (4 pegs)   response (black and white pegs, 2 x 2)
  const ol = document.getElementById("situation-list");
  ol.textContent = "";
  for (let i = 0; i < situations.length; i++) {
    const parts = situations[i].split(":");   // "aabb:10" -> "aabb", "10"
    const li = document.createElement("li");
    const number = document.createElement("span");
    number.className = "row-number";
    number.textContent = i + 1;
    li.appendChild(number);
    li.appendChild(codeSpan(parts[0]));
    // (an address typed by hand may lack the response: then only holes)
    li.appendChild(keyPegsSpan(parts.length > 1 ? parts[1] : ""));
    ol.appendChild(li);
  }

  // number of codes left
  const status = document.getElementById("status");
  try {
    const state = await askServer("/api/state", situations, "");
    status.textContent = state.count + " codes left";
  } catch (error) {
    status.textContent = "";
    showMessage(error.message);
  }
}

function showMessage(text) {
  document.getElementById("message").textContent = text;
}

// ---------------------------------------------------------------------------
// Analysis

// Shows "computing ..." while the server works, then the answer or an error.
async function showResult(path, extra, show) {
  const result = document.getElementById("result");
  result.textContent = "computing ...";
  try {
    const data = await askServer(path, situations, extra);
    result.textContent = "";
    show(data, result);
    // Scroll down a bit, so you see that the click did something: half
    // the way that would bring the buttons to the top of the window.
    // (getBoundingClientRect().top: distance of the buttons from the top
    // of the window; "smooth": the page glides instead of jumping.)
    const top = document.getElementById("analysis-buttons").getBoundingClientRect().top;
    window.scrollBy({ top: top / 2, behavior: "smooth" });
  } catch (error) {
    result.textContent = "";
    showMessage(error.message);
  }
}

// The codes that are still possible.
function showCodes(data, result) {
  const p = document.createElement("p");
  p.className = "codes";
  for (let i = 0; i < data.codes.length; i++) {
    p.appendChild(codeSpan(data.codes[i]));
  }
  result.appendChild(p);
}

// Table of the best next guesses. A click on a guess copies it into the
// input field, so only the response is missing.
function showRanking(data, result) {
  const table = document.createElement("table");
  table.className = "ranking";
  // Short headings, so the table fits on a phone; the full name shows
  // as a tooltip.
  const header = addRow(table, "th", ["#", "guess", "Ø guesses", "max", "cand.", "equiv."]);
  const titles = ["rank", "guess", "average number of guesses", "most guesses",
                  "candidate", "equivalent guesses"];
  for (let i = 0; i < titles.length; i++) {
    header.children[i].title = titles[i];
  }
  for (let i = 0; i < data.ranking.length; i++) {
    const entry = data.ranking[i];
    const row = addRow(table, "td", [
      i + 1,
      entry.guess,
      entry.average.toFixed(4),
      entry.max,
      entry.candidate ? "yes" : "no",
      entry.equivalent,
    ]);
    // make the guess clickable
    const cell = row.children[1];
    cell.className = "code";
    cell.textContent = "";
    const link = document.createElement("a");
    link.appendChild(codeSpan(entry.guess));
    link.title = "use this guess (" + entry.guess + ")";
    link.onclick = function () {
      setBoard(entry.guess);   // see board.js
      document.getElementById("board").scrollIntoView();
    };
    cell.appendChild(link);
  }
  result.appendChild(table);

  const note = document.createElement("p");
  note.className = "hint";
  note.textContent =
    "Ø guesses: expected number of guesses for the whole game (Ø = average); max: worst case; " +
    "cand.: the guess can be the secret; equiv.: other codes that are just as good (by symmetry)." +
    (data.more > 0 ? " " + data.more + " more guesses not shown." : "");
  result.appendChild(note);
}

// Adds a table row with cells of type `tag` ("th" or "td"); returns the row.
function addRow(table, tag, values) {
  const row = document.createElement("tr");
  for (let i = 0; i < values.length; i++) {
    const cell = document.createElement(tag);
    cell.textContent = values[i];
    row.appendChild(cell);
  }
  table.appendChild(row);
  return row;
}

// The optimal tree, as nested <details> elements that open on a click.
function showTree(data, result) {
  const p = document.createElement("p");
  p.textContent = data.summary;
  p.className = "hint";
  result.appendChild(p);

  const div = document.createElement("div");
  div.className = "tree";
  div.appendChild(treeNode(data.tree, situations, "", true));
  result.appendChild(div);
}

// One node of the tree. `path`: the situations that lead to this node,
// `response`: the response that leads here ("" for the root).
function treeNode(node, path, response, open) {
  const details = document.createElement("details");
  details.open = open;

  const summary = document.createElement("summary");
  if (response !== "") {
    summary.appendChild(responseLabel(response));
  }
  summary.appendChild(document.createTextNode("guess " + node.number + ": "));
  summary.appendChild(codeSpan(node.guess));
  summary.appendChild(document.createTextNode("  (" + node.codes + " codes)"));
  if (response !== "") {
    summary.appendChild(followLink(path));
  }
  details.appendChild(summary);

  // one line per possible response
  const ul = document.createElement("ul");
  for (let i = 0; i < node.children.length; i++) {
    const child = node.children[i];
    const childPath = path.concat([node.guess + ":" + child.response]);
    const li = document.createElement("li");
    if (child.node !== undefined) {
      li.appendChild(treeNode(child.node, childPath, child.response, false));
    } else if (child.response === "40") {
      li.appendChild(responseLabel(child.response));
      const span = document.createElement("span");
      span.className = "found";
      span.textContent = "found";
      li.appendChild(span);
    } else {
      li.appendChild(responseLabel(child.response));
      li.appendChild(document.createTextNode("guess " + (node.number + 1) + ": "));
      li.appendChild(codeSpan(child.leaf));
      li.appendChild(document.createTextNode("  (the only code left)"));
      li.appendChild(followLink(childPath));
    }
    ul.appendChild(li);
  }
  details.appendChild(ul);
  return details;
}

// A code like "acde" as four colored pegs. The letters stay in the
// background: the server and the address use them, the page shows colors
// (a = white, b = yellow, c = red, d = green, e = blue, f = black; the
// colors themselves are in style.css, classes color-a to color-f).
// Moving the mouse over the pegs shows the letters (title = tooltip).
function codeSpan(code) {
  const span = document.createElement("span");
  span.className = "code";
  span.title = code;
  for (let i = 0; i < code.length; i++) {
    span.appendChild(pegSpan(code[i]));
  }
  return span;
}

// A response, e.g. "12", as small pegs in a 2 x 2 box, as on a game board:
// first the black ones (X), then the white ones (O), then empty holes.
function keyPegsSpan(response) {
  const x = Number(response[0]);
  const o = Number(response[1]);
  const box = document.createElement("span");
  box.className = "key-pegs";
  box.title = x + " black, " + o + " white";
  for (let i = 0; i < 4; i++) {
    if (i < x) {
      box.appendChild(pegSpan("f"));   // black
    } else if (i < x + o) {
      box.appendChild(pegSpan("a"));   // white
    } else {
      const hole = document.createElement("span");
      hole.className = "hole";
      box.appendChild(hole);
    }
  }
  return box;
}

// One peg of color `letter` ("a" to "f").
function pegSpan(letter) {
  const peg = document.createElement("span");
  peg.className = "peg color-" + letter;
  return peg;
}

function responseLabel(response) {
  const span = document.createElement("span");
  span.className = "response";
  span.textContent = response;
  return span;
}

// Link that takes the situations of this branch over.
function followLink(path) {
  const link = document.createElement("a");
  link.className = "follow";
  link.href = "#";
  link.textContent = "follow";
  link.title = "take " + path.join(" ") + " as situations";
  link.onclick = function (event) {
    event.preventDefault();   // do not open/close the <details>, do not jump
    setSituations(path);
    window.scrollTo(0, 0);
  };
  return link;
}

// ---------------------------------------------------------------------------
// Export

// Downloads the optimal tree from the current situation as a file.
// `format` is "yaml" or "table", `extension` the end of the file name.
// The file name tells the situations, e.g. "mastermind-aabb10-abcd12.yaml"
// ("mastermind-start.yaml" at the start of the game).
//
// How a page starts a download: the text from the server becomes a Blob
// (a file in the memory of the browser) with an address of its own
// (URL.createObjectURL). A link to this address with the attribute
// `download` saves the file instead of showing it; the page clicks this
// link itself. Then the address is given free again.
async function download(format, extension) {
  const message = document.getElementById("export-message");
  message.textContent = "computing ...";
  const url = "/api/export?s=" + encodeURIComponent(situations.join(",")) + "&format=" + format;
  try {
    const response = await fetch(url);
    const text = await response.text();
    if (!response.ok) {
      throw new Error(JSON.parse(text).error);   // errors come as JSON
    }
    let name = "mastermind-start";
    if (situations.length > 0) {
      name = "mastermind-" + situations.join("-").replaceAll(":", "");
    }
    const blob = new Blob([text], { type: "text/plain" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name + extension;
    link.click();
    URL.revokeObjectURL(link.href);
    message.textContent = "";
  } catch (error) {
    message.textContent = "Error: " + error.message;
  }
}

// ---------------------------------------------------------------------------
// Start: connect the buttons, read the situations from the address.

document.getElementById("add-button").onclick = function () {
  addSituation(boardText());   // board.js, e.g. "acde:12"
};
document.getElementById("undo-button").onclick = function () {
  setSituations(situations.slice(0, situations.length - 1));
};
document.getElementById("reset-button").onclick = function () {
  clearBoard();
  setSituations([]);
};
document.getElementById("codes-button").onclick = function () {
  showResult("/api/state", "", showCodes);
};
document.getElementById("rank-button").onclick = function () {
  const count = document.getElementById("rank-count").value;
  showResult("/api/rank", "&n=" + count, showRanking);
};
document.getElementById("tree-button").onclick = function () {
  showResult("/api/tree", "", showTree);
};
document.getElementById("info-button").onclick = function () {
  location.href = "info.html";   // open the page with more information
};
document.getElementById("yaml-button").onclick = function () {
  download("yaml", ".yaml");
};
document.getElementById("table-button").onclick = function () {
  download("table", ".txt");
};

let start = [];
if (location.hash.startsWith("#s=") && location.hash.length > 3) {
  start = decodeURIComponent(location.hash.substring(3)).split(",");
}
// Wait until board.js is loaded, too (setSituations needs its functions):
// "DOMContentLoaded" comes after all scripts with `defer` have run.
document.addEventListener("DOMContentLoaded", function () {
  setSituations(start);
});
