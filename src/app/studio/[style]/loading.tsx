export default function StudioLoading() {
  return (
    <div className="slap-dark-surface relative flex flex-1 min-h-[calc(100vh-56px)] items-center justify-center stage-spray overflow-hidden">
      {/* Top-left dock skeleton */}
      <div className="fixed top-18 left-4 sm:left-6 z-20 flex items-center gap-2">
        <div className="h-10 w-52 rounded-[10px] border border-hairline-dark bg-spray/85 animate-pulse" />
      </div>

      {/* Top-right export skeleton */}
      <div className="fixed top-18 right-4 sm:right-6 z-20 flex items-center gap-2">
        <div className="h-10 w-24 rounded-[10px] bg-pink-228/40 animate-pulse" />
      </div>

      {/* Center artwork frame skeleton */}
      <div className="relative flex flex-col items-center gap-3 px-10 py-8">
        <span className="absolute top-0 left-0 h-3 w-3 border-t border-l border-pink-vivid/50" />
        <span className="absolute top-0 right-0 h-3 w-3 border-t border-r border-pink-vivid/50" />
        <span className="absolute bottom-0 left-0 h-3 w-3 border-b border-l border-pink-vivid/50" />
        <span className="absolute bottom-0 right-0 h-3 w-3 border-b border-r border-pink-vivid/50" />
        <div className="h-16 w-64 rounded-[10px] bg-white/[0.06] animate-pulse" />
        <span className="font-mono text-[11px] text-ash-dark">
          Shaking the can...
        </span>
      </div>

      {/* Bottom dock skeleton */}
      <div className="fixed bottom-5 left-1/2 -translate-x-1/2 h-12 w-[320px] sm:w-[440px] rounded-[14px] border border-hairline-dark bg-spray/85 animate-pulse" />
    </div>
  );
}
