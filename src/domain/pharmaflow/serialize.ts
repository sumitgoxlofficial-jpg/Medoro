/** Shape of a value after it crossed the server → client boundary as JSON: BigInt and Date become strings. */
export type Serialized<T> = T extends Date ? string : T extends bigint ? string : T extends (infer U)[] ? Serialized<U>[] : T extends object ? { [K in keyof T]: Serialized<T[K]> } : T;

/** Makes a server payload safe for a client component: BigInt → string, Date → ISO string. */
export function serialize<T>(v: T): Serialized<T> {
  return JSON.parse(JSON.stringify(v, (_, x) => (typeof x === "bigint" ? x.toString() : x))) as Serialized<T>;
}
