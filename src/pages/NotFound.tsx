import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";

export default function NotFoundPage() {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">404</h1>
        <p className="text-sm text-muted-foreground">This page doesn’t exist.</p>
      </div>

      <div className="rounded-xl border bg-card p-6 text-card-foreground shadow-sm">
        <Button asChild>
          <Link to="/">Go back to Dashboard</Link>
        </Button>
      </div>
    </div>
  )
}

