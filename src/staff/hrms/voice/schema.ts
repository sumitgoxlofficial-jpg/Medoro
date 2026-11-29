import tools from "../../../../voice-engine/schema/tools.json";

// The voice tool contract, shared with the dataset generator and the AI service (voice-engine/schema/tools.json).
export type ToolSpec = { description: string; params: Record<string, { type: "enum" | "date" | "string" | "bool"; values?: string[]; required?: boolean }>; result: string[]; consequential: boolean };
export const TOOLS = tools.tools as unknown as Record<string, ToolSpec>;
export const DATE_SYMBOL = /^(today|tomorrow|day_after_tomorrow|yesterday|(next_)?(mon|tue|wed|thu|fri|sat|sun)|d:([1-9]|[12]\d|3[01]):([1-9]|1[0-2]))$/;
const FORBIDDEN = new Set(["employee_id", "staff_id", "user_id", "emp_no", "sql", "query", "password", "token", "email", "phone"]);

export class VoiceToolError extends Error {}

/** Validates a tool call against the schema: unknown tool/argument, bad enum/date/text, identity or SQL-looking arguments are all refused. */
export function validateCall(name: unknown, args: unknown): { name: string; args: Record<string, string | boolean> } {
  if (typeof name !== "string" || !Object.hasOwn(TOOLS, name)) throw new VoiceToolError("Unknown tool.");
  const spec = TOOLS[name];
  if (typeof args !== "object" || args === null || Array.isArray(args)) throw new VoiceToolError("Bad arguments.");
  const out: Record<string, string | boolean> = {};
  for (const [k, v] of Object.entries(args as Record<string, unknown>)) {
    if (FORBIDDEN.has(k.toLowerCase())) throw new VoiceToolError("Not allowed.");
    const p = spec.params[k];
    if (!p) throw new VoiceToolError(`Unknown argument ${k}.`);
    if (p.type === "enum" && !(typeof v === "string" && p.values?.includes(v))) throw new VoiceToolError(`Bad value for ${k}.`);
    if (p.type === "date" && !(typeof v === "string" && DATE_SYMBOL.test(v))) throw new VoiceToolError(`Bad date for ${k}.`);
    if (p.type === "string" && !(typeof v === "string" && v.length <= 300)) throw new VoiceToolError(`Bad text for ${k}.`);
    if (p.type === "bool" && typeof v !== "boolean") throw new VoiceToolError(`Bad flag for ${k}.`);
    out[k] = v as string | boolean;
  }
  for (const [k, p] of Object.entries(spec.params)) {
    if (p.required && !(k in out) && !(name === "get_my_attendance" && k === "date")) throw new VoiceToolError(`Missing ${k}.`);
  }
  if (name === "get_my_attendance" && out.period === "date" && !out.date) throw new VoiceToolError("Missing date.");
  return { name, args: out };
}
