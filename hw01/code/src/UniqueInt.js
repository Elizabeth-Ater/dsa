/**
 * UniqueInt.js
 * ---------------------------------------------------------------------------
 * Programming Assignment 1: Unique Integers
 *
 * WHAT IT DOES
 *   For every input file in the sample_inputs folder, it finds the different
 *   (unique) integers and saves them, smallest first, one per line, in
 *   sample_results/<input name>_results.txt.
 *
 * HOW IT WORKS
 *   1. Read the file one line at a time.
 *   2. Check that the line holds exactly one valid integer. If not, skip it.
 *   3. Put the integer in a binary search tree that we built ourselves.
 *      - Smaller numbers go to the left, bigger numbers go to the right.
 *      - If the number is already in the tree, we ignore it (no duplicates).
 *   4. At the end, read the tree from left to right. The numbers come out
 *      already sorted, so we do not need a sorting algorithm.
 *
 * RULES FOR A LINE (it must hold exactly ONE integer)
 *   - Spaces and tabs before or after the number are fine.
 *   - Skipped lines: empty lines, two numbers on one line, letters,
 *     punctuation, decimals (like 4.5), and numbers outside -1023..1023.
 *
 * NOTES
 *   - No built-in Array, List, Set, Map, sort, filter or indexOf is used.
 *   - The file is read in small pieces (64 KB), so the whole file is never
 *     loaded into memory. This keeps memory use low.
 *
 * HOW TO RUN (from this folder):   node UniqueInt.js
 * ---------------------------------------------------------------------------
 */

const fs = require("fs");
const path = require("path");

const MAX_VALUE = 1023;              // biggest number allowed
const CHUNK_SIZE = 64 * 1024;        // how many bytes we read from disk at once

// Character codes (numbers that stand for characters) used when reading
const TAB = 9, LF = 10, CR = 13, SPACE = 32, PLUS = 43, MINUS = 45;
const DIGIT_0 = 48, DIGIT_9 = 57;

// Special answers from readNextItemFromFile when there is no number to use
const END_OF_FILE = "EOF";           // the file has no more lines
const SKIP_LINE = "SKIP";            // the line was not a valid integer

/** One box in the tree: holds a number and points to smaller/bigger ones. */
class TreeNode {
  constructor(value) {
    this.value = value;
    this.left = null;                // the smaller numbers
    this.right = null;               // the bigger numbers
  }
}

/** Our own binary search tree. It stores each number only once. */
class UniqueTree {
  constructor() {
    this.root = null;                // the first box in the tree
    this.count = 0;                  // how many different numbers we stored
    this.text = "";                  // the output text, built at the end
  }

  /** Adds a number. If it is already in the tree, nothing happens. */
  insert(value) {
    // Empty tree: the number becomes the first box
    if (this.root === null) {
      this.root = new TreeNode(value);
      this.count++;
      return;
    }
    // Otherwise walk down the tree until we find the right empty spot
    let current = this.root;
    while (true) {
      if (value === current.value) return;          // already stored: stop
      if (value < current.value) {
        // Smaller: go left (or put it here if the left spot is empty)
        if (current.left === null) {
          current.left = new TreeNode(value);
          this.count++;
          return;
        }
        current = current.left;
      } else {
        // Bigger: go right (or put it here if the right spot is empty)
        if (current.right === null) {
          current.right = new TreeNode(value);
          this.count++;
          return;
        }
        current = current.right;
      }
    }
  }

  /** Returns all numbers as text, smallest first, one per line. */
  toSortedText() {
    this.text = "";
    this.visit(this.root);
    return this.text;
  }

  /** Visits the tree in order: left side, then this number, then right side. */
  visit(node) {
    if (node === null) return;       // nothing here, go back
    this.visit(node.left);           // 1. all the smaller numbers
    this.text += node.value + "\n";  // 2. this number
    this.visit(node.right);          // 3. all the bigger numbers
  }
}

class UniqueInt {
  /**
   * Opens a file and prepares what we need to read it piece by piece.
   * (processFile calls this, and readNextItemFromFile uses the result.)
   */
  static openStream(filePath) {
    return {
      fd: fs.openSync(filePath, "r"),     // the opened file
      buffer: Buffer.alloc(CHUNK_SIZE),   // small space to hold one piece
      length: 0,                          // how many bytes are in the piece
      position: 0                         // which byte we read next
    };
  }

  /** Gives the next character of the file, or -1 when the file is finished. */
  static nextByte(stream) {
    // If we used up the current piece, load the next piece from the file
    if (stream.position >= stream.length) {
      stream.length = fs.readSync(stream.fd, stream.buffer, 0, CHUNK_SIZE, null);
      stream.position = 0;
      if (stream.length === 0) return -1;  // nothing more to read
    }
    return stream.buffer[stream.position++];
  }

