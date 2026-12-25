/** Storage format 1 for closed, unhydrated Fjell Schema domains. */
import { type Key, type Snapshot } from "@fjell/schema";
export type { Domain, Key, Snapshot } from "@fjell/schema";
export declare const MAX_BYTES = 1048576;
/** A physical record was malformed or did not belong to this address. */
export declare class InvalidStorage extends Error {
    constructor();
}
/** A create found an occupied address. No replacement was attempted. */
export declare class Duplicate extends Error {
    constructor();
}
/** A guarded write did not match the current complete record. */
export declare class Conflict extends Error {
    constructor();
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
export declare function label(value: unknown): string;
/** One immutable domain and application-authorized scope per instance. */
export declare class StoreCodec {
    #private;
    constructor(profile: unknown, scope: string);
    get space(): string;
    address(request: Key): string;
    /** Validate the requested relationship before a backend query. */
    group(kind: string, owner: Key | null, limit?: number, offset?: number): string;
    /** Monetary reports require a non-null integer field, in one known unit. */
    checkMetric(kind: string, field: string): void;
    /** Validate every relationship when importing an entire closed set. */
    snapshot(rows: unknown): Snapshot[];
    pack(value: unknown): Packet;
    /** Read only bodies written in format 1. The exact round trip rejects duplicate
     * object members, trailing data, foreign scopes and non-canonical numbers. */
    unpack(body: string, expected?: Key): Snapshot;
}
