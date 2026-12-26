export default function SheetLoading() {
  return (
    <div className="flex flex-1 min-h-[calc(100vh-56px)] items-center justify-center stage-brick px-6">
      <div className="w-full max-w-[540px] rounded-[12px] border border-hairline bg-brick p-9 space-y-5">
        <div className="h-10 w-40 rounded-[8px] bg-mortar animate-pulse" />
        <div className="h-4 w-64 rounded bg-mortar/80 animate-pulse" />
        <div className="grid grid-cols-3 gap-2 rounded-[8px] border border-hairline bg-wall/70 p-2.5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-9 rounded-[4px] bg-mortar/70 animate-pulse"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
