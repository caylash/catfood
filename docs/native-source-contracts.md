# Native source contracts

These notes describe the current public declarations and implementation. They are a source review, not evidence of runtime correctness or Windows compatibility.

## Ownership

The caller owns the process handle, input image storage, session-key storage, and output-address storage. The mapping functions do not close the caller's process handle or free the caller's image buffer.

The image parameter is writable. Mapping modifies that buffer in place, including on paths that later fail. The API does not promise to restore its original contents. Validation reads the supplied buffer without transferring ownership.

The output address is not an ownership handle for an allocation in the calling process. The current API has no public physical-unmap operation. A failed mapping can leave target resources resident, as already described in the mapper README. Invalid-argument exits do not promise to clear a pre-existing output value.

## Concurrency and error state

Mapping bookkeeping and the stored error value use process-wide mutable state. The interface is not documented or implemented as a reentrant, thread-safe API. Concurrent operations and concurrent error reads are unsupported.

`catfood_mapper_error()` returns the stored mapper diagnostic. A new public mapping attempt clears that value before checking its arguments; later handling records an available error. The validation function and error accessor do not reset it. This value is separate from the calling thread's Windows last-error value and has no thread-local lifetime guarantee.

## Return values and validation

The mapping functions return nonzero for their success path and zero for failure. The output address and stored diagnostic are separate observations; neither is a complete resource-lifetime record.

`catfood_validate()` reports whether the image passes the implemented PE structural checks. It does not execute the image, establish that the image is trustworthy, or certify that all subsequent operations will succeed.

Numeric diagnostics are implementation details. Their values are not a documented stable enumeration, and a full diagnostic inventory remains outstanding.

## Platform assumptions

The source targets 64-bit Windows, with MSVC-specific build steps. Its private Windows layout assumptions are implementation details, not compatibility guarantees for every Windows release. No new platform or runtime validation was performed as part of this cleanup.
