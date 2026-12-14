/**
 * Sparse matrix (DSA HW02): load two sparse matrices from text files, then
 * add, subtract or multiply them.
 *
 * Data structure
 *   One sorted singly linked list per row. Each node holds a column index and
 *   a non-zero value; cells that are not stored are 0. Memory is therefore
 *   O(non-zero entries + rows) instead of O(rows * cols).
 *
 * Input file format
 *   rows=R
 *   cols=C
 *   (row, col, value)      <- one line per non-zero entry
 *   Blank lines and spaces are ignored. Anything else (other brackets,
 *   decimals, missing fields, ...) throws InvalidArgument("Input file has wrong
 *   format"): our version of C++'s std::invalid_argument.
 *
 * Usage
 *   node sparse_matrix.js       (interactive menu; see main() at the bottom)
 *
 * Libraries
 *   No ready-made list, regex, parsing or sorting library is used. The linked
 *   lists, the integer parser and the merge sort are all written here. Plain
 *   JavaScript arrays and string methods (split, trim, slice) are used only
 *   for simple bookkeeping, such as the array of row heads and splitting a line.
 *   Only two Node.js modules are used, purely for input/output:
 *   "fs" (read/write files) and "readline" (read what the user types).
 *
 * Source
 *   Claude (Anthropic's AI assistant) was used to help understand the assignment. See the
 *   submitted AI usage documentation for details on how it was used.
 */

const fs = require("fs");

const FORMAT_ERROR = "Input file has wrong format";

/**
 * The error thrown for bad input: a malformed file or invalid matrix sizes.
 * JavaScript has no std::invalid_argument (the C++ error the assignment asks
 * for), so this class plays the same role. It is an Error, so it can be caught
 * with catch (err) and checked with err instanceof InvalidArgument.
 */
class InvalidArgument extends Error {
  constructor(message) {
    super(message);
    this.name = "InvalidArgument";
  }
}

/**
 * The error thrown when two matrices have sizes that do not fit the operation
 * (different sizes for add/subtract, or columns != rows for multiply). Unlike a
 * malformed file it is not fatal: the menu reports it and lets the user try
 * again.
 */
class DimensionMismatch extends Error {
  constructor(message) {
    super(message);
    this.name = "DimensionMismatch";
  }
}

// JavaScript numbers are exact only up to 2^53 - 1. Any value beyond this
// would be silently rounded, so we throw instead of returning a wrong answer.
const MAX_SAFE = Number.MAX_SAFE_INTEGER;
const OVERFLOW_ERROR = "Integer overflow: value is outside the exact range (+/-" + MAX_SAFE + ")";

/** Throws a RangeError if v cannot be represented exactly. */
function checkSafe(v) {
  if (v > MAX_SAFE || v < -MAX_SAFE) throw new RangeError(OVERFLOW_ERROR);
  return v;
}

/**
 * One non-zero entry of a row: the column it sits in, its value, and the next
 * entry of the same row (null at the end). Nodes of a row are kept sorted by
 * column, which lets lookups stop early and lets rows be merged in one pass.
 */
class Node {
  constructor(col, value, next = null) {
    this.col = col;
    this.value = value;
    this.next = next;
  }
}

/**
 * A rows x cols matrix that stores only its non-zero entries.
 *   rows, cols : dimensions
 *   heads[r]   : first Node of row r (null if the row is all zeros)
 */
class SparseMatrix {
  /**
   * Two ways to build a matrix:
   *   new SparseMatrix(filePath)          loads a matrix from a file.
   *   new SparseMatrix(numRows, numCols)  creates an empty (all zero) matrix.
   * Throws InvalidArgument("Input file has wrong format") for a malformed file
   * and InvalidArgument("Invalid matrix dimensions") for negative / non-integer
   * sizes.
   */
  constructor(numRows, numCols) {
    if (typeof numRows === "string") {
      this.rows = 0;
      this.cols = 0;
      this.heads = [];
      this._load(numRows);
      return;
    }
    if (!Number.isInteger(numRows) || !Number.isInteger(numCols) ||
        numRows < 0 || numCols < 0) {
      throw new InvalidArgument("Invalid matrix dimensions");
    }
    this.rows = numRows;
    this.cols = numCols;
    // heads[r] is the first node of row r, or null when the row is all zeros.
    this.heads = new Array(numRows).fill(null);
  }

