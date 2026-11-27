import { staticIds } from "@/lib/routing/static-params";

import View from "./view";

export const generateStaticParams = () => staticIds("clients");

export default function Page() {
  return <View />;
}
