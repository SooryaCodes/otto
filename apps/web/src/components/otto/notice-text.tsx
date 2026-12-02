import { cn } from "@/lib/utils";

type Piece = { kind: "p"; text: string } | { kind: "ul"; items: string[] };

/** Splits the notice's lines into blocks ("" between them), and each block into paragraphs and lists. */
function blocksOf(lines: string[]): Piece[][] {
  const blocks: Piece[][] = [[]];
  for (const line of lines) {
    const block = blocks[blocks.length - 1]!;
    if (line === "") {
      if (block.length) blocks.push([]);
      continue;
    }
    if (line.startsWith("- ")) {
      const last = block[block.length - 1];
      if (last?.kind === "ul") last.items.push(line.slice(2));
      else block.push({ kind: "ul", items: [line.slice(2)] });
    } else {
      block.push({ kind: "p", text: line });
    }
  }
  return blocks.filter((b) => b.length > 0);
}

/**
 * The privacy notice exactly as the API sends it: line 0 is the title, a blank line separates
 * blocks, "- " starts a list item (shown without the dash), every other line is a paragraph.
 * Nothing is reworded here, so the words a person reads are the words that were hashed.
 * The last block (draft, translation and version notes) is set smaller.
 */
export function NoticeText({
  lines,
  lang,
  titleAs: Title = "h2",
  className,
}: {
  lines: string[];
  lang: string;
  titleAs?: "h1" | "h2";
  className?: string;
}) {
  const [title = "", ...rest] = lines;
  const blocks = blocksOf(rest);
  return (
    <div lang={lang} className={cn("space-y-6 text-[17px] leading-relaxed", className)}>
      <Title className={Title === "h1" ? "title" : "font-serif text-[26px] leading-tight"}>{title}</Title>
      {blocks.map((block, b) => {
        const notes = b === blocks.length - 1 && blocks.length > 1;
        return (
          <div key={b} className={cn("space-y-3", notes && "text-sm text-ink-2")}>
            {block.map((piece, i) =>
              piece.kind === "p" ? (
                // A line right before a list is that list's heading.
                <p key={i} className={cn(block[i + 1]?.kind === "ul" && "font-semibold")}>
                  {piece.text}
                </p>
              ) : (
                <ul key={i} className="space-y-2.5">
                  {piece.items.map((item, j) => (
                    <li key={j} className="flex gap-3">
                      <span aria-hidden className="mt-[0.7em] size-1.5 shrink-0 rounded-full bg-ink-3" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              ),
            )}
          </div>
        );
      })}
    </div>
  );
}
