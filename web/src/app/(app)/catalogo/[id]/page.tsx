import { staticIds } from "@/lib/routing/static-params";

import View from "./view";

export const generateStaticParams = () => staticIds("developments");

export default function Page() {
  return <View />;
}
