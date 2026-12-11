"""Test-only interoperability vectors from independently installed Python codecs."""
import base64
import hashlib
import json
import sys

import lz4.frame as lz4
import zstandard as zstd

def b64(value):
    return base64.b64encode(value).decode("ascii")

request = json.load(sys.stdin)
if request["action"] == "decode":
    rows = []
    for record in request["frames"]:
        frame = base64.b64decode(record["frame"])
        data = lz4.decompress(frame) if record["algorithm"] == "lz4" else zstd.ZstdDecompressor().decompress(frame)
        rows.append({"size": len(data), "sha256": hashlib.sha256(data).hexdigest()})
    print(json.dumps(rows))
else:
    samples = [b"", b"a", b"binary\0\r\n\xff", bytes(range(256)), b"stone,glass,\0" * 3000,
               b"".join(hashlib.sha256(str(i).encode()).digest() for i in range(256))]
    vectors = []
    for algorithm in ["lz4", "zstd"]:
        for data in samples:
            frame = (lz4.compress(data, block_size=lz4.BLOCKSIZE_MAX64KB, content_checksum=True, block_checksum=True)
                     if algorithm == "lz4" else zstd.ZstdCompressor(write_checksum=True).compress(data))
            vectors.append({"algorithm": algorithm, "data": b64(data), "frame": b64(frame)})
    data = b"unknown content length\0" * 1000
    for linked in [True, False]:
        vectors.append({"algorithm": "lz4", "data": b64(data), "frame": b64(lz4.compress(data, store_size=False, block_linked=linked, block_size=lz4.BLOCKSIZE_MAX64KB))})
    parameters = zstd.ZstdCompressionParameters.from_level(3, window_log=20, write_content_size=0, write_checksum=1)
    vectors.append({"algorithm": "zstd", "data": b64(data), "frame": b64(zstd.ZstdCompressor(compression_params=parameters).compress(data))})
    oversized = b"x" * (1048576 + 1)
    bad = []
    for known in [True, False]:
        bad.append({"algorithm": "lz4", "frame": b64(lz4.compress(oversized, store_size=known, block_size=lz4.BLOCKSIZE_MAX64KB))})
        params = zstd.ZstdCompressionParameters.from_level(3, window_log=20, write_content_size=int(known))
        bad.append({"algorithm": "zstd", "frame": b64(zstd.ZstdCompressor(compression_params=params).compress(oversized))})
    compressor = lz4.LZ4FrameCompressor(block_size=lz4.BLOCKSIZE_MAX4MB, auto_flush=True)
    bad.append({"algorithm": "lz4", "frame": b64(compressor.begin() + compressor.compress(b"large block") + compressor.flush())})
    params = zstd.ZstdCompressionParameters.from_level(3, window_log=24, write_content_size=0)
    compressor = zstd.ZstdCompressor(compression_params=params).compressobj()
    bad.append({"algorithm": "zstd", "frame": b64(compressor.compress(b"large window") + compressor.flush())})
    dictionary = zstd.train_dictionary(256, [b"catfood sample %d stone glass planks" % i for i in range(100)])
    bad.append({"algorithm": "zstd", "frame": b64(zstd.ZstdCompressor(dict_data=dictionary).compress(b"catfood sample 42 stone glass planks"))})
    print(json.dumps({"vectors": vectors, "bad": bad}))
