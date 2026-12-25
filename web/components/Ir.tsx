import Link from "next/link";
import type { ComponentProps } from "react";

/** Link entre páginas do site. Sem pré-carga: cada página leva os próprios dados (o trânsito tem mais de 300 KB)
    e baixá-los sem ninguém pedir pesaria no celular. */
export function Ir(props: ComponentProps<typeof Link>) {
  return <Link prefetch={false} {...props} />;
}
