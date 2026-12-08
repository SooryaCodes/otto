import type { Metadata } from "next";
import { ApiProblem } from "@/components/otto/api-problem";
import { BoardTrust } from "@/components/otto/board-trust";
import { BoardView } from "@/components/otto/board-view";
import { load } from "@/lib/load";
import { orLogin, ownerApi } from "@/lib/session";
import { waitingForOk } from "@/lib/waiting";

export const metadata: Metadata = { title: "Today" };

export default async function BoardPage() {
  const api = await ownerApi("/board");
  const res = await load(() => orLogin("/board", () => Promise.all([api.getBoard(), api.listAgentActions("pending")])));
  if (!res.ok) return <ApiProblem error={res.error} />;
  const [board, drafts] = res.data;
  // Complaints and this month's message cost: their own calls, so the board shows even if they fail.
  const [open, meter, waiting] = await Promise.all([load(() => api.listGrievances("open")), load(() => api.getMessageMeter()), waitingForOk(api)]);
  return (
    <>
      <BoardView board={board} drafts={drafts} waiting={waiting} today={new Date().toISOString()} />
      <BoardTrust open={open.ok ? open.data : null} meter={meter.ok ? meter.data : null} />
    </>
  );
}
