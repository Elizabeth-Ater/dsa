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
 *   3. Mark the integer as "seen" in a table of yes/no flags (a boolean
 *      array). There is one flag for every possible value, from -1023 to 1023
 *      (2047 flags). The flag for a value is at position (value + 1023).
 *      Marking a number that is already marked changes nothing, so duplicates
 *      are ignored automatically.
 *   4. At the end, walk through the flags from -1023 up to 1023 and write
 *      every value whose flag is set. The numbers come out already sorted, so
 *      we do not need a sorting algorithm.
 *
 * RULES FOR A LINE (it must hold exactly ONE integer)
 *   - Spaces and tabs before or after the number are fine.
 *   - Skipped lines: empty lines, two numbers on one line, letters,
 *     punctuation, decimals (like 4.5), and numbers outside -1023..1023.
 *
 * NOTES
 *   - No built-in Array, List, Set, Map, sort, filter or indexOf is used.
 *   - The file is read in small pieces (8 KB), so the whole file is never
 *     loaded into memory. This keeps memory use low.
 *
 * HOW TO RUN (from this folder):   node UniqueInt.js
 * ---------------------------------------------------------------------------
 */

const fs = require("fs");
const path = require("path");

const MAX_VALUE = 1023;              // biggest number allowed
const MIN_VALUE = -1023;             // smallest number allowed
const CHUNK_SIZE = 8 * 1024;        // how many bytes we read from disk at once

// Character codes (numbers that stand for characters) used when reading
const TAB = 9, LF = 10, CR = 13, SPACE = 32, PLUS = 43, MINUS = 45;
const DIGIT_0 = 48, DIGIT_9 = 57;

// Special answers from readNextItemFromFile when there is no number to use
const END_OF_FILE = "EOF";           // the file has no more lines
const SKIP_LINE = "SKIP";            // the line was not a valid integer

/**
 * Our own "boolean array": one byte per possible value (-1023..1023).
 * A byte of 1 means "this number was seen", 0 means "not seen yet".
 */
class SeenFlags {
  constructor() {
    this.flags = Buffer.alloc(MAX_VALUE - MIN_VALUE + 1);  // all start at 0
    this.count = 0;                  // how many different numbers we stored
  }

  /** Marks a number as seen. If it was already marked, nothing changes. */
  insert(value) {
    const position = value - MIN_VALUE;   // -1023 -> 0, 0 -> 1023, 1023 -> 2046
    if (this.flags[position] === 0) {
      this.flags[position] = 1;
      this.count++;
    }
  }

  /** Returns all seen numbers as text, smallest first, one per line. */
  toSortedText() {
    let text = "";
    // Going from the smallest value to the biggest gives sorted order
    for (let value = MIN_VALUE; value <= MAX_VALUE; value++) {
      if (this.flags[value - MIN_VALUE] === 1) text += value + "\n";
    }
    return text;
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
    const seen = new SeenFlags();
    const stream = UniqueInt.openStream(inputFilePath);

    try {
      // Read line by line until the file ends
      while (true) {
        const item = UniqueInt.readNextItemFromFile(stream);
        if (item === END_OF_FILE) break;     // done reading
        if (item === SKIP_LINE) continue;    // bad line, go to the next one
        seen.insert(item);                   // good number, mark it as seen
      }
    } finally {
      fs.closeSync(stream.fd);               // always close the file
    }

    // Walking the flags from -1023 up gives the numbers sorted, smallest first
    fs.writeFileSync(outputFilePath, seen.toSortedText());
    return seen.count;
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
