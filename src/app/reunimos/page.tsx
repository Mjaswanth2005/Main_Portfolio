import type { Metadata } from "next";
import MdxArticlePage from "@/components/mdx/MdxArticlePage";
import { ARTICLES } from "@/data/articles";

export const metadata: Metadata = {
  title: "Reunimos™",
};

export default function ReunimosPage() {
  return <MdxArticlePage article={ARTICLES.reunimos} />;
}
