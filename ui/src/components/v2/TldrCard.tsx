import { buildIssueTldr, type TldrInputs } from "@/lib/issueSummary";

export function TldrCard(inputs: TldrInputs) {
  const tldr = buildIssueTldr(inputs);
  return (
    <section className="rounded-xl border border-border/20 bg-background/20 p-3">
      <header className="mb-1.5 text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground/55">
        TL;DR
      </header>
      <p className="text-[12.5px] leading-snug text-foreground/80">{tldr}</p>
    </section>
  );
}
