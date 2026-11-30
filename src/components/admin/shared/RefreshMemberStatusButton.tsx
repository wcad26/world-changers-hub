import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { RoundButton } from '@/components/admin/regional/RegionalUI';

export default function RefreshMemberStatusButton() {
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  const run = async () => {
    if (busy) return;
    setBusy(true);
    const t = toast.loading('Updating member statuses…');
    const { data, error } = await (supabase.rpc as any)('run_member_activity_now');
    setBusy(false);
    if (error) { toast.error('Could not update statuses', { id: t, description: error.message }); return; }
    const d = (data ?? {}) as { set_active?: number; set_inactive?: number; set_new?: number };
    toast.success('Member statuses updated', { id: t, description: `${d.set_active ?? 0} active · ${d.set_inactive ?? 0} inactive · ${d.set_new ?? 0} new` });
    qc.invalidateQueries();
  };
  return <RoundButton icon={RefreshCw} label={busy ? 'Updating statuses…' : 'Update member statuses now'} onClick={run} />;
}
