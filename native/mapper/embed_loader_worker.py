"""Extract a single relocation-free COFF code section; never include linked imports."""

import pathlib
import struct
import sys

object_path, header_path = map(pathlib.Path, sys.argv[1:])
object_bytes = object_path.read_bytes()
machine, section_count, _, symbol_table_offset, symbol_count, optional_header_size, _ = (
    struct.unpack_from("<HHIIIHH", object_bytes)
)
assert machine == 0x8664 and optional_header_size == 0, "Expected x64 COFF object"
code_sections = []
for section_index in range(section_count):
    cursor = 20 + section_index * 40
    name = object_bytes[cursor : cursor + 8].rstrip(b"\0")
    raw_data_size, raw_data_offset = struct.unpack_from("<II", object_bytes, cursor + 16)
    relocation_count = struct.unpack_from("<H", object_bytes, cursor + 32)[0]
    if (name == b".text" or name.startswith(b".text$")) and raw_data_size:
        assert relocation_count == 0, "Worker code must not reference external data/functions"
        assert raw_data_offset + raw_data_size <= len(object_bytes)
        code_sections.append(object_bytes[raw_data_offset : raw_data_offset + raw_data_size])
        code_section_index = section_index + 1
assert len(code_sections) == 1 and len(code_sections[0]) < 16384, "Expected one small code section"
string_table_offset = symbol_table_offset + symbol_count * 18
cursor = 0
entry_found = False
while cursor < symbol_count:
    raw_name, symbol_value, symbol_section_index, _, _, auxiliary_symbol_count = struct.unpack_from(
        "<8sIhHBB", object_bytes, symbol_table_offset + cursor * 18
    )
    if raw_name[:4] == bytes(4):
        name_start = string_table_offset + struct.unpack_from("<I", raw_name, 4)[0]
        name_end = object_bytes.index(b"\0", name_start)
        name = object_bytes[name_start:name_end]
    else:
        name = raw_name.rstrip(b"\0")
    if name == b"loader_list_worker":
        assert (
            symbol_section_index == code_section_index and symbol_value == 0
        ), "Worker entry must start the extracted code"
        entry_found = True
    cursor += 1 + auxiliary_symbol_count
assert entry_found, "Missing loader-list worker entry"
header_text = "/* Generated from loader_list_worker.c; relocation-free x64 code. */\nstatic const unsigned char loader_list_worker_bytes[]={\n"
for cursor in range(0, len(code_sections[0]), 16):
    header_text += (
        "    " + ",".join(f"0x{x:02x}" for x in code_sections[0][cursor : cursor + 16]) + ",\n"
    )
header_text += "};\n"
if not header_path.exists() or header_path.read_text() != header_text:
    header_path.write_text(header_text)
