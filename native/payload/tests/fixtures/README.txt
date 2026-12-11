network-test-key.pem and network-test-cert.pem are public, test-only TLS fixtures.
They are used by a loopback server to verify rejection of untrusted certificates.
They are not application credentials and must never be used by a public service.

drawing-test.png/.jpg/.bmp are generated 2x2 color samples used to exercise image
decoding, alpha and owned image cleanup. They contain no external artwork.
