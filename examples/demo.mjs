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
