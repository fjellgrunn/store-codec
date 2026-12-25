/** Storage format 1 for closed, unhydrated Fjell Schema domains. */
import {
  domain,
  identity,
  item,
  key,
  parent,
  snapshot,
  type Domain,
  type Key,
  type Snapshot,
} from "@fjell/schema";

export type { Domain, Key, Snapshot } from "@fjell/schema";
export const MAX_BYTES = 1_048_576;
const encoder = new TextEncoder();

/** A physical record was malformed or did not belong to this address. */
export class InvalidStorage extends Error {
  constructor() {
    super("Invalid Fjell storage record");
    this.name = "InvalidStorage";
  }
}

/** A create found an occupied address. No replacement was attempted. */
export class Duplicate extends Error {
  constructor() {
    super("Duplicate Fjell item");
    this.name = "Duplicate";
  }
}

/** A guarded write did not match the current complete record. */
export class Conflict extends Error {
  constructor() {
    super("Missing or stale Fjell item");
    this.name = "Conflict";
  }
}

export interface Reader {
  get(request: Key): Promise<Snapshot | null>;
}

export interface Store extends Reader {
  create(value: Snapshot): Promise<void>;
  replace(expected: Snapshot, next: Snapshot): Promise<void>;
  remove(expected: Snapshot): Promise<void>;
}

export interface Packet {
  readonly address: string;
  readonly space: string;
  readonly token: string;
  readonly kind: string;
  readonly owner: string;
  readonly body: string;
  readonly item: Snapshot;
}

function requireValid(test: unknown): asserts test {
  if (!test) throw new InvalidStorage();
}

export function label(value: unknown): string {
  requireValid(
    typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(value),
  );
  return value;
}

// Only the scalar profile is accepted. Its property names are ASCII identifiers
// and its numeric values are safe integers. This is not a general JSON codec.
function ordered(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(ordered);
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .sort(([a], [b]) => (a === b ? 0 : a < b ? -1 : 1))
      .map(([k, v]) => [k, ordered(v)]),
  );
}

/** One immutable domain and application-authorized scope per instance. */
export class StoreCodec {
  readonly #model: Domain;
  readonly #space: string;

  constructor(profile: unknown, scope: string) {
    this.#model = domain(profile);
    this.#space = `fjell:s1:${this.#model.name}:${this.#model.version}:${label(scope)}`;
  }

  get space(): string {
    return this.#space;
  }

  address(request: Key): string {
    return this.space + ":" + identity(key(this.#model, request));
  }

  /** Validate the requested relationship before a backend query. */
  group(kind: string, owner: Key | null, limit = 50, offset = 0): string {
    requireValid(
      typeof kind === "string" &&
        Object.hasOwn(this.#model.items, kind) &&
        Number.isSafeInteger(limit) &&
        limit >= 1 &&
        limit <= 1000 &&
        Number.isSafeInteger(offset) &&
        offset >= 0 &&
        offset <= 1_000_000,
    );
    const expected = this.#model.items[kind]!.parents[0];
    if (owner === null) {
      requireValid(expected === undefined);
      return "";
    }
    const actual = key(this.#model, owner);
    requireValid(expected === actual.kt);
    return identity(actual);
  }

  /** Monetary reports require a non-null integer field, in one known unit. */
  checkMetric(kind: string, field: string): void {
    requireValid(
      typeof kind === "string" &&
        typeof field === "string" &&
        Object.hasOwn(this.#model.items, kind),
    );
    const fields = this.#model.items[kind]!.fields;
    const metric = Object.hasOwn(fields, field) && fields[field];
    requireValid(metric && metric.type === "integer" && !metric.nullable);
  }

  /** Validate every relationship when importing an entire closed set. */
  snapshot(rows: unknown): Snapshot[] {
    return snapshot(this.#model, rows);
  }

  pack(value: unknown): Packet {
    const record = item(this.#model, value);
    const token = identity(record.key);
    const owner = parent(record.key);
    const body = JSON.stringify(ordered({ space: this.space, item: record }));
    requireValid(encoder.encode(body).byteLength <= MAX_BYTES);
    return {
      address: this.space + ":" + token,
      space: this.space,
      token,
      kind: record.key.kt,
      owner: owner ? identity(owner) : "",
      item: record,
      body,
    };
  }

  /** Read only bodies written in format 1. The exact round trip rejects duplicate
   * object members, trailing data, foreign scopes and non-canonical numbers. */
  unpack(body: string, expected?: Key): Snapshot {
    requireValid(
      typeof body === "string" &&
        body.length <= MAX_BYTES &&
        encoder.encode(body).byteLength <= MAX_BYTES,
    );
    try {
      const raw: unknown = JSON.parse(body);
      requireValid(typeof raw === "object" && raw !== null && "item" in raw);
      const packet = this.pack(raw.item);
      requireValid(packet.body === body);
      if (expected !== undefined)
        requireValid(packet.address === this.address(expected));
      return packet.item;
    } catch {
      throw new InvalidStorage();
    }
  }
}
