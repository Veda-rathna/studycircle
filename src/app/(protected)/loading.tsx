export default function ProtectedLoading() {
  return (
    <div className="space-y-5 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-7 w-44 rounded bg-secondary" />
          <div className="h-4 w-64 rounded bg-secondary/70" />
        </div>
        <div className="h-9 w-36 rounded-md bg-secondary" />
      </div>
      <div className="h-20 rounded-lg bg-card border border-border" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="h-24 rounded-lg bg-card border border-border" />
        <div className="h-24 rounded-lg bg-card border border-border" />
        <div className="h-24 rounded-lg bg-card border border-border" />
        <div className="h-24 rounded-lg bg-card border border-border" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="h-60 rounded-lg bg-card border border-border" />
        <div className="h-60 rounded-lg bg-card border border-border" />
      </div>
    </div>
  );
}
