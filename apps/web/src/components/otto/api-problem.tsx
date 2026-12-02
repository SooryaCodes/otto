import { ApiError } from "@/lib/api";

/**
 * A calm message when a page's data could not load. People see plain words; the technical detail
 * (the code, the address that failed) goes to the server log for whoever runs Otto.
 */
export function ApiProblem({ error, title = "This page could not load" }: { error: unknown; title?: string }) {
  const network = error instanceof ApiError && error.code === "NETWORK";
  console.error("[otto] page data failed", error instanceof ApiError ? { status: error.status, code: error.code, message: error.message } : error);
  const message = network
    ? "Otto cannot be reached right now. Check the internet and try again in a minute."
    : error instanceof ApiError && error.status < 500 && error.message
      ? error.message
      : "Something went wrong on our side. Try again in a minute.";
  return (
    <div className="mx-auto w-full max-w-md rounded-[20px] bg-surface p-6 text-center">
      <p className="text-lg font-semibold">{title}</p>
      <p className="mt-2 text-ink-2">{message}</p>
    </div>
  );
}
