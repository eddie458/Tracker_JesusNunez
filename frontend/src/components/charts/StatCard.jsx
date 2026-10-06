export default function StatCard({ label, value, sub, icon = '◈', gradient = 'from-violet-500 to-fuchsia-500' }) {
  return (
    <div className="glass-card p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-glow">
      <div className="flex items-center justify-between">
        <p className="field-label mb-0">{label}</p>
        <div className={`grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br ${gradient} text-base text-white shadow-md`}>
          {icon}
        </div>
      </div>
      <p className="font-display mt-3 break-words text-2xl font-bold text-slate-800 sm:text-3xl">{value}</p>
      {sub && <p className="mt-1 text-xs font-medium text-slate-400">{sub}</p>}
    </div>
  );
}
