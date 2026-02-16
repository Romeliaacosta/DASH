import { useNavigate } from "react-router-dom";

const requests = [
  {
    id: "REQ-0001",
    title: "Travel Reimbursement – SIGCHI Conference",
    meta: "Dr. Mejia • Feb 2, 2026 • $1,250.00",
    status: "Submitted",
  },
  {
    id: "REQ-0002",
    title: "Purchase Order – Lab Equipment",
    meta: "Dr. Johnson • Feb 1, 2026 • $4,500.00",
    status: "Under Review",
  },
  {
    id: "REQ-0003",
    title: "TA Appointment – Spring 2026",
    meta: "Dr. Williams • Jan 30, 2026 • 3 students",
    status: "Pending Info",
  },
  {
    id: "REQ-0004",
    title: "Voucher – Catering for Seminar",
    meta: "Dr. Brown • Jan 29, 2026 • $320.00",
    status: "Submitted",
  },
  {
    id: "REQ-0005",
    title: "Travel Authorization – NSF Workshop",
    meta: "Dr. Mejia • Jan 28, 2026",
    status: "Approved",
  },
  {
    id: "REQ-0006",
    title: "Stipend – Research Assistant",
    meta: "Dr. Johnson • Jan 27, 2026 • $2,000.00",
    status: "Under Review",
  },
];

function StatusPill({ status }) {
  const styles = {
    Submitted: "bg-sky-500/15 text-sky-200 border-sky-500/30",
    "Under Review": "bg-indigo-500/15 text-indigo-200 border-indigo-500/30",
    "Pending Info": "bg-amber-500/15 text-amber-200 border-amber-500/30",
    Approved: "bg-emerald-500/15 text-emerald-200 border-emerald-500/30",
  };

  return (
    <span
      className={[
        "px-3 py-1 rounded-full text-xs font-semibold border",
        styles[status] || "bg-white/10 text-white/70 border-white/20",
      ].join(" ")}
    >
      {status}
    </span>
  );
}

export default function SubmittedRequests() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="grid grid-cols-[280px_1fr] min-h-screen">
        {/* Sidebar */}
        <aside className="border-r border-white/10 bg-slate-950/60">
          <div className="p-6">
            <div className="text-2xl font-extrabold tracking-widest text-indigo-300">
              DASH
            </div>
            <div className="mt-1 text-xs text-white/40">
              DEPARTMENTAL SYSTEM HUB
            </div>
          </div>

          <nav className="px-3 space-y-1">
            <button
              onClick={() => navigate("/")}
              className="w-full text-left px-4 py-3 rounded-xl text-white/70 hover:bg-white/5"
            >
              Dashboard
            </button>

            <button
              onClick={() => navigate("/submitted")}
              className="w-full text-left px-4 py-3 rounded-xl bg-white/5 border border-white/10"
            >
              All Requests
            </button>
          </nav>

          <div className="mt-auto p-4">
            <button className="text-sm text-white/60 hover:text-white">
              Sign Out
            </button>
          </div>
        </aside>

        {/* Main */}
        <main className="p-10">
          {/* Top header */}
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-3xl font-semibold">Good morning, Margot</h1>
              <p className="mt-1 text-white/50">Wednesday, February 4, 2026</p>
            </div>

            <div className="flex items-center gap-3 rounded-2xl bg-white/5 border border-white/10 px-4 py-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/30 grid place-items-center font-bold">
                MM
              </div>
              <div className="leading-tight">
                <div className="font-semibold">Margot Moran</div>
                <div className="text-xs text-white/50">Administrator</div>
              </div>
            </div>
          </div>

          {/* Submitted Requests card */}
          <section className="mt-8 rounded-2xl bg-white/5 border border-white/10 overflow-hidden">
            <div className="px-6 py-4 flex items-center justify-between border-b border-white/10">
              <div className="font-semibold text-white/90">Submitted Requests</div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => navigate("/new-request")}
                  className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-sm font-semibold"
                >
                  + New Request
                </button>

                <div className="text-xs text-white/40">{requests.length} requests</div>
              </div>
            </div>

            <div className="divide-y divide-white/10">
              {requests.map((r) => (
                <div key={r.id} className="px-6 py-4 flex items-center justify-between">
                  <div className="flex items-start gap-4">
                    <span className="text-xs px-2 py-1 rounded bg-sky-500/10 text-sky-200 border border-sky-500/30">
                      {r.id}
                    </span>
                    <div>
                      <div className="text-sm font-semibold text-white/90">{r.title}</div>
                      <div className="text-xs text-white/50">{r.meta}</div>
                    </div>
                  </div>

                  <StatusPill status={r.status} />
                </div>
              ))}
            </div>
          </section>

          {/* Coming soon blocks */}
          <section className="mt-8 rounded-2xl border border-dashed border-white/15 bg-white/5 p-10 text-center text-white/50">
            <div className="text-3xl mb-2">$</div>
            <div className="font-semibold">Account Reconciliation</div>
            <div className="text-sm">Coming Soon</div>
          </section>

          <section className="mt-6 rounded-2xl border border-dashed border-white/15 bg-white/5 p-10 text-center text-white/50">
            <div className="text-3xl mb-2">👤</div>
            <div className="font-semibold">Task Delegation & Permissions</div>
            <div className="text-sm">Coming Soon</div>
          </section>
        </main>
      </div>
    </div>
  );
}
