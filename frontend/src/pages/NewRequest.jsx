import { useNavigate } from "react-router-dom";

export default function NewRequest() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-slate-950 text-white p-10">
      <div className="max-w-2xl mx-auto rounded-2xl bg-white/5 border border-white/10 p-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold">New Request</h1>

          <button
            onClick={() => navigate(-1)}
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-sm"
          >
            Back
          </button>
        </div>

        <p className="mt-2 text-white/50 text-sm">
    
        </p>

        <div className="mt-6 space-y-4">
          <div>
            <label className="text-sm text-white/70">Request Title</label>
            <input
              className="mt-2 w-full rounded-xl bg-slate-900/60 border border-white/10 px-4 py-3 outline-none"
              placeholder="e.g., Travel Reimbursement"
            />
          </div>

          <div>
            <label className="text-sm text-white/70">Notes</label>
            <textarea
              className="mt-2 w-full rounded-xl bg-slate-900/60 border border-white/10 px-4 py-3 outline-none min-h-[120px]"
              placeholder="Add details..."
            />
          </div>

          <button className="w-full px-4 py-3 rounded-xl bg-sky-600 hover:bg-sky-500 font-semibold">
            Submit request
          </button>
        </div>
      </div>
    </div>
  );
}
