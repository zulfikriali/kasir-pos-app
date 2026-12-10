import { requireAdmin } from "@/lib/auth";
import { UjiPrinter } from "./uji";

export const dynamic = "force-dynamic";

export default async function UjiPrinterPage() {
  await requireAdmin();
  return <UjiPrinter />;
}