  /** Throws a RangeError if (row, col) is outside the matrix. */
  _checkIndex(row, col) {
    if (!Number.isInteger(row) || !Number.isInteger(col) ||
        row < 0 || row >= this.rows || col < 0 || col >= this.cols) {
      throw new RangeError("Index out of range");
    }
  }

  /**
   * Returns the value at (row, col); cells that are not stored are 0.
   * Walks the row's sorted list: O(non-zeros in that row).
   */
  getElement(row, col) {
    this._checkIndex(row, col);
    let node = this.heads[row];
    // The list is sorted by column, so we can stop once we pass col.
    while (node !== null && node.col < col) {
      node = node.next;
    }
    return node !== null && node.col === col ? node.value : 0;
  }

  /**
   * Sets the value at (row, col), keeping the row list sorted by column.
   * Setting a value to 0 removes the node, so only non-zeros are stored.
   */
  setElement(row, col, value) {
    this._checkIndex(row, col);
    checkSafe(value);
    this._set(row, col, value);
  }

  /**
   * Same as setElement but without the bounds check; used by the file loader,
   * which validates its own indexes (it also allows column == cols).
   */
  _set(row, col, value) {
    let prev = null;
    let node = this.heads[row];
    while (node !== null && node.col < col) {
      prev = node;
      node = node.next;
    }

    if (node !== null && node.col === col) {
      if (value === 0) {
        // Remove the existing node.
        if (prev === null) this.heads[row] = node.next;
        else prev.next = node.next;
      } else {
        node.value = value; // Update in place.
      }
    } else if (value !== 0) {
      // Insert a new node between prev and node.
      const fresh = new Node(col, value, node);
      if (prev === null) this.heads[row] = fresh;
      else prev.next = fresh;
    }
  }

  /** Returns how many non-zero entries the matrix stores. */
  countNonZero() {
    let count = 0;
    for (let r = 0; r < this.rows; r++) {
      for (let n = this.heads[r]; n !== null; n = n.next) count++;
    }
    return count;
  }

  // ---------- file loading ----------

  /**
   * Strict integer parser: optional sign followed by digits only.
   * Rejects decimals, letters, empty text, etc. (no regex / parseInt tricks).
   */
  static _parseInt(text) {
    const s = text.trim();
    let i = s[0] === "-" || s[0] === "+" ? 1 : 0;
    if (i === s.length) throw new InvalidArgument(FORMAT_ERROR);
    for (; i < s.length; i++) {
      if (s[i] < "0" || s[i] > "9") throw new InvalidArgument(FORMAT_ERROR);
    }
    return checkSafe(Number(s)); // huge digit strings round, so reject them
  }

  /** Parses a header line such as "rows=8433"; the text before "=" must equal key. */
  static _parseHeader(line, key) {
    const eq = line.indexOf("=");
    if (eq < 0 || line.slice(0, eq).trim() !== key) {
      throw new InvalidArgument(FORMAT_ERROR);
    }
    const n = SparseMatrix._parseInt(line.slice(eq + 1));
    if (n < 0) throw new InvalidArgument(FORMAT_ERROR);
    return n;
  }

  /**
   * Loads "rows=R", "cols=C", then one "(row, col, value)" per line.
   * Blank / whitespace-only lines are ignored. Anything malformed throws
   * InvalidArgument("Input file has wrong format").
   * Notes: the sample files contain column == cols (one past the end), so
   * columns 0..cols are accepted; rows must be < rows. A repeated
   * (row, col) keeps the last value.
   */
  _load(path) {
    const lines = [];
    for (const raw of fs.readFileSync(path, "utf8").split("\n")) {
      const line = raw.trim(); // also removes a trailing \r
      if (line !== "") lines.push(line);
    }
    if (lines.length < 2) throw new InvalidArgument(FORMAT_ERROR);

    this.rows = SparseMatrix._parseHeader(lines[0], "rows");
    this.cols = SparseMatrix._parseHeader(lines[1], "cols");
    this.heads = new Array(this.rows).fill(null);

    for (let k = 2; k < lines.length; k++) {
      const line = lines[k];
      if (line.length < 2 || line[0] !== "(" || line[line.length - 1] !== ")") {
        throw new InvalidArgument(FORMAT_ERROR);
      }
      const parts = line.slice(1, -1).split(",");
      if (parts.length !== 3) throw new InvalidArgument(FORMAT_ERROR);
      const r = SparseMatrix._parseInt(parts[0]);
      const c = SparseMatrix._parseInt(parts[1]);
      const v = SparseMatrix._parseInt(parts[2]);
      if (r < 0 || r >= this.rows || c < 0 || c > this.cols) {
        throw new InvalidArgument(FORMAT_ERROR);
      }
      this._set(r, c, v);
    }
  }

