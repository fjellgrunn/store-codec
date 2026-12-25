[![Fjell · TypeScript · Store Codec](docs/cover.jpg)](https://getfjell.com/)

# Fjell Store Codec for TypeScript

**Can another runtime read precisely the record I wrote?** Two teams can use registration zero in the same season. Store Codec keeps the ID type, both parents and the authorized scope in the address, and checks that the body still belongs there.

[Runnable example](examples/demo.mjs) · [Agent instructions](AGENTS.md) · [Playbooks](docs/playbooks.md) · [Fjell field guide](https://getfjell.com/)

## Run the example

This is a v0.1.0 source project. Start in a clean checkout with Node.js 22.14+ or 24.
The included account and season fixtures run locally. No service or database is required.

```sh
npm ci && npm run example
```

The example returns five rows and reads −1250 minor units from entry zero in statement 2026-11, account acct-7.

```js
import { readFileSync } from "node:fs";
import { StoreCodec } from "@fjell/store-codec";

const read = (name) =>
  JSON.parse(
    readFileSync(new URL(`../fixtures/${name}.json`, import.meta.url)),
  );
const codec = new StoreCodec(read("ledger"), "demo");
const rows = codec.snapshot(read("ledger-items"));
const { token, body, space } = codec.pack(rows[2]);
const entry = codec.unpack(body, rows[2].key);
console.log(
  JSON.stringify({
    space,
    rows: rows.length,
    token,
    amountMinor: entry.amountMinor,
  }),
);
```

## When to use it

Choose this codec when two storage engines or runtimes must agree on a physical address or compare a complete value byte for byte. Use `pack` for one Item. Use `snapshot` before a whole import to catch duplicate identities, missing parents and dangling references.

For an ordinary local table, a primary key and a database constraint may suffice. For projections, use Fjell Schema. For arbitrary JSON, hydrated graphs, fractional numbers or transparent migration of legacy layouts, choose a different format.

## Format 1

| Property | Contract |
| --- | --- |
| Space | `fjell:s1:<domain>:<version>:<scope>`, case-sensitive. The application assigns a scope of 1–64 ASCII letters, digits, `_` or `-` starting with a letter or digit. |
| Token | Compact JSON array of kind, typed ID and each `[kind, location ID]` pair from nearest parent to root. |
| Address | Space, a colon, then the entire token. Treat as opaque. Never split on colons inside IDs. |
| Owner | Token of the immediate parent with all its own locations, or an empty string for a primary Item. |
| Body | UTF-8 JSON with exactly `item` and `space`. Keys sorted by ASCII, no whitespace, shortest decimal safe integers, no unnecessary escapes, at most 1,048,576 bytes. |
| Read | Give `unpack` the body and the requested key. The codec validates the Item and requires the canonical bytes and address to agree. |

For example, `["entry",0,["statement","2026-11"],["account","acct-7"]]`
identifies one entry. The merchant reference can change without moving the entry.
An account ID of `"0"` remains a string. Optional deletion times and references
are preserved. See [the shared wire vectors](fixtures/wire.json) for exact bytes.

Use a distinct domain name or increment the domain version when the contract
changes. Two unrelated profiles with the same name, version and scope would
share storage. The envelope is neither encrypted nor authenticated. Validate
permissions before constructing a codec. Apply size limits before parsing a
transport, and use a backend with appropriate access controls. The codec
checks a single record's shape without fetching its parents or references.

`group` checks a page of 1–1000 direct children at offset 0–1,000,000.
The metric check accepts only required integer fields. The application still
decides whether summing a field makes sense and enforces common units.

## Verify a change

```sh
npm ci && npm test && npm run example && npm pack --dry-run
```

Use the pinned revisions in this repository. See the [playbooks](docs/playbooks.md)
for failure cases and the [Apache 2.0 license](LICENSE) for terms.
