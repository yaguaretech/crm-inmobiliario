import { staticIds } from "@/lib/routing/static-params";

import View from "./view";

export const generateStaticParams = () => staticIds("units");

export default function Page() {
  return <View />;
}
