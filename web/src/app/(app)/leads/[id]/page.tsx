import { staticIds } from "@/lib/routing/static-params";

import View from "./view";

export const generateStaticParams = () => staticIds("leads");

export default function Page() {
  return <View />;
}
