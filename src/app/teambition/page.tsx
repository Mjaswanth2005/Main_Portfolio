import type { Metadata } from "next";
import MdxArticlePage from "@/components/mdx/MdxArticlePage";
import { ARTICLES } from "@/data/articles";

export const metadata: Metadata = {
  title: "Teambition",
};

export default function TeambitionPage() {
  return <MdxArticlePage article={ARTICLES.teambition} />;
}