  // ---------- saving ----------

  /**
   * Writes the matrix in the same format it is read: "rows=R", "cols=C", then
   * one "(row, col, value)" line per stored (non-zero) entry. Results can have
   * tens of millions of entries, so the text is written in chunks instead of
   * being built as one huge string.
   */
  save(path) {
    const fd = fs.openSync(path, "w");
    try {
      let chunk = "rows=" + this.rows + "\ncols=" + this.cols + "\n";
      for (let r = 0; r < this.rows; r++) {
        for (let n = this.heads[r]; n !== null; n = n.next) {
          chunk += "(" + r + ", " + n.col + ", " + n.value + ")\n";
        }
        if (chunk.length > 1 << 20) { // flush about every 1 MB
          fs.writeSync(fd, chunk);
          chunk = "";
        }
      }
      fs.writeSync(fd, chunk);
    } finally {
      fs.closeSync(fd);
    }
  }

  // ---------- addition and subtraction ----------

  /**
   * Computes this + sign * other (sign is 1 for add, -1 for subtract).
   * Each row is a sorted list, so the two lists are merged like in merge
   * sort: O(non-zeros in both rows), never touching the zero cells.
   */
  _combine(other, sign) {
    if (!(other instanceof SparseMatrix)) {
      throw new TypeError("Operand must be a SparseMatrix");
    }
    if (this.rows !== other.rows || this.cols !== other.cols) {
      throw new DimensionMismatch(
        "Matrix dimensions must match for addition/subtraction (" +
        this.rows + "x" + this.cols + " vs " + other.rows + "x" + other.cols + ")");
    }
    const result = new SparseMatrix(this.rows, this.cols);
    for (let r = 0; r < this.rows; r++) {
      let a = this.heads[r];
      let b = other.heads[r];
      let tail = null; // last node appended to the result row
      while (a !== null || b !== null) {
        let col, value;
        if (b === null || (a !== null && a.col < b.col)) {
          col = a.col; value = a.value; a = a.next;               // only in this
        } else if (a === null || b.col < a.col) {
          col = b.col; value = sign * b.value; b = b.next;        // only in other
        } else {
          col = a.col; value = a.value + sign * b.value;          // in both
          a = a.next; b = b.next;
        }
        checkSafe(value);
        if (value !== 0) { // cancelled-out entries (e.g. 5 - 5) are not stored
          const node = new Node(col, value);
          if (tail === null) result.heads[r] = node;
          else tail.next = node;
          tail = node;
        }
      }
    }
    return result;
  }

  /** Returns a new matrix equal to this + other. */
  add(other) {
    return this._combine(other, 1);
  }

  /** Returns a new matrix equal to this - other. */
  subtract(other) {
    return this._combine(other, -1);
  }

  // ---------- multiplication ----------

  /**
   * Returns this * other. Requires this.cols === other.rows.
   * Row i of the result is the sum, over each non-zero a(i,k) of this, of
   * a(i,k) * (row k of other). Only stored entries are visited, so zero cells
   * cost nothing. A dense accumulator of one row is reused for every row i,
   * and the touched columns are sorted (own merge sort) so the result row
   * list stays ordered by column.
   */
  multiply(other) {
    if (!(other instanceof SparseMatrix)) {
      throw new TypeError("Operand must be a SparseMatrix");
    }
    if (this.cols !== other.rows) {
      throw new DimensionMismatch(
        "Cannot multiply: columns of the first matrix (" + this.cols +
        ") must equal rows of the second (" + other.rows + ")");
    }
    const result = new SparseMatrix(this.rows, other.cols);
    // One slot per possible column (+1 because loaded files may use column == cols).
    const sums = new Array(other.cols + 1).fill(0);
    const used = new Array(other.cols + 1).fill(false);

    for (let i = 0; i < this.rows; i++) {
      const touched = []; // columns that received a product in this row
      for (let a = this.heads[i]; a !== null; a = a.next) {
        // a.col may equal this.cols (tolerated); other has no such row, so skip.
        if (a.col >= other.rows) continue;
        for (let b = other.heads[a.col]; b !== null; b = b.next) {
          if (!used[b.col]) {
            used[b.col] = true;
            touched.push(b.col);
          }
          // Check every running sum: a total that left the safe range and then
          // came back could otherwise look correct while being rounded.
          sums[b.col] = checkSafe(sums[b.col] + checkSafe(a.value * b.value));
        }
      }

      let tail = null;
      for (const col of mergeSort(touched)) {
        if (sums[col] !== 0) { // products can cancel to 0: store nothing
          const node = new Node(col, sums[col]);
          if (tail === null) result.heads[i] = node;
          else tail.next = node;
          tail = node;
        }
        sums[col] = 0;      // reset the accumulator for the next row
        used[col] = false;
      }
    }
    return result;
  }
}

