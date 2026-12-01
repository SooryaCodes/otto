import { customAlphabet } from 'nanoid';

const make = customAlphabet('0123456789abcdefghijklmnopqrstuvwxyz', 16);

export type IdPrefix = 'ws' | 'usr' | 'pty' | 'ord' | 'oln' | 'lot' | 'wgh' | 'cnf' | 'dsp' | 'act' | 'doc' | 'pay' | 'cns' | 'msg' | 'ai' | 'stl' | 'mny' | 'num' | 'awy' | 'hmt';

/** Readable ids: lot_3f9k2m..., wgh_8a1c... */
export function newId(prefix: IdPrefix): string {
  return `${prefix}_${make()}`;
}
