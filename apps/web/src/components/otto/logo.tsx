import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

/** The Otto mark and name. */
export function Logo({ className, href = "/" }: { className?: string; href?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2.5", className)}>
      <Image src="/otto.png" alt="" width={32} height={30} priority className="h-auto w-8" />
      <span className="font-serif text-2xl leading-none">Otto</span>
    </Link>
  );
}