  /**
   * Reads ONE line and checks it.
   * Gives back:
   *   - the integer, if the line is valid
   *   - SKIP_LINE, if the line is empty, invalid or out of range
   *   - END_OF_FILE, if there are no more lines
   *
   * While reading, we are always in one of these states:
   *   0 = skipping spaces before the number
   *   1 = we saw a + or - and now need a digit
   *   2 = reading the digits of the number
   *   3 = skipping spaces after the number
   *   4 = the line is invalid (ignore the rest of the line)
   */
  static readNextItemFromFile(stream) {
    let state = 0;
    let negative = false;            // true if the number starts with "-"
    let value = 0;                   // the number we are building
    let outOfRange = false;          // true if the number is too big
    let sawAnything = false;         // false until we read the first character

    while (true) {
      const b = UniqueInt.nextByte(stream);

      // ---- The line (or the file) ended: decide what to give back ----
      if (b === -1 || b === LF || b === CR) {
        if (b === -1 && !sawAnything) return END_OF_FILE;
        // Windows ends lines with two characters (\r\n): skip the second one
        if (b === CR) {
          if (stream.position < stream.length && stream.buffer[stream.position] === LF) {
            stream.position++;
          } else if (stream.position >= stream.length) {
            const next = UniqueInt.nextByte(stream);
            if (next !== -1 && next !== LF) stream.position--;
          }
        }
        // A valid line ends while reading digits (2) or trailing spaces (3)
        if (state === 2 || state === 3) {
          if (outOfRange) return SKIP_LINE;
          return negative ? -value : value;
        }
        return SKIP_LINE;            // empty line or invalid line
      }

      sawAnything = true;
      if (state === 4) continue;     // line already invalid, ignore the rest

      const isSpace = (b === SPACE || b === TAB);
      const isDigit = (b >= DIGIT_0 && b <= DIGIT_9);

      if (state === 0) {
        // Before the number: skip spaces, then expect a sign or a digit
        if (isSpace) continue;
        if (b === MINUS || b === PLUS) { negative = (b === MINUS); state = 1; }
        else if (isDigit) { value = b - DIGIT_0; state = 2; }
        else state = 4;              // anything else makes the line invalid
      } else if (state === 1) {
        // After a sign: a digit must come next
        if (isDigit) { value = b - DIGIT_0; state = 2; }
        else state = 4;              // e.g. "-" followed by a space or letter
      } else if (state === 2) {
        // Inside the number: add each new digit to the value
        if (isDigit) {
          value = value * 10 + (b - DIGIT_0);
          // Too big? Remember it and stop the value from growing further
          if (value > MAX_VALUE) { outOfRange = true; value = MAX_VALUE + 1; }
        } else if (isSpace) state = 3;
        else state = 4;              // a letter, a dot, etc.
      } else if (state === 3) {
        // After the number only spaces are allowed
        if (!isSpace) state = 4;     // a second item on the line: invalid
      }
    }
  }

  /**
   * Reads one input file and writes the sorted unique integers to the
   * output file. Gives back how many unique integers were found.
   */
  static processFile(inputFilePath, outputFilePath) {
    const tree = new UniqueTree();
    const stream = UniqueInt.openStream(inputFilePath);

    try {
      // Read line by line until the file ends
      while (true) {
        const item = UniqueInt.readNextItemFromFile(stream);
        if (item === END_OF_FILE) break;     // done reading
        if (item === SKIP_LINE) continue;    // bad line, go to the next one
        tree.insert(item);                   // good number, store it
      }
    } finally {
      fs.closeSync(stream.fd);               // always close the file
    }

    // Reading the tree in order gives the numbers sorted from smallest up
    fs.writeFileSync(outputFilePath, tree.toSortedText());
    return tree.count;
  }
}

/** Checks if a file name ends with some text (like ".txt"). */
function endsWith(name, suffix) {
  if (name.length < suffix.length) return false;
  for (let i = 0; i < suffix.length; i++) {
    if (name[name.length - suffix.length + i] !== suffix[i]) return false;
  }
  return true;
}

/** Runs the program on every input file and prints the time and memory. */
function main() {
  // The folders are found relative to this file (hw01/code/src)
  const inputDir = path.join(__dirname, "..", "..", "sample_inputs");
  const outputDir = path.join(__dirname, "..", "..", "sample_results");
  if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

  const names = fs.readdirSync(inputDir);
  for (let i = 0; i < names.length; i++) {
    const name = names[i];
    // Only use real input files: skip non-.txt files and answer files
    if (!endsWith(name, ".txt")) continue;
    if (endsWith(name, "_result.txt") || endsWith(name, "_results.txt")) continue;

    const inputPath = path.join(inputDir, name);
    const outputPath = path.join(outputDir, name + "_results.txt");

    // Measure the time and memory used for this file
    const memBefore = process.memoryUsage().heapUsed;
    const start = process.hrtime.bigint();
    const count = UniqueInt.processFile(inputPath, outputPath);
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    const memAfter = process.memoryUsage();

    console.log(name + " -> " + name + "_results.txt");
    console.log("  unique integers : " + count);
    console.log("  run time        : " + ms.toFixed(2) + " ms");
    console.log("  heap used       : " + memAfter.heapUsed + " bytes (change: " +
                (memAfter.heapUsed - memBefore) + " bytes)");
    console.log("  total (rss)     : " + memAfter.rss + " bytes");
  }
}

if (require.main === module) main();
module.exports = UniqueInt;
