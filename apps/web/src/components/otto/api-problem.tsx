import { ApiError } from "@/lib/api";

/** A calm message when the API call fails. Network problems get a setup hint. */
export function ApiProblem({ error, title = "This page could not load" }: { error: unknown; title?: string }) {
  const network = error instanceof ApiError && error.code === "NETWORK";
  const message = error instanceof ApiError ? error.message : "Something went wrong.";
  return (
    <div className="mx-auto w-full max-w-md rounded-[20px] bg-surface p-6 text-center">
      <p className="text-lg font-semibold">{title}</p>
      <p className="mt-2 text-ink-2">{message}</p>
      {network ? (
        <p className="mt-3 text-sm text-ink-2">Start the API, set NEXT_PUBLIC_API_URL, or run the web with OTTO_FAKE_API=1 for sample data.</p>
      ) : null}
      {error instanceof ApiError ? <p className="mt-3 text-sm text-ink-3">{error.code}</p> : null}
    </div>
  );
}
