// Fixed, decorative gradient blobs that drift slowly behind the app content.
// Purely aesthetic — pointer-events disabled, sits behind everything (-z-10).
export default function BackgroundBlobs() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-gradient-to-br from-slate-50 via-violet-50/60 to-orange-50">
      <div className="absolute -top-24 -left-16 h-96 w-96 rounded-full bg-violet-300/35 blur-3xl animate-blob" />
      <div className="absolute top-1/4 -right-24 h-[26rem] w-[26rem] rounded-full bg-fuchsia-300/30 blur-3xl animate-blob2" />
      <div className="absolute bottom-[-6rem] left-1/3 h-96 w-96 rounded-full bg-amber-200/40 blur-3xl animate-blob3" />
      <div className="absolute bottom-0 right-1/4 h-72 w-72 rounded-full bg-cyan-200/30 blur-3xl animate-blob" />
    </div>
  );
}
