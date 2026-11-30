import type { Metadata } from "next";
import { ApiProblem } from "@/components/otto/api-problem";
import { BoardView } from "@/components/otto/board-view";
import { load } from "@/lib/load";
import { orLogin, ownerApi } from "@/lib/session";

export const metadata: Metadata = { title: "Board" };

export default async function BoardPage() {
  const api = await ownerApi("/board");
  const res = await load(() =>
    orLogin("/board", async () => {
      const board = await api.getBoard();
      return { board, lots: board.lots ?? (await api.listLots({ status: "open" })) };
    }),
  );
  if (!res.ok) return <ApiProblem error={res.error} />;
  return <BoardView board={res.data.board} lots={res.data.lots} today={new Date().toISOString()} />;
}
