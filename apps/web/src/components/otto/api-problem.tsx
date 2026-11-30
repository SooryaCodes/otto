import { ApiError } from "@/lib/api";

/** A calm message when the API call fails. Network problems get a setup hint. */
export function ApiProblem({ error, title = "This page could not load" }: { error: unknown; title?: string }) {
  const network = error instanceof ApiError && error.code === "NETWORK";
  const message = error instanceof ApiError ? error.message : "Something went wrong.";
  return (
    <div className="mx-auto w-full max-w-md rounded-xl border bg-card p-6 text-center">
      <p className="font-medium">{title}</p>
      <p className="mt-2 text-sm text-muted-foreground">{message}</p>
      {network ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Start the API, set <code className="num">NEXT_PUBLIC_API_URL</code>, or run the web with{" "}
          <code className="num">OTTO_FAKE_API=1</code> for sample data.
        </p>
      ) : null}
      {error instanceof ApiError ? <p className="num mt-3 text-xs text-muted-foreground">{error.code}</p> : null}
    </div>
  );
}
