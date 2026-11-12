import os
import sys

PREDEFINED_SYMBOLS = {
    "SP": 0,
    "LCL": 1,
    "ARG": 2,
    "THIS": 3,
    "THAT": 4,
    "SCREEN": 16384,
    "KBD": 24576,
}
for _index in range(16):
    PREDEFINED_SYMBOLS["R" + str(_index)] = _index

MAX_A_VALUE = 32767
FIRST_VARIABLE_ADDRESS = 16

COMP_A0 = {
    "0": "0101010",
    "1": "0111111",
    "-1": "0111010",
    "D": "0001100",
    "A": "0110000",
    "!D": "0001101",
    "!A": "0110001",
    "-D": "0001111",
    "-A": "0110011",
    "D+1": "0011111",
    "A+1": "0110111",
    "D-1": "0001110",
    "A-1": "0110010",
    "D+A": "0000010",
    "D-A": "0010011",
    "A-D": "0000111",
    "D&A": "0000000",
    "D|A": "0010101",
}

COMP_A1 = {
    "M": "1110000",
    "!M": "1110001",
    "-M": "1110011",
    "M+1": "1110111",
    "M-1": "1110010",
    "D+M": "1000010",
    "D-M": "1010011",
    "M-D": "1000111",
    "D&M": "1000000",
    "D|M": "1010101",
}

COMP_ALIASES = {
    "A+D": "D+A",
    "1+D": "D+1",
    "1+A": "A+1",
    "M+D": "D+M",
    "1+M": "M+1",
    "A&D": "D&A",
    "M&D": "D&M",
    "A|D": "D|A",
    "M|D": "D|M",
}

COMP_TABLE = {}
COMP_TABLE.update(COMP_A0)
COMP_TABLE.update(COMP_A1)
for _alias, _canonical in COMP_ALIASES.items():
    COMP_TABLE[_alias] = COMP_TABLE[_canonical]

JUMP_TABLE = {
    "": "000",
    "JGT": "001",
    "JEQ": "010",
    "JGE": "011",
    "JLT": "100",
    "JNE": "101",
    "JLE": "110",
    "JMP": "111",
}

SYMBOL_LETTERS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"
SYMBOL_DIGITS = "0123456789"
SYMBOL_EXTRA = "_.$:"


class AsmError(Exception):
    def __init__(self, line_number, message):
        self.line_number = line_number
        self.message = message
        super().__init__("第 " + str(line_number) + " 行: " + message)


def is_valid_symbol(name):
    if not name:
        return False
    if name[0] not in SYMBOL_LETTERS + SYMBOL_EXTRA:
        return False
    for character in name:
        if character not in SYMBOL_LETTERS + SYMBOL_DIGITS + SYMBOL_EXTRA:
            return False
    return True


def is_number(text):
    if not text:
        return False
    for character in text:
        if character not in SYMBOL_DIGITS:
            return False
    return True


def read_code_lines(path):
    with open(path, "r", encoding="utf-8-sig") as handle:
        raw_lines = handle.readlines()

    code_lines = []
    for line_number, raw_line in enumerate(raw_lines, start=1):
        code = raw_line.split("//", 1)[0]
        code = "".join(code.split())
        if code:
            code_lines.append((line_number, code))
    return code_lines


def encode_dest(dest, line_number):
    bits = {"A": 0, "D": 0, "M": 0}
    for character in dest:
        if character not in bits:
            raise AsmError(line_number, "無效的 dest 欄位 '" + dest + "'")
        if bits[character]:
            raise AsmError(line_number, "無效的 dest 欄位 '" + dest + "'")
        bits[character] = 1
    return str(bits["A"]) + str(bits["D"]) + str(bits["M"])


def encode_c_instruction(code, line_number):
    body = code
    jump = ""

    if ";" in body:
        if body.count(";") != 1:
            raise AsmError(line_number, "無效的指令 '" + code + "'")
        body, jump = body.split(";", 1)
        if jump == "":
            raise AsmError(line_number, "無效的指令 '" + code + "'")

    dest = ""
    if "=" in body:
        if body.count("=") != 1:
            raise AsmError(line_number, "無效的指令 '" + code + "'")
        dest, comp = body.split("=", 1)
        if dest == "":
            raise AsmError(line_number, "無效的指令 '" + code + "'")
    else:
        comp = body

    if comp == "":
        raise AsmError(line_number, "無效的指令 '" + code + "'")

    canonical_comp = COMP_ALIASES.get(comp, comp)
    if canonical_comp not in COMP_TABLE:
        raise AsmError(line_number, "無效的 comp 欄位 '" + comp + "'")
    if jump not in JUMP_TABLE:
        raise AsmError(line_number, "無效的 jump 欄位 '" + jump + "'")

    dest_bits = encode_dest(dest, line_number)
    return "111" + COMP_TABLE[canonical_comp] + dest_bits + JUMP_TABLE[jump]


def assemble(source_path):
    code_lines = read_code_lines(source_path)
    symbols = dict(PREDEFINED_SYMBOLS)

    instructions = []
    rom_address = 0

    for line_number, code in code_lines:
        if code.startswith("("):
            if len(code) < 3 or not code.endswith(")"):
                raise AsmError(line_number, "格式錯誤的標籤 '" + code + "'")
            label = code[1:-1]
            if not is_valid_symbol(label):
                raise AsmError(line_number, "格式錯誤的標籤 '" + code + "'")
            if label in symbols:
                raise AsmError(line_number, "重複定義符號 '" + label + "'")
            symbols[label] = rom_address
        else:
            instructions.append((line_number, code))
            rom_address += 1

    next_variable_address = FIRST_VARIABLE_ADDRESS
    machine_code = []

    for line_number, code in instructions:
        if code.startswith("@"):
            operand = code[1:]
            if operand == "":
                raise AsmError(line_number, "空的 A 指令")

            if is_number(operand):
                value = int(operand)
            else:
                if not is_valid_symbol(operand):
                    raise AsmError(
                        line_number, "無效的 A 指令 '" + code + "'"
                    )
                if operand not in symbols:
                    if next_variable_address > MAX_A_VALUE:
                        raise AsmError(
                            line_number, "位址超出 15-bit 範圍"
                        )
                    symbols[operand] = next_variable_address
                    next_variable_address += 1
                value = symbols[operand]

            if value > MAX_A_VALUE:
                raise AsmError(line_number, "位址超出 15-bit 範圍")
            machine_code.append(format(value, "016b"))
        else:
            machine_code.append(encode_c_instruction(code, line_number))

    return machine_code


def main():
    if len(sys.argv) != 2 or not sys.argv[1].endswith(".asm"):
        print("用法: python3 assembler.py Prog.asm")
        sys.exit(1)

    source_path = sys.argv[1]
    destination_path = os.path.splitext(source_path)[0] + ".hack"

    try:
        machine_code = assemble(source_path)
        with open(destination_path, "w", encoding="ascii", newline="\n") as handle:
            for word in machine_code:
                handle.write(word + "\n")
    except AsmError as error:
        print("錯誤: " + str(error), file=sys.stderr)
        sys.exit(1)
    except (OSError, UnicodeDecodeError) as error:
        print("錯誤: " + str(error), file=sys.stderr)
        sys.exit(1)

    print("完成: " + destination_path + " (" + str(len(machine_code)) + " 條指令)")


if __name__ == "__main__":
    main()
