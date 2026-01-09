import { LayoutDashboard, Settings } from "lucide-react";
import { NavLink, Outlet } from "react-router-dom";

import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";

function NavItem({
  to,
  label,
  icon
}: {
  to: string;
  label: string;
  icon: React.ReactNode;
}) {
  return (
    <NavLink
      to={to}
      end
      className={({ isActive }) =>
        cn(
          "flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors",
          "text-muted-foreground hover:text-foreground hover:bg-accent",
          isActive && "bg-accent text-foreground"
        )
      }
    >
      <span className="text-muted-foreground">{icon}</span>
      <span>{label}</span>
    </NavLink>
  );
}

export default function DashboardLayout() {
  return (
    <div className="min-h-screen bg-background">
      <div className="grid md:grid-cols-[260px_1fr]">
        <aside className="hidden md:flex md:h-screen md:flex-col md:border-r md:bg-sidebar md:text-sidebar-foreground">
          <div className="flex items-center justify-between gap-3 px-4 py-4">
            <div className="flex items-center gap-2">
              <div className="h-3 w-3 rounded-full bg-gradient-to-br from-violet-500 to-emerald-400" />
              <div className="leading-tight">
                <div className="font-semibold">Hisobot</div>
                <div className="text-xs text-muted-foreground">Dashboard</div>
              </div>
            </div>
            <Badge variant="secondary">CSV</Badge>
          </div>

          <Separator />

          <nav className="flex flex-col gap-1 p-3">
            <NavItem to="/" label="Dashboard" icon={<LayoutDashboard className="h-4 w-4" />} />
            <NavItem to="/settings" label="Settings" icon={<Settings className="h-4 w-4" />} />
          </nav>
        </aside>

        <div className="min-w-0">
          <header className="sticky top-0 z-10 border-b bg-background/80 backdrop-blur">
            <div className="flex h-14 items-center gap-3 px-4 md:px-6">
              <div className="flex items-center gap-2 md:hidden">
                <div className="h-2.5 w-2.5 rounded-full bg-gradient-to-br from-violet-500 to-emerald-400" />
                <span className="text-sm font-semibold">Hisobot</span>
              </div>

              <nav className="hidden items-center gap-2 md:flex">
                <Badge variant="secondary">CSV Tools</Badge>
                <span className="text-sm text-muted-foreground">Upload once, preview below</span>
              </nav>

              <div className="ml-auto flex items-center gap-2">
                <NavLink
                  to="/"
                  className={({ isActive }) =>
                    cn(
                      "md:hidden text-sm px-2 py-1 rounded-md",
                      isActive ? "bg-accent" : "text-muted-foreground hover:text-foreground"
                    )
                  }
                  end
                >
                  Dashboard
                </NavLink>
                <NavLink
                  to="/settings"
                  className={({ isActive }) =>
                    cn(
                      "md:hidden text-sm px-2 py-1 rounded-md",
                      isActive ? "bg-accent" : "text-muted-foreground hover:text-foreground"
                    )
                  }
                  end
                >
                  Settings
                </NavLink>
              </div>
            </div>
          </header>

          <main className="px-4 py-6 md:px-6">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}

