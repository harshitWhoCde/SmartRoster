import { Layers } from 'lucide-react';
import { EmptyState } from '../components/common/EmptyState';

export function ModulePlaceholderPage({ title, phase }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
      <EmptyState
        icon={Layers}
        title={`${title} Module`}
        description={`This section is wired in the navigation shell and will be fully implemented in ${phase}.`}
      />
    </div>
  );
}
