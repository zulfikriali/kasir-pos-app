import { Nav } from "@/components/Nav";
import { requireSession } from "@/lib/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  return (
    <>
      <Nav session={session} />
      <main className="mx-auto max-w-7xl p-4 print:max-w-none print:p-0">{children}</main>
    </>
  );
}
