import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { ArticleFooter } from "@/components/mdx/ArticleFooter";

export const metadata: Metadata = {
  title: "TikTok (2022–2026)",
};

export default async function Protected2026Page() {
  const store = await cookies();
  const unlocked = store.get("portfolio_unlock_2026")?.value === "1";

  if (!unlocked) {
    redirect("/unlock/2026?return=%2F2026");
  }

  return (
    <article
      data-mdx-article="true"
      className="mx-auto px-6 py-18 lg:py-24 w-full max-w-[880px] text-l1"
    >
      <div className="space-y-4">
        <h1 className="font-bold text-2xl lg:text-3xl leading-tight tracking-tight text-l1">
          TikTok (2022–2026)
        </h1>
        <p className="text-sm lg:text-base text-l2 leading-relaxed">
          Protected case study unlocked via local configurable passcode stub (
          <code className="rounded bg-[rgba(var(--label-d),0.08)] px-1.5 py-0.5 font-mono text-[0.9em] text-l1">
            PORTFOLIO_PASSCODE
          </code>
          , default <code className="rounded bg-[rgba(var(--label-d),0.08)] px-1.5 py-0.5 font-mono text-[0.9em] text-l1">2026</code>
          ). Long-press the company name on the homepage to lock it again.
        </p>
        <p className="text-sm lg:text-base text-l1 leading-relaxed">
          Leading Design Engineering and AI workflow exploration across
          large-scale creator &amp; internal engineering systems.
        </p>
        <ArticleFooter updated="2026-05-31" />
      </div>
    </article>
  );
}
