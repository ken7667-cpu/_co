// Add.asm
// Computes R0 = 2 + 3  (R0 refers to RAM[0])

// Load the constant 2 into D
@2
D=A

// Add the constant 3
@3
D=D+A

// Store the result in RAM[0]
@0
M=D
