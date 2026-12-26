export default function DieCutLoading() {
  return (
    <div className="flex flex-1 min-h-[calc(100vh-56px)] items-center justify-center stage-brick px-6">
      <div className="w-full max-w-[540px] rounded-[12px] border border-hairline bg-brick p-9 space-y-5">
        <div className="h-10 w-44 rounded-[8px] bg-mortar animate-pulse" />
        <div className="h-4 w-72 rounded bg-mortar/80 animate-pulse" />
        <div className="h-24 w-full rounded-[8px] border border-dashed border-mortar-line bg-wall/70 animate-pulse" />
      </div>
    </div>
  );
}
