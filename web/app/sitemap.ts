import type { MetadataRoute } from "next";
import { POR_SLUG } from "@/lib/bairro";
import { SITE } from "@/lib/meta";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/onde-morar", "/comparar", "/transito", "/seguranca", ...[...POR_SLUG.keys()].map((s) => `/bairro/${s}`)].map((c) => ({ url: SITE + c }));
}
