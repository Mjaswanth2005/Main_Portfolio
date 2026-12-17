import type { Metadata } from "next";
import MdxArticlePage from "@/components/mdx/MdxArticlePage";
import { ARTICLES } from "@/data/articles";

export const metadata: Metadata = {
  title: "Inspire Mono",
};

export default function InspireMonoPage() {
  return <MdxArticlePage article={ARTICLES.inspire_mono} />;
}
