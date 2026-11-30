"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";

type FormAction = (form: FormData) => void | Promise<void>;

/** Approve (primary), Edit and Reject for one draft. Edit and Reject open their form under the buttons. */
export function DraftActions({ id, body, approve, reject }: { id: string; body: string; approve: FormAction; reject: FormAction }) {
  const [panel, setPanel] = useState<"edit" | "reject" | null>(null);
  const toggle = (p: "edit" | "reject") => setPanel((cur) => (cur === p ? null : p));
  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <form action={approve}>
          <Button type="submit">Approve</Button>
        </form>
        <Button type="button" variant="secondary" aria-expanded={panel === "edit"} onClick={() => toggle("edit")}>
          Edit
        </Button>
        <Button type="button" variant="ghost" aria-expanded={panel === "reject"} onClick={() => toggle("reject")} className="text-ink-2">
          Reject
        </Button>
      </div>
      {panel === "edit" ? (
        <form action={approve} className="mt-5 max-w-2xl space-y-3">
          <label htmlFor={`edit-${id}`} className="block text-sm font-medium">
            Change the text, then approve
          </label>
          <Textarea id={`edit-${id}`} name="editedText" defaultValue={body} rows={5} autoFocus />
          <Button type="submit">Approve edited text</Button>
        </form>
      ) : null}
      {panel === "reject" ? (
        <form action={reject} className="mt-5 max-w-2xl space-y-3">
          <label htmlFor={`reason-${id}`} className="block text-sm font-medium">
            Why? <span className="font-normal text-ink-2">Optional, it helps Otto AI.</span>
          </label>
          <Input id={`reason-${id}`} name="reason" autoFocus />
          <Button type="submit" variant="destructive">
            Reject draft
          </Button>
        </form>
      ) : null}
    </div>
  );
}
