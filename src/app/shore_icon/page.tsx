import type { Metadata } from "next";
import MdxArticlePage from "@/components/mdx/MdxArticlePage";
import { ARTICLES } from "@/data/articles";

export const metadata: Metadata = {
  title: "Shore Icon",
};

export default function ShoreIconPage() {
  return <MdxArticlePage article={ARTICLES.shore_icon} />;
}
