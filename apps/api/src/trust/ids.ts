import { customAlphabet } from 'nanoid';

const make = customAlphabet('0123456789abcdefghijklmnopqrstuvwxyz', 16);

/** Readable ids for the trust tables: ack_... (privacy_acks), grv_... (grievances). */
export function trustId(prefix: 'ack' | 'grv'): string {
  return `${prefix}_${make()}`;
}