/**
 * Own merge sort for an array of numbers (no built-in sort is used).
 * Splits the array in half, sorts each half, then merges them: O(n log n).
 * Returns a new sorted array; used to order the columns of a product row.
 */
function mergeSort(arr) {
  if (arr.length <= 1) return arr;
  const mid = arr.length >> 1;
  const left = mergeSort(arr.slice(0, mid));
  const right = mergeSort(arr.slice(mid));
  const out = [];
  let i = 0, j = 0;
  while (i < left.length && j < right.length) {
    if (left[i] <= right[j]) out.push(left[i++]);
    else out.push(right[j++]);
  }
  while (i < left.length) out.push(left[i++]);
  while (j < right.length) out.push(right[j++]);
  return out;
}

// ---------- command line menu ----------

const readline = require("readline"); // only used to read what the user types

const nodePath = require("path");    // only used to build tidy file paths

// Folder that holds the sample matrix files (sparse_matrix/sample_inputs).
const SAMPLE_DIR = __dirname + "/../../sample_inputs";

// Folder for the results (sparse_matrix/results). Each operation gets its own
// sub-folder: results/add, results/subtract and results/multiply.
const RESULTS_DIR = nodePath.resolve(__dirname, "..", "..", "results");

/**
 * Returns the next free result file for an operation: results/add/add1.txt,
 * then add2.txt, add3.txt, ... so the same operation can be run many times
 * without overwriting an earlier result.
 */
function nextResultPath(operation) {
  const folder = RESULTS_DIR + nodePath.sep + operation;
  let n = 1;
  while (fs.existsSync(folder + nodePath.sep + operation + n + ".txt")) n++;
  return folder + nodePath.sep + operation + n + ".txt";
}

/** Returns the names of the .txt files in the sample folder (empty if none). */
function listSampleFiles() {
  try {
    const names = [];
    for (const name of fs.readdirSync(SAMPLE_DIR)) {
      if (name.length > 4 && name.slice(-4) === ".txt") names.push(name);
    }
    return names;
  } catch (err) {
    return []; // folder missing: the user can still type a full path
  }
}

/** True if text is one or more digits only (like "3" or "12"). */
function isNumber(text) {
  if (text.length === 0) return false;
  for (let i = 0; i < text.length; i++) {
    if (text[i] < "0" || text[i] > "9") return false;
  }
  return true;
}

/**
 * Turns what the user typed into a file path. A number picks that file from
 * the numbered list (1 = first file); anything else is used as a path.
 */
function resolveFile(answer, names) {
  if (!isNumber(answer)) return answer;
  const n = Number(answer);
  if (n < 1 || n > names.length) {
    throw new Error("Invalid file number: choose 1-" + names.length + " or type a path");
  }
  return SAMPLE_DIR + "/" + names[n - 1];
}

/**
 * Asks which file to use for one matrix and keeps asking until the answer is a
 * file that exists. A wrong number or a missing file prints a message and lets
 * the user choose again. (A file that exists but has the wrong format is not
 * handled here: loading it later throws "Input file has wrong format".)
 * ask is the prompt function from main().
 */
async function chooseFile(ask, label, names) {
  while (true) {
    const answer = await ask(label + ": enter a number or a file path: ");
    try {
      const path = resolveFile(answer, names);
      if (!fs.existsSync(path) || !fs.statSync(path).isFile()) {
        throw new Error("File not found: " + path);
      }
      return path;
    } catch (err) {
      console.log(err.message + ". Please choose again.");
    }
  }
}

/**
 * Prints a short summary of a result matrix: its size, how many non-zero
 * entries it has, and its first few entries (row by row, left to right).
 */
