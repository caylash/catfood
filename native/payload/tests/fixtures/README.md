# Network TLS fixtures

`network-test-key.pem` and `network-test-cert.pem` are intentionally public test material. The disposable HTTPS server in `../network-checks.cjs` loads them and binds to `127.0.0.1` on an automatically assigned port.

The reviewed key file has SHA-256:

```text
57e4b056fae2044dde2cdf1e7ee778ea3f70cf1e76a1dc7ddb723f0c320ebc7b
```

The root Gitleaks configuration exempts the private-key rule for this exact fixture path. A replacement requires review of the fixture identity and its exception. Other private-key paths remain covered by the default rules.
