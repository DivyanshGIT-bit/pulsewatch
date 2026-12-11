export default function App() {
  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
      <div className="max-w-lg w-full rounded-xl border border-slate-800 bg-slate-900/70 p-8 shadow-lg">
        <div className="flex items-center gap-3 mb-3">
          <span className="h-3 w-3 rounded-full bg-emerald-400 animate-pulse" />
          <h1 className="text-2xl font-semibold tracking-tight">PulseWatch</h1>
        </div>
        <p className="text-slate-400 text-sm">
          API &amp; Webhook Observability and Incident Triage Dashboard skeleton initialized.
        </p>
      </div>
    </main>
  );
}
