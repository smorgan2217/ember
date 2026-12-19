import { cookies } from "next/headers";
import { requireUser } from "@/lib/auth";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";
import { AppShell } from "@/components/app-shell/app-shell";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  const title = user.firstName ? `${user.firstName}'s 2027` : "Ember";

  return (
    <AppShell title={title} theme={theme} isAdmin={user.isAdmin}>
      {children}
    </AppShell>
  );
}
