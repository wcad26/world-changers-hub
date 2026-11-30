import React, { useMemo } from 'react';
import { Users, CheckCircle, Clock, Baby, Star, TrendingUp, TrendingDown } from 'lucide-react';
import { buildChildrenSet } from '@/utils/childUtils';
import type { MemberWithDetails } from '@/hooks/useAllMembers';
import { HeroCard, RingTile } from '@/components/admin/regional/RegionalUI';

interface GlobalMemberKPICardsProps {
  members: MemberWithDetails[] | undefined;
  isLoading: boolean;
  memberRelationships: { member_id: string; related_member_id: string }[];
  specialEventIds: Set<string>;
  scopeLabel?: string;
  selected?: string;
  onSelect?: (v: string) => void;
}

const GlobalMemberKPICards: React.FC<GlobalMemberKPICardsProps> = ({
  members, isLoading, memberRelationships, specialEventIds, scopeLabel = 'All regions', selected = 'all', onSelect,
}) => {
  // Active status is maintained in the database by the weekly activity job.
  const activeMemberIds = useMemo(
    () => new Set((members || []).filter((m: any) => m.status === 'active').map((m: any) => m.id as string)),
    [members]
  );

  const kpiData = useMemo(() => {
    if (!members) return null;

    const childrenSet = buildChildrenSet(members as any, memberRelationships);

    const totalIds: string[] = [];
    const memberTypeIds: string[] = [];
    const regularVisitorIds: string[] = [];
    const childrenIds: string[] = [];
    const specialVisitorIds: string[] = [];

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    let newTotal = 0, newMembers = 0, newChildren = 0, newRegular = 0, newSpecial = 0;

    members.forEach(m => {
      totalIds.push(m.id);
      const isNew = m.join_date && new Date(m.join_date) >= thirtyDaysAgo;
      if (isNew) newTotal++;

      if (childrenSet.has(m.id)) {
        childrenIds.push(m.id);
        if (isNew) newChildren++;
      } else if (m.member_type === 'visitor' && m.rated_event_id && specialEventIds.has(m.rated_event_id)) {
        specialVisitorIds.push(m.id);
        if (isNew) newSpecial++;
      } else if (m.member_type === 'visitor') {
        regularVisitorIds.push(m.id);
        if (isNew) newRegular++;
      } else {
        memberTypeIds.push(m.id);
        if (isNew) newMembers++;
      }
    });

    const calcGrowth = (total: number, newCount: number) => {
      const prev = total - newCount;
      return prev > 0 ? Math.round((newCount / prev) * 100) : newCount > 0 ? 100 : 0;
    };

    const calcActive = (ids: string[]) => {
      if (ids.length === 0) return 0;
      const activeCount = ids.filter(id => activeMemberIds.has(id)).length;
      return Math.round((activeCount / ids.length) * 100);
    };

    return [
      { label: 'Total', count: totalIds.length, growth: calcGrowth(totalIds.length, newTotal), active: calcActive(totalIds), icon: Users, color: 'text-primary', bg: 'bg-primary/10' },
      { label: 'Members', count: memberTypeIds.length, growth: calcGrowth(memberTypeIds.length, newMembers), active: calcActive(memberTypeIds), icon: CheckCircle, color: 'text-primary', bg: 'bg-primary/10' },
      { label: 'Regular Visitors', count: regularVisitorIds.length, growth: calcGrowth(regularVisitorIds.length, newRegular), active: calcActive(regularVisitorIds), icon: Clock, color: 'text-primary', bg: 'bg-primary/10' },
      { label: 'Children', count: childrenIds.length, growth: calcGrowth(childrenIds.length, newChildren), active: calcActive(childrenIds), icon: Baby, color: 'text-pink-500', bg: 'bg-pink-500/10' },
      { label: 'Special Event Visitors', count: specialVisitorIds.length, growth: calcGrowth(specialVisitorIds.length, newSpecial), active: calcActive(specialVisitorIds), icon: Star, color: 'text-amber-600', bg: 'bg-amber-500/10' },
    ];
  }, [members, memberRelationships, specialEventIds, activeMemberIds]);

  if (isLoading || !kpiData) {
    return (
      <div className="space-y-3">
        <div className="h-36 animate-pulse rounded-3xl bg-muted" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-28 animate-pulse rounded-2xl bg-muted" />)}
        </div>
      </div>
    );
  }

  const [total, ...rest] = kpiData;
  const keys = ['member', 'visitor_regular', 'children', 'visitor_special'];
  const tones = ['var(--chart-2)', 'var(--chart-3)', 'var(--chart-5)', 'var(--chart-4)'];
  const growthText = (g: number) => `${g > 0 ? '+' : ''}${g}% in 30 days`;

  return (
    <div className="space-y-3">
      <HeroCard
        eyebrow={`${scopeLabel} · People on file`}
        value={total!.count.toLocaleString()}
        sub={`${growthText(total!.growth)} · ${rest[0]!.count} members · ${rest[1]!.count + rest[3]!.count} visitors · ${rest[2]!.count} children`}
        ring={total!.active}
        ringLabel="Active"
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {rest.map((k, i) => {
          const key = keys[i]!;
          return (
            <RingTile key={k.label} icon={k.icon} label={`${k.label} · ${growthText(k.growth)}`}
              value={k.count.toLocaleString()} ring={k.active} ringLabel="Active" tone={tones[i]}
              active={selected === key}
              onClick={onSelect ? () => onSelect(selected === key ? 'all' : key) : undefined} />
          );
        })}
      </div>
    </div>
  );
};

export default GlobalMemberKPICards;
