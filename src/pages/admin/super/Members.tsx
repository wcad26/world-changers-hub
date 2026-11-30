import RefreshMemberStatusButton from '@/components/admin/shared/RefreshMemberStatusButton';
import React from 'react';
import { useNavigate } from '@/lib/router-compat';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Download, MoreVertical, Eye, Users, Pen, Trash2, Phone, Globe } from 'lucide-react';
import { format } from 'date-fns';
import { SearchBar, RoundButton, ChipRow, Initials, StatusPill, TypePill, SheetHeader } from '@/components/admin/regional/RegionalUI';
import { EmptyState } from '@/components/member/MemberUI';
import { DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { toast } from 'sonner';
import Papa from 'papaparse';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAllMembers } from '@/hooks/useAllMembers';
import { useAllRegions } from '@/hooks/useAllRegions';
import { useDeleteMember } from '@/hooks/useMembers';
import { buildChildrenSet } from '@/utils/childUtils';
import { fetchMemberRelationshipsForMembers } from '@/utils/fetchMemberRelationships';
import GlobalMemberKPICards from '@/components/admin/super/GlobalMemberKPICards';
import EditMemberForm from '@/components/admin/regional/EditMemberForm';

const SuperMembers: React.FC = () => {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = React.useState('');
  const [regionFilter, setRegionFilter] = React.useState<string>('all');
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [typeFilter, setTypeFilter] = React.useState('all');
  const [joinedPeriod, setJoinedPeriod] = React.useState('all');

  const { data: regions } = useAllRegions();
  const { data: members, isLoading, error } = useAllMembers({});
  const [editMember, setEditMember] = React.useState<any | null>(null);
  const [memberToDelete, setMemberToDelete] = React.useState<any | null>(null);
  const deleteMutation = useDeleteMember();

  const handleDeleteMember = async () => {
    if (!memberToDelete?.profiles?.id) return;
    try {
      await deleteMutation.mutateAsync(memberToDelete.profiles.id);
      toast.success('Member deleted successfully');
      setMemberToDelete(null);
    } catch (e) {
      console.error(e);
      toast.error('Failed to delete member');
    }
  };

  const memberIds = React.useMemo(() => members?.map(m => m.id) || [], [members]);
  const sortedKey = React.useMemo(() => [...memberIds].sort().join(','), [memberIds]);
  const { data: memberRelationships = [] } = useQuery({
    queryKey: ['super-global-member-relationships', sortedKey],
    queryFn: () => fetchMemberRelationshipsForMembers(memberIds),
    enabled: memberIds.length > 0,
  });

  const visitorEventIds = React.useMemo(() => {
    const ids = members?.filter(m => m.member_type === 'visitor' && m.rated_event_id)
      .map(m => m.rated_event_id as string) || [];
    return [...new Set(ids)];
  }, [members]);

  const { data: visitorEvents = [] } = useQuery({
    queryKey: ['super-global-visitor-events-special', visitorEventIds.sort().join(',')],
    queryFn: async () => {
      if (visitorEventIds.length === 0) return [];
      const { data } = await supabase.from('events').select('id, is_special').in('id', visitorEventIds);
      return data || [];
    },
    enabled: visitorEventIds.length > 0,
  });

  const specialEventIds = React.useMemo(() => {
    const set = new Set<string>();
    visitorEvents.forEach(e => { if (e.is_special) set.add(e.id); });
    return set;
  }, [visitorEvents]);

  const childrenSet = React.useMemo(
    () => buildChildrenSet((members || []) as any, memberRelationships),
    [members, memberRelationships]
  );

  const periodCutoff = React.useMemo(() => {
    const months = ({ '1m': 1, '3m': 3, '6m': 6, '1y': 12 } as Record<string, number>)[joinedPeriod];
    if (!months) return null;
    const d = new Date(); d.setMonth(d.getMonth() - months); return d;
  }, [joinedPeriod]);

  const scopedMembers = React.useMemo(() => (members || []).filter(m =>
    (regionFilter === 'all' || m.region_id === regionFilter) &&
    (!periodCutoff || (!!(m as any).created_at && new Date((m as any).created_at) >= periodCutoff))
  ), [members, regionFilter, periodCutoff]);

  const regionName = regionFilter === 'all' ? 'All regions' : (regions?.find(r => r.id === regionFilter)?.name || 'Region');

  const filteredMembers = React.useMemo(() => {
    return scopedMembers.filter(member => {
      const profile = member.profiles;
      if (!profile) return false;

      const fullName = `${profile.first_name || ''} ${profile.last_name || ''}`.toLowerCase();
      const email = (profile.email || '').toLowerCase();
      const phone = (profile.phone || '').toLowerCase();
      const s = searchTerm.toLowerCase();
      const searchMatch = !s || fullName.includes(s) || email.includes(s) || phone.includes(s);

      const regionMatch = true;
      const statusMatch = statusFilter === 'all' || member.status === statusFilter;

      const isChild = childrenSet.has(member.id);
      let typeMatch = false;
      if (typeFilter === 'all') typeMatch = true;
      else if (typeFilter === 'children') typeMatch = isChild;
      else if (isChild) typeMatch = false;
      else if (typeFilter === 'visitor_special') typeMatch = member.member_type === 'visitor' && !!member.rated_event_id && specialEventIds.has(member.rated_event_id);
      else if (typeFilter === 'visitor_regular') typeMatch = member.member_type === 'visitor' && (!member.rated_event_id || !specialEventIds.has(member.rated_event_id));
      else typeMatch = member.member_type === typeFilter;

      return searchMatch && regionMatch && statusMatch && typeMatch;
    });
  }, [scopedMembers, searchTerm, statusFilter, typeFilter, childrenSet, specialEventIds]);

  const handleExport = () => {
    if (!filteredMembers.length) {
      toast.error('No members to export');
      return;
    }
    const rows = filteredMembers.map(m => ({
      'Member ID': m.member_id,
      'First Name': m.profiles?.first_name || '',
      'Last Name': m.profiles?.last_name || '',
      'Email': m.profiles?.email || '',
      'Phone': m.profiles?.phone || '',
      'Address': m.profiles?.address || '',
      'Region': m.regions?.name || '',
      'Gender': m.profiles?.gender || '',
      'Date of Birth': m.profiles?.date_of_birth || '',
      'Occupation': m.profiles?.occupation || '',
      'Member Type': m.member_type,
      'Status': m.status || '',
      'Join Date': m.join_date ? new Date(m.join_date).toLocaleDateString() : '',
    }));
    const csv = Papa.unparse(rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `global-members-export-${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
    toast.success(`Exported ${filteredMembers.length} members`);
  };

  const typeLabel = (m: any) => {
    if (childrenSet.has(m.id)) return { label: 'Child', tone: 'var(--chart-5)' };
    if (m.member_type === 'visitor') {
      return m.rated_event_id && specialEventIds.has(m.rated_event_id)
        ? { label: 'Special visitor', tone: 'var(--chart-4)' }
        : { label: 'Visitor', tone: 'var(--chart-3)' };
    }
    return { label: 'Member', tone: 'var(--chart-2)' };
  };

  const rowMenu = (member: any) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" onClick={(e) => e.stopPropagation()} aria-label="Member actions"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground">
          <MoreVertical className="h-4 w-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => navigate(`/admin/super/members/${member.id}`)}><Eye className="h-4 w-4 mr-2" /> View profile</DropdownMenuItem>
        <DropdownMenuItem onClick={() => setEditMember(member)}><Pen className="h-4 w-4 mr-2" /> Edit</DropdownMenuItem>
        {member.profiles?.phone && (
          <DropdownMenuItem onClick={() => { window.location.href = `tel:${member.profiles?.phone}`; }}><Phone className="h-4 w-4 mr-2" /> Call</DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => setMemberToDelete(member)} className="text-destructive focus:text-destructive"><Trash2 className="h-4 w-4 mr-2" /> Delete</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div className="h-full overflow-x-hidden">
    <div className="mx-auto min-w-0 max-w-7xl space-y-5 pb-24 lg:pb-8">
      {/* Multi-region filters — drive the whole page */}
      <div className="space-y-2">
        <Select value={regionFilter} onValueChange={setRegionFilter}>
          <SelectTrigger className="h-11 rounded-full border-border bg-card px-4 text-sm font-semibold">
            <div className="flex min-w-0 items-center gap-2"><Globe className="h-4 w-4 shrink-0 text-primary" /><span className="truncate"><SelectValue placeholder="All regions" /></span></div>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All regions</SelectItem>
            {regions?.map(r => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <ChipRow value={joinedPeriod} onChange={setJoinedPeriod} options={[
          { value: 'all', label: 'All time' }, { value: '1m', label: '1 month' }, { value: '3m', label: '3 months' },
          { value: '6m', label: '6 months' }, { value: '1y', label: '1 year' },
        ]} />
      </div>

      <GlobalMemberKPICards
        members={scopedMembers}
        isLoading={isLoading}
        memberRelationships={memberRelationships}
        specialEventIds={specialEventIds}
        scopeLabel={regionName}
        selected={typeFilter}
        onSelect={setTypeFilter}
      />

      <div className="flex items-center gap-2">
        <SearchBar value={searchTerm} onChange={setSearchTerm} placeholder="Search name, email or phone" />
        <RefreshMemberStatusButton />
        <RoundButton icon={Download} label={`Export ${filteredMembers.length} to CSV`} onClick={handleExport} />
      </div>

      <div className="space-y-2">
        <ChipRow value={typeFilter} onChange={setTypeFilter} options={[
          { value: 'all', label: 'Everyone' }, { value: 'member', label: 'Members' }, { value: 'visitor_regular', label: 'Visitors' },
          { value: 'visitor_special', label: 'Special visitors' }, { value: 'children', label: 'Children' },
        ]} />
        <ChipRow value={statusFilter} onChange={setStatusFilter} options={[
          { value: 'all', label: 'Any status' }, { value: 'new', label: 'New' }, { value: 'active', label: 'Active' },
          { value: 'inactive', label: 'Inactive' }, { value: 'transferred', label: 'Transferred' },
        ]} />
      </div>

      <p className="px-1 text-xs font-medium text-muted-foreground">Showing {filteredMembers.length} of {scopedMembers.length} · {regionName}</p>

      {isLoading ? (
        <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-16 animate-pulse rounded-2xl bg-muted" />)}</div>
      ) : error ? (
        <EmptyState icon={Users} title="Couldn't load members" hint="Please refresh and try again." />
      ) : filteredMembers.length === 0 ? (
        <EmptyState icon={Users} title={searchTerm ? 'No one matches your search' : 'No members found'} hint="Try another region, search or filter." />
      ) : (
        <>
          <ul className="grid gap-2 md:grid-cols-2 lg:hidden">
            {filteredMembers.map((member) => {
              const t = typeLabel(member);
              return (
                <li key={member.id} className="min-w-0">
                  <div role="button" tabIndex={0}
                    onClick={() => navigate(`/admin/super/members/${member.id}`)}
                    onKeyDown={(e) => e.key === 'Enter' && navigate(`/admin/super/members/${member.id}`)}
                    className="flex min-w-0 items-center gap-3 rounded-2xl border border-border bg-card p-3 transition active:scale-[0.99]">
                    <Initials first={member.profiles?.first_name} last={member.profiles?.last_name} photo={(member as any).photo_url} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-foreground">{member.profiles?.last_name} {member.profiles?.first_name}</p>
                      <p className="truncate text-xs text-muted-foreground">{member.regions?.name || 'No region'} · {member.profiles?.phone || member.profiles?.email || 'No contact'}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <TypePill label={t.label} tone={t.tone} />
                        <StatusPill status={member.status} />
                      </div>
                    </div>
                    {rowMenu(member)}
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="hidden overflow-hidden rounded-2xl border border-border bg-card lg:block">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40 hover:bg-muted/40">
                  <TableHead>Name</TableHead>
                  <TableHead>Region</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead className="hidden xl:table-cell">Address</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead className="w-12" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredMembers.map((member) => {
                  const t = typeLabel(member);
                  return (
                    <TableRow key={member.id} className="cursor-pointer" onClick={() => navigate(`/admin/super/members/${member.id}`)}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Initials size="sm" first={member.profiles?.first_name} last={member.profiles?.last_name} photo={(member as any).photo_url} />
                          <div className="min-w-0">
                            <p className="truncate font-medium">{member.profiles?.last_name} {member.profiles?.first_name}</p>
                            <p className="truncate text-xs text-muted-foreground">{member.profiles?.email}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{member.regions?.name || '—'}</TableCell>
                      <TableCell>{member.profiles?.phone || '—'}</TableCell>
                      <TableCell className="hidden max-w-[220px] truncate xl:table-cell">{member.profiles?.address || '—'}</TableCell>
                      <TableCell><TypePill label={t.label} tone={t.tone} /></TableCell>
                      <TableCell><StatusPill status={member.status} /></TableCell>
                      <TableCell className="text-muted-foreground">{member.join_date ? format(new Date(member.join_date), 'dd/MM/yyyy') : '—'}</TableCell>
                      <TableCell onClick={(e) => e.stopPropagation()}>{rowMenu(member)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      <Dialog open={!!editMember} onOpenChange={(open) => { if (!open) setEditMember(null); }}>
        <DialogContent className="lg:max-w-3xl">
          <SheetHeader icon={Pen} title="Edit member" description="Update personal, spiritual and family details." />
          <DialogHeader className="sr-only">
            <DialogTitle>Edit Member</DialogTitle>
            <DialogDescription>Update member information and details.</DialogDescription>
          </DialogHeader>
          {editMember && <EditMemberForm member={editMember} onSuccess={() => setEditMember(null)} />}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!memberToDelete} onOpenChange={(open) => !open && setMemberToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete {memberToDelete?.profiles?.last_name} {memberToDelete?.profiles?.first_name} and all associated data. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteMember}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
    </div>
  );
};

export default SuperMembers;

