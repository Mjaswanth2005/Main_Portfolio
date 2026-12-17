import type { Metadata } from "next";
import MdxArticlePage from "@/components/mdx/MdxArticlePage";
import { ARTICLES } from "@/data/articles";

export const metadata: Metadata = {
  title: "aDrive 阿里云盘",
};

export default function AdrivePage() {
  return <MdxArticlePage article={ARTICLES.adrive} />;
}
