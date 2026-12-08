"use client";
import { opAckTargets } from "../../actions";
import { Msg, btnCls, useAction } from "../../ui";

export function AckButton({ month }: { month: string }) {
  const a = useAction();
  return <div className="flex items-center gap-3 flex-wrap"><button className={btnCls} disabled={a.busy} onClick={() => a.run(() => opAckTargets(month))}>Acknowledge these targets</button><Msg msg={a.msg} /></div>;
}
