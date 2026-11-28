import { useEffect, useState } from 'react';
import { Activity, CheckCircle2, AlertCircle } from 'lucide-react';
import api from './services/api';

export function App() {
  const [health, setHealth] = useState({ status: 'checking', message: 'Checking API connection...' });

  useEffect(() => {
    let active = true;
    api
      .get('/health')
      .then((res) => {
        if (!active) return;
        setHealth({
          status: 'ok',
          message: res.data?.message || 'Connected to Smart Roster API',
        });
      })
      .catch(() => {
        if (!active) return;
        setHealth({
          status: 'error',
          message: 'API not reachable yet (start backend server on port 5000)',
        });
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl shadow-sm p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-slate-900 text-white flex items-center justify-center">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-slate-900">
              Smart Roster Management System
            </h1>
            <p className="text-sm text-slate-500">Phase 1: Environment & Project Setup</p>
          </div>
        </div>

        <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 flex items-center gap-3">
          {health.status === 'ok' ? (
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle
              className={`h-5 w-5 shrink-0 ${
                health.status === 'checking' ? 'text-slate-400' : 'text-amber-600'
              }`}
            />
          )}
          <span className="text-sm text-slate-700">{health.message}</span>
        </div>
      </div>
    </div>
  );
}

export default App;
