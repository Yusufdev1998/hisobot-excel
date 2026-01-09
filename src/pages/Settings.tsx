export default function SettingsPage() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">Project settings and preferences (placeholder).</p>
      </div>

      <div className="rounded-xl border bg-card p-6 text-card-foreground shadow-sm">
        <p className="text-sm text-muted-foreground">
          If you tell me what “dashboard” should include (users, reports, export, etc.), I’ll flesh this out.
        </p>
      </div>
    </div>
  )
}

