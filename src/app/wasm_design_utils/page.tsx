import type { Metadata } from "next";
import MdxArticlePage from "@/components/mdx/MdxArticlePage";
import { ARTICLES } from "@/data/articles";

export const metadata: Metadata = {
  title: "Wasm design utils",
};

export default function WasmDesignUtilsPage() {
  return <MdxArticlePage article={ARTICLES.wasm_design_utils} />;
}
