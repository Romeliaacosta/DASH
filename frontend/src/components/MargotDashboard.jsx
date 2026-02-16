import { useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";

const margot = {
  name: "Margot Moran",
  initials: "JD",
  role: "Administrator",
  dateLabel: "Wednesday, February 10, 2026",
};

const stats = [
  { label: "Under Review", value: 18, color: "blue" },
  { label: "Pending Info", value: 5, color: "amber" },
  { label: "Approved Today", value: 7, color: "green" },
  { label: "Account Alerts", value: 2, color: "red" },
];

//const requestsNeedingAttention = [
  //{
    //id: "REQ-2026-0142",
    //title: "Travel Reimbursement",
    //meta: "Dr. Mejia • Submitted Feb 2",
    //status: "Under Review", 
  //},
  //{
    //id: "REQ-2026-0139",
    //title: "Purchase Order – Lab Equipment",
    //meta: "Dr. Johnson • $4,500",
    //status: "Pending Info",
  //},
  //{
   //id: "REQ-2026-0137",
    //title: "TA Appointment",
    //meta: "Dr. Williams • 3 students",
    //status: "Submitted",
  //},
//];

const delegatedTasks = [
  { title: "Offer Letters Batch #13", progress: "8 of 10 complete" },
  { title: "PO Delivery Confirmations", progress: "2 of 5 complete" },
];

function StatCard({ label, value, color }) {
  const colors = {
    blue: "bg-blue-500 text-white",
    amber: "bg-amber-500 text-white",
    green: "bg-emerald-500 text-white",
    red: "bg-red-500 text-white",
  };

  return (
    <div className="rounded-2xl bg-slate-900/60 border border-white/10 p-6">
      <div
        className={`w-10 h-10 rounded-xl flex items-center justify-center ${
          colors[color]
        }`}
      >
        ●
      </div>

      <div className="mt-4 text-white/60 text-sm">{label}</div>
      <div className="text-3xl font-bold mt-2">{value}</div>
    </div>
  );
}

function StatusPill({ status }) {
  const map = {
    "Under Review":
      "bg-indigo-500/15 text-indigo-200 border border-indigo-500/30",
    "Pending Info":
      "bg-amber-500/15 text-amber-200 border border-amber-500/30",
    Submitted:
      "bg-sky-500/15 text-sky-200 border border-sky-500/30",
  };

  return (
    <span
      className={`px-3 py-1 rounded-full text-xs font-semibold ${
        map[status] ||
        "bg-white/10 text-white/70 border border-white/20"
      }`}
    >
      {status}
    </span>
  );
}

function RequestRow({ r }) {
  return (
    <div className="flex items-center justify-between py-4">
      <div className="flex items-start gap-4">
        <span className="text-xs px-2 py-1 rounded bg-sky-500/10 text-sky-200 border border-sky-500/30">
          {r.id}
        </span>

        <div>
          <div className="text-sm font-semibold text-white/90">
            {r.title}
          </div>
          <div className="text-xs text-white/50">{r.meta}</div>
        </div>
      </div>

      <StatusPill status={r.status} />
    </div>
  );
}

export default function MargotDashboard() {
  const navigate = useNavigate();

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("http://127.0.0.1:8000/api/test-firebase")
      .then((res) => res.json())
      .then((data) => {
        if(data.status === "success"){
          const formatted = data.data.map((item) => ({
            id: item.id,
            title: item.formType,
            meta: `${item.requesterName} • Due ${new Date(
              item.dueDate
            ).toLocaleDateString()}`,
            status:
              item.status === "open"
                ? "Under Review"
                : item.status
          }));
          
          setRequests(formatted);
        }
        setLoading(false);
      })
      .catch((err) => {
        console.error("Error fetching data:", err);
        setLoading(false);
      });
  }, []);
  
  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="grid grid-cols-[280px_1fr] min-h-screen">

        {/* Sidebar */}
        <aside className="border-r border-white/10 bg-slate-950/60 p-6">
          <div className="text-2xl font-extrabold tracking-widest text-indigo-300">
            DASH
          </div>

          <nav className="mt-8 space-y-1">
            <button
              onClick={() => navigate("/")}
              className="w-full text-left px-4 py-3 rounded-xl bg-white/5 border border-white/10"
            >
              Dashboard
            </button>

            <button
              onClick={() => navigate("/submitted")}
              className="w-full text-left px-4 py-3 rounded-xl text-white/70 hover:bg-white/5"
            >
              All Requests
            </button>
          </nav>
        </aside>

        {/* Main Content */}
        <main className="p-10">
          
          {/* Header with Greeting and New Request Button */}
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-3xl font-semibold">
                Good morning, {margot.name.split(" ")[0]}
              </h1>
              <p className="mt-1 text-white/50">
                {margot.dateLabel}
              </p>
            </div>

            <button
              onClick={() => navigate("/new-request")}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-sm font-semibold transition-colors"
            >
              <span className="text-lg leading-none">+</span>
              New Request
            </button>
          </div>

          {/* Stats */}
          <div className="mt-8 grid grid-cols-4 gap-6">
            {stats.map((s) => (
              <StatCard key={s.label} {...s} />
            ))}
          </div>

          {/* Requests & Tasks Grid */}
          <div className="mt-8 grid grid-cols-2 gap-6">
            
            {/* Requests Section */}
            <section className="rounded-2xl bg-white/5 border border-white/10 p-6">
              <div className="flex justify-between items-center">
                <h2 className="font-semibold">Requests Needing Attention</h2>
                <button
                  onClick={() => navigate("/submitted")}
                  className="text-sm text-sky-300 hover:text-sky-200"
                >
                  View All
                </button>
              </div>

              <div className="mt-4 divide-y divide-white/10">
                {loading ? (
                  <div className="text-white/50 text-sm">Loading requests...</div>
                ) : (
                  requests.map((r) => <RequestRow key={r.id} r={r} />)
                )}
              </div>
            </section>

            {/* Delegated Tasks Section */}
            <section className="rounded-2xl bg-white/5 border border-white/10 p-6">
              <h2 className="font-semibold">Delegated Tasks</h2>
              <div className="mt-4 space-y-4">
                {delegatedTasks.map((t) => (
                  <div key={t.title} className="rounded-xl bg-white/5 border border-white/10 p-4">
                    <div className="font-semibold text-sm">{t.title}</div>
                    <div className="text-xs text-white/50 mt-1">{t.progress}</div>
                    <div className="mt-3 h-2 bg-white/10 rounded-full">
                      <div className="h-2 bg-indigo-400/60 rounded-full w-1/2" />
                    </div>
                  </div>
                ))}
              </div>
            </section>

          </div>
        </main>
      </div>
    </div>
  );
}