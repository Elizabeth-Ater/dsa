# Data Structures and Algorithms

Coursework for the Data Structures and Algorithms assignments in Enterprise Web Development.

## Programming Assignment 1: Unique Integers

### Task
Read a list of integers from an input file (one per line) and write an output file
containing each unique integer once, sorted in increasing order.

### Rules handled
- Spaces and tabs around a number are ignored
- Blank lines are skipped
- Lines with two integers are skipped
- Lines with non-integer input (letters, symbols, decimals) are skipped
- No built-in sort, filter, Set or similar helpers are used

### Approach
Integers range from -1023 to 1023, so the program keeps a boolean array of 2,047
slots. Each integer read marks its slot as seen. Scanning the array from lowest
to highest gives the unique integers already in sorted order.

### Folder structure
- `hw01/code/src/`: source code (`UniqueInt.js`)
- `hw01/sample_inputs/`: input files
- `hw01/sample_results/`: output files produced by the program

### How to run
Requires Node.js. From the repository root:

    node hw01/code/src/UniqueInt.js

The program prints the run time and memory used for each input file.
