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
 *   decimals, missing fields, ...) throws Error("Input file has wrong format").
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
   * Throws Error("Input file has wrong format") for a malformed file and
   * Error("Invalid matrix dimensions") for negative / non-integer sizes.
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
      throw new Error("Invalid matrix dimensions");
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

  // ---------- file loading ----------

  /**
   * Strict integer parser: optional sign followed by digits only.
   * Rejects decimals, letters, empty text, etc. (no regex / parseInt tricks).
   */
  static _parseInt(text) {
    const s = text.trim();
    let i = s[0] === "-" || s[0] === "+" ? 1 : 0;
    if (i === s.length) throw new Error(FORMAT_ERROR);
    for (; i < s.length; i++) {
      if (s[i] < "0" || s[i] > "9") throw new Error(FORMAT_ERROR);
    }
    return checkSafe(Number(s)); // huge digit strings round, so reject them
  }

  /** Parses a header line such as "rows=8433"; the text before "=" must equal key. */
  static _parseHeader(line, key) {
    const eq = line.indexOf("=");
    if (eq < 0 || line.slice(0, eq).trim() !== key) {
      throw new Error(FORMAT_ERROR);
    }
    const n = SparseMatrix._parseInt(line.slice(eq + 1));
    if (n < 0) throw new Error(FORMAT_ERROR);
    return n;
  }

  /**
   * Loads "rows=R", "cols=C", then one "(row, col, value)" per line.
   * Blank / whitespace-only lines are ignored. Anything malformed throws
   * Error("Input file has wrong format").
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
    if (lines.length < 2) throw new Error(FORMAT_ERROR);

    this.rows = SparseMatrix._parseHeader(lines[0], "rows");
    this.cols = SparseMatrix._parseHeader(lines[1], "cols");
    this.heads = new Array(this.rows).fill(null);

    for (let k = 2; k < lines.length; k++) {
      const line = lines[k];
      if (line.length < 2 || line[0] !== "(" || line[line.length - 1] !== ")") {
        throw new Error(FORMAT_ERROR);
      }
      const parts = line.slice(1, -1).split(",");
      if (parts.length !== 3) throw new Error(FORMAT_ERROR);
      const r = SparseMatrix._parseInt(parts[0]);
      const c = SparseMatrix._parseInt(parts[1]);
      const v = SparseMatrix._parseInt(parts[2]);
      if (r < 0 || r >= this.rows || c < 0 || c > this.cols) {
        throw new Error(FORMAT_ERROR);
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
      throw new Error(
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
      throw new Error(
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

/**
 * Interactive menu. Asks for the operation (1 add, 2 subtract, 3 multiply),
 * the two input files and an output file, then loads both matrices, runs the
 * operation and saves the result. Pressing Enter at the output prompt uses
 * the default sparse_matrix/outputs/<op>_result.txt. Any error is reported by
 * the caller below, which prints it and exits with code 1.
 */
async function main() {
  const lines = readline.createInterface({ input: process.stdin })[Symbol.asyncIterator]();
  const ask = async (prompt) => {
    process.stdout.write(prompt);
    const next = await lines.next();
    if (next.done) throw new Error("No more input");
    return next.value.trim();
  };

  console.log("Sparse matrix operations:");
  console.log("  1) Addition");
  console.log("  2) Subtraction");
  console.log("  3) Multiplication");
  const choice = await ask("Select operation (1-3): ");
  if (choice !== "1" && choice !== "2" && choice !== "3") {
    throw new Error("Invalid choice: please enter 1, 2 or 3");
  }
  const pathA = await ask("Path to first matrix file: ");
  const pathB = await ask("Path to second matrix file: ");
  const names = { 1: "add", 2: "sub", 3: "mul" };
  const defaultOut = __dirname + "/../../outputs/" + names[choice] + "_result.txt";
  const typed = await ask("Output file path [" + defaultOut + "]: ");
  const outPath = typed === "" ? defaultOut : typed;

  const a = new SparseMatrix(pathA);
  const b = new SparseMatrix(pathB);
  console.log("Loaded " + a.rows + "x" + a.cols + " and " + b.rows + "x" + b.cols + " matrices.");
  const result = choice === "1" ? a.add(b) : choice === "2" ? a.subtract(b) : a.multiply(b);

  const slash = Math.max(outPath.lastIndexOf("/"), outPath.lastIndexOf("\\"));
  if (slash > 0) fs.mkdirSync(outPath.slice(0, slash), { recursive: true });
  result.save(outPath);
  console.log("Result (" + result.rows + "x" + result.cols + ") written to " + outPath);
}

// Run the menu only when this file is started directly (node sparse_matrix.js),
// not when it is imported by another file.
if (require.main === module) {
  main().then(() => process.exit(0), (err) => {
    console.error("Error: " + err.message);
    process.exit(1);
  });
}

module.exports = { SparseMatrix, Node };