function printSummary(matrix) {
  const SHOW = 5; // how many entries to show
  const total = matrix.countNonZero();
  console.log("Summary:");
  console.log("  size             : " + matrix.rows + " x " + matrix.cols);
  console.log("  non-zero entries : " + total);
  if (total === 0) {
    console.log("  (every cell of the result is 0)");
    return;
  }
  console.log("  first " + (total < SHOW ? total : SHOW) + " entries (row, column, value):");
  let shown = 0;
  for (let r = 0; r < matrix.rows && shown < SHOW; r++) {
    for (let n = matrix.heads[r]; n !== null && shown < SHOW; n = n.next) {
      console.log("    (" + r + ", " + n.col + ", " + n.value + ")");
      shown++;
    }
  }
}

/**
 * Performs one operation (1 add, 2 subtract, 3 multiply): lists the sample
 * files so each input file can be chosen by number or by typing a path (a wrong
 * choice lets the user choose again), loads both matrices, runs the operation
 * and saves the result automatically. No output path is asked for: the result
 * goes to the next free sparse_matrix/results/<op>/<op>N.txt (add1.txt,
 * add2.txt, ...), so earlier results are never overwritten. The results
 * folder and the operation's folder are created if they do not exist yet.
 * A short summary of the result is printed afterwards.
 */
async function runOperation(ask, choice) {
  const files = listSampleFiles();
  if (files.length > 0) {
    console.log("Sample files:");
    for (let i = 0; i < files.length; i++) {
      console.log("  " + (i + 1) + ") " + files[i]);
    }
  }
  const pathA = await chooseFile(ask, "First matrix", files);
  const pathB = await chooseFile(ask, "Second matrix", files);
  const operations = { 1: "add", 2: "subtract", 3: "multiply" };
  const outPath = nextResultPath(operations[choice]);

  const a = new SparseMatrix(pathA);
  const b = new SparseMatrix(pathB);
  console.log("Loaded " + a.rows + "x" + a.cols + " and " + b.rows + "x" + b.cols + " matrices.");
  const result = choice === "1" ? a.add(b) : choice === "2" ? a.subtract(b) : a.multiply(b);

  const slash = Math.max(outPath.lastIndexOf("/"), outPath.lastIndexOf("\\"));
  if (slash > 0) fs.mkdirSync(outPath.slice(0, slash), { recursive: true });
  result.save(outPath);
  console.log("Result saved to " + outPath);
  printSummary(result);
}

/**
 * Interactive menu. Shows the operations (1 add, 2 subtract, 3 multiply,
 * 4 quit), runs the chosen one, then shows the menu again so the user can
 * perform more operations. The program ends when the user chooses 4 (or types
 * q), or when there is no more input. A wrong menu choice asks again, and so
 * does a size mismatch (the matrices do not fit the operation): the error is
 * printed and the menu comes back. Any other error, such as a malformed input
 * file, is reported by the caller below, which prints it and exits with code 1.
 */
async function main() {
  const lines = readline.createInterface({ input: process.stdin })[Symbol.asyncIterator]();
  const ask = async (prompt) => {
    process.stdout.write(prompt);
    const next = await lines.next();
    if (next.done) {
      const err = new Error("No more input");
      err.endOfInput = true;
      throw err;
    }
    return next.value.trim();
  };

  while (true) {
    console.log("\nSparse matrix operations:");
    console.log("  1) Addition");
    console.log("  2) Subtraction");
    console.log("  3) Multiplication");
    console.log("  4) Quit");
    let choice;
    try {
      choice = await ask("Select operation (1-4): ");
    } catch (err) {
      if (err.endOfInput) { console.log("\nGoodbye."); return; } // input ended
      throw err;
    }
    if (choice === "4" || choice === "q" || choice === "Q") {
      console.log("Goodbye.");
      return;
    }
    if (choice !== "1" && choice !== "2" && choice !== "3") {
      console.log("Invalid choice: please enter 1, 2, 3 or 4.");
      continue;
    }
    try {
      await runOperation(ask, choice);
    } catch (err) {
      if (!(err instanceof DimensionMismatch)) throw err; // other errors stop
      console.log("Error: " + err.message);
      console.log("Nothing was saved. Please choose again.");
    }
  }
}

// Run the menu only when this file is started directly (node sparse_matrix.js),
// not when it is imported by another file.
if (require.main === module) {
  main().then(() => process.exit(0), (err) => {
    console.error("Error: " + err.message);
    process.exit(1);
  });
}

module.exports = { SparseMatrix, Node, InvalidArgument, DimensionMismatch };
