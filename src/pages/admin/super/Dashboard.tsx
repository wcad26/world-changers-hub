import React, { useState, useMemo } from "react";
import {
  useGlobalMembersScoped,
  useGlobalEventsScoped,
  useGlobalFinancialSummaryScoped,
  useGlobalFinancialTransactionsScoped,
  useGlobalDiscipleshipRelationshipsScoped,
  useGlobalFundraisingCampaignsScoped,
  useGlobalActivePlanTargetsScoped,
  useGlobalDcgMembershipScoped,
  useGlobalAttendanceScoped,
  useGlobalSpecialEventIds,
  useGlobalDiscipleshipProgress,
} from "@/hooks/useGlobalDashboardData";
import { useAllRegions } from "@/hooks/useAllRegions";
import { isChildMember } from "@/utils/childUtils";
import { fetchMemberRelationshipsForMembers } from "@/utils/fetchMemberRelationships";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { HeroCard, RingTile, Ring, SearchBar, ChipRow } from "@/components/admin/regional/RegionalUI";
import { Link } from "@/lib/router-compat";
import {
  Users, Baby, Heart, CalendarDays, UsersRound, Target,
  TrendingUp, TrendingDown, Search, CalendarIcon, Banknote, HandCoins, Crosshair, AlertCircle, Globe,
} from "lucide-react";
import { format, subMonths, subDays, startOfWeek } from "date-fns";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import {
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  ReferenceLine, BarChart, Bar, Legend, Area, AreaChart, Cell,
} from "recharts";

const SuperDashboard: React.FC = () => {
  // ── Filter state ──
  const [quickPeriod, setQuickPeriod] = useState("1-month");
  const [customRange, setCustomRange] = useState<{ from: Date | undefined; to: Date | undefined }>({ from: undefined, to: undefined });
  const [regionId, setRegionId] = useState<string>("all");
  const [eventType, setEventType] = useState("regional");
  const [searchQuery, setSearchQuery] = useState("");

  const { data: regions } = useAllRegions({ includeInactive: false });

  // ── Date range ──
  const dateRange = useMemo(() => {
    const now = new Date();
    let from: Date;
    switch (quickPeriod) {
      case "1-month": from = subMonths(now, 1); break;
      case "3-months": from = subMonths(now, 3); break;
      case "6-months": from = subMonths(now, 6); break;
      case "1-year": from = subMonths(now, 12); break;
      case "custom": return { from: customRange.from, to: customRange.to || now };
      default: from = subMonths(now, 1);
    }
    return { from, to: now };
  }, [quickPeriod, customRange]);

  const dateFilters = useMemo(() => {
    if (!dateRange.from) return undefined;
    return {
      from: format(dateRange.from, "yyyy-MM-dd"),
      to: dateRange.to ? format(dateRange.to, "yyyy-MM-dd") : undefined,
    };
  }, [dateRange]);

  const prevDateFilters = useMemo(() => {
    if (!dateRange.from || !dateRange.to) return undefined;
    const duration = dateRange.to.getTime() - dateRange.from.getTime();
    const prevTo = new Date(dateRange.from.getTime() - 1);
    const prevFrom = new Date(prevTo.getTime() - duration);
    return {
      from: format(prevFrom, "yyyy-MM-dd"),
      to: format(prevTo, "yyyy-MM-dd"),
    };
  }, [dateRange]);

  // ── Data hooks (scoped) ──
  const { data: members, isLoading: membersLoading, error: membersError, refetch: refetchMembers } = useGlobalMembersScoped(regionId);
  const { data: events, isLoading: eventsLoading, error: eventsError, refetch: refetchEvents } = useGlobalEventsScoped(regionId);
  const { data: financialSummary } = useGlobalFinancialSummaryScoped(regionId, dateFilters);
  const { data: prevFinancialSummary } = useGlobalFinancialSummaryScoped(regionId, prevDateFilters);
  const { data: financialTransactions, error: financialError, refetch: refetchFinancial } = useGlobalFinancialTransactionsScoped(regionId, dateFilters);
  const { data: discipleshipRelationships, error: discipleshipError, refetch: refetchDiscipleship } = useGlobalDiscipleshipRelationshipsScoped(regionId);
  const { data: attendanceData, error: attendanceError, refetch: refetchAttendance } = useGlobalAttendanceScoped(regionId);
  const { data: fundraisingCampaigns } = useGlobalFundraisingCampaignsScoped(regionId);
  const { data: activePlan } = useGlobalActivePlanTargetsScoped(regionId);
  const { data: dcgMembership } = useGlobalDcgMembershipScoped(regionId);
  const { data: specialEventIds } = useGlobalSpecialEventIds(regionId);

  // Member relationships for strict child detection
  const memberIds = useMemo(() => members?.map((m: any) => m.id) || [], [members]);
  const sortedKey = useMemo(() => [...memberIds].sort().join(","), [memberIds]);
  const { data: memberRelationships = [] } = useQuery({
    queryKey: ["super-dashboard-member-rels", sortedKey],
    queryFn: () => fetchMemberRelationshipsForMembers(memberIds),
    enabled: memberIds.length > 0,
  });

  const adultDobLookup = useMemo(() => {
    const map = new Map<string, string | null | undefined>();
    (members || []).forEach((m: any) => map.set(m.id, m.profiles?.date_of_birth));
    return map;
  }, [members]);

  const relationshipIds = useMemo(
    () => (discipleshipRelationships || []).map((r: any) => r.id),
    [discipleshipRelationships],
  );
  const { data: allProgress } = useGlobalDiscipleshipProgress(relationshipIds);

  // ───── KPIs (mirror regional 1:1) ─────
  const kpis = useMemo(() => {
    if (!members) return null;

    const rels = (memberRelationships || []).map((r: any) => ({
      member_id: r.member_id,
      related_member_id: r.related_member_id,
    }));
    const specIds = specialEventIds || new Set<string>();

    const childrenSet = new Set<string>();
    members.forEach((m: any) => {
      if (isChildMember(m.profiles?.date_of_birth, m.id, rels, adultDobLookup)) {
        childrenSet.add(m.id);
      }
    });

    const adultMembersAndVisitors: any[] = [];
    const childrenList: any[] = [];
    members.forEach((m: any) => {
      if (childrenSet.has(m.id)) {
        childrenList.push(m);
      } else if (m.member_type === "visitor" && m.rated_event_id && specIds.has(m.rated_event_id)) {
        return;
      } else {
        adultMembersAndVisitors.push(m);
      }
    });

    const memberCount = adultMembersAndVisitors.filter((m) => m.member_type === "member").length;
    const visitorCount = adultMembersAndVisitors.filter((m) => m.member_type === "visitor").length;

    const thirtyDaysAgo = subDays(new Date(), 30);
    const sixtyDaysAgo = subDays(new Date(), 60);
    const newAdults30 = adultMembersAndVisitors.filter((m) => m.created_at && new Date(m.created_at) >= thirtyDaysAgo).length;
    const newAdultsPrev = adultMembersAndVisitors.filter((m) => m.created_at && new Date(m.created_at) >= sixtyDaysAgo && new Date(m.created_at) < thirtyDaysAgo).length;
    const adultGrowth = newAdultsPrev > 0 ? Math.round(((newAdults30 - newAdultsPrev) / newAdultsPrev) * 100) : newAdults30 > 0 ? 100 : 0;
    const newChildren30 = childrenList.filter((m) => m.created_at && new Date(m.created_at) >= thirtyDaysAgo).length;
    const newChildrenPrev = childrenList.filter((m) => m.created_at && new Date(m.created_at) >= sixtyDaysAgo && new Date(m.created_at) < thirtyDaysAgo).length;
    const childGrowth = newChildrenPrev > 0 ? Math.round(((newChildren30 - newChildrenPrev) / newChildrenPrev) * 100) : newChildren30 > 0 ? 100 : 0;

    const periodFilteredEvents = (events || []).filter((e: any) => {
      if (dateRange.from && new Date(e.start_datetime) < dateRange.from) return false;
      if (dateRange.to && new Date(e.start_datetime) > dateRange.to) return false;
      if (searchQuery && !e.name.toLowerCase().includes(searchQuery.toLowerCase())) return false;
      return true;
    });

    const filteredEvents = periodFilteredEvents.filter((e: any) => {
      if (eventType === "regional") return !e.dcg_id && !e.is_special;
      if (eventType === "dcg") return !!e.dcg_id;
      return true;
    });

    const regionalEvents = filteredEvents.filter((e: any) => !e.dcg_id && !e.is_special);
    const dcgEvents = filteredEvents.filter((e: any) => !!e.dcg_id);

    const allEventsById = new Map((events || []).map((e: any) => [e.id, e] as const));
    const isRegionalSource = (a: any) => {
      if (!a.source_event_id) return !a.dcg_id;
      const src = allEventsById.get(a.source_event_id);
      if (!src) return !a.dcg_id;
      return !src.dcg_id && !src.is_special;
    };
    const isDcgSource = (a: any) => {
      if (a.source_event_id) {
        const src = allEventsById.get(a.source_event_id);
        if (src) return !!src.dcg_id;
      }
      return !!a.dcg_id;
    };

    const filteredAttendance = (attendanceData || []).filter((a: any) => {
      if (dateRange.from && new Date(a.event_date) < dateRange.from) return false;
      if (dateRange.to && new Date(a.event_date) > dateRange.to) return false;
      if (searchQuery && !a.event_name.toLowerCase().includes(searchQuery.toLowerCase())) return false;
      if (eventType === "regional") return isRegionalSource(a);
      if (eventType === "dcg") return isDcgSource(a);
      return true;
    });

    const regionalAttendance = filteredAttendance.filter(isRegionalSource);
    const dcgAttendance = filteredAttendance.filter(isDcgSource);

    const avgRegionalAttendees = regionalAttendance.length > 0
      ? Math.round(regionalAttendance.reduce((s: number, a: any) => s + a.total_present, 0) / regionalAttendance.length) : 0;
    const avgDcgAttendees = dcgAttendance.length > 0
      ? Math.round(dcgAttendance.reduce((s: number, a: any) => s + a.total_present, 0) / dcgAttendance.length) : 0;

    const planTargets = activePlan?.targetsByKey || {};
    const totalActualRegional = regionalAttendance.reduce((s: number, a: any) => s + a.total_present, 0);
    const planTotalEventAttendees = planTargets["total_event_attendees"];
    const planAvgEventAttendance = planTargets["avg_event_attendance"];
    const planAvgDcgAttendance = planTargets["avg_dcg_attendance"];

    let regionalAttendanceTargetPct = 0;
    let regionalAttendanceTargetMissing = true;
    let regionalAttendanceTargetSubtitle = "No target set in Plan Management";
    if (planTotalEventAttendees && planTotalEventAttendees > 0) {
      regionalAttendanceTargetPct = Math.round((totalActualRegional / planTotalEventAttendees) * 100);
      regionalAttendanceTargetMissing = false;
      regionalAttendanceTargetSubtitle = `${totalActualRegional} / ${planTotalEventAttendees} target`;
    } else if (planAvgEventAttendance && planAvgEventAttendance > 0) {
      regionalAttendanceTargetPct = Math.round((avgRegionalAttendees / planAvgEventAttendance) * 100);
      regionalAttendanceTargetMissing = false;
      regionalAttendanceTargetSubtitle = `Avg ${avgRegionalAttendees} / ${planAvgEventAttendance} target`;
    }

    let dcgAttendanceTargetPct = 0;
    let dcgAttendanceTargetMissing = true;
    let dcgAttendanceTargetSubtitle = `Avg ${avgDcgAttendees} attendees — no target set`;
    if (planAvgDcgAttendance && planAvgDcgAttendance > 0) {
      dcgAttendanceTargetPct = Math.round((avgDcgAttendees / planAvgDcgAttendance) * 100);
      dcgAttendanceTargetMissing = false;
      dcgAttendanceTargetSubtitle = `Avg ${avgDcgAttendees} / ${planAvgDcgAttendance} target`;
    }

    const dcgTotalMembers = dcgMembership?.totalDcgMembers ?? 0;
    const dcgChildren = dcgMembership?.totalDcgChildren ?? 0;
    const dcgAdults = dcgMembership?.totalDcgAdults ?? 0;

    const totalRelationships = discipleshipRelationships?.length || 0;
    const successSet = new Set(
      (allProgress || []).filter((p: any) => p.milestone === "became_member").map((p: any) => p.relationship_id),
    );
    const successRate = totalRelationships > 0 ? Math.round((successSet.size / totalRelationships) * 100) : 0;

    const included = [...adultMembersAndVisitors, ...childrenList];
    const genderCounts = { adultFemale: 0, youngFemale: 0, adultMale: 0, youngMale: 0, unknown: 0 };
    included.forEach((m: any) => {
      const gender = m.profiles?.gender?.toLowerCase();
      const isChild = childrenSet.has(m.id);
      if (!gender || (gender !== "male" && gender !== "female")) genderCounts.unknown++;
      else if (gender === "female") isChild ? genderCounts.youngFemale++ : genderCounts.adultFemale++;
      else isChild ? genderCounts.youngMale++ : genderCounts.adultMale++;
    });

    const titheTx = (financialTransactions || []).filter((t: any) => t.category?.name === "Tithes");
    const uniqueTithers = new Set(titheTx.map((t: any) => t.recorded_by)).size;
    const incomeTx = (financialTransactions || []).filter((t: any) => t.category?.type?.toLowerCase() === "income");
    const uniqueGivers = new Set(incomeTx.map((t: any) => t.recorded_by)).size;

    const currentIncome = financialSummary?.total_income || 0;
    const previousIncome = prevFinancialSummary?.total_income || 0;
    const incomeGrowthPct = previousIncome > 0
      ? Math.round(((currentIncome - previousIncome) / previousIncome) * 100)
      : currentIncome > 0 ? 100 : 0;

    const campaigns = fundraisingCampaigns || [];
    const totalGoal = campaigns.reduce((s: number, c: any) => s + (c.goal || 0), 0);
    const totalRaised = campaigns.reduce((s: number, c: any) => s + (c.raised || 0), 0);
    const fundraisingTargetPct = totalGoal > 0 ? Math.round((totalRaised / totalGoal) * 100) : 0;

    // Target members (for trend reference line) — use plan total_event_attendees
    const targetMembers = planTotalEventAttendees && planTotalEventAttendees > 0 ? planTotalEventAttendees : 0;

    // Unique attendees within the filtered period (any event in scope)
    const uniqMembers = new Set<string>();
    const uniqVisitors = new Set<string>();
    const uniqChildren = new Set<string>();
    filteredAttendance.forEach((a: any) => {
      (a.present_member_ids || []).forEach((id: string) => uniqMembers.add(id));
      (a.present_visitor_ids || []).forEach((id: string) => uniqVisitors.add(id));
      (a.present_children_ids || []).forEach((id: string) => uniqChildren.add(id));
    });
    const uniqueAdultAttendees = uniqMembers.size + uniqVisitors.size;
    const uniqueMemberAttendees = uniqMembers.size;
    const uniqueVisitorAttendees = uniqVisitors.size;
    const uniqueChildAttendees = uniqChildren.size;

    return {
      totalAdults: adultMembersAndVisitors.length,
      memberCount, visitorCount, adultGrowth,
      totalChildren: childrenList.length, childGrowth,
      successRate,
      regionalEventsCount: regionalEvents.length,
      avgRegionalAttendees,
      dcgEventsCount: dcgEvents.length,
      avgDcgAttendees,
      regionalAttendanceTargetPct, regionalAttendanceTargetMissing, regionalAttendanceTargetSubtitle,
      dcgAttendanceTargetPct, dcgAttendanceTargetMissing, dcgAttendanceTargetSubtitle,
      dcgTotalMembers, dcgAdults, dcgChildren,
      genderCounts,
      uniqueTithers, uniqueGivers, incomeGrowthPct, fundraisingTargetPct,
      filteredAttendance, filteredEvents,
      targetMembers,
      uniqueAdultAttendees, uniqueMemberAttendees, uniqueVisitorAttendees, uniqueChildAttendees,
    };
  }, [members, events, attendanceData, discipleshipRelationships, allProgress, financialTransactions, financialSummary, prevFinancialSummary, fundraisingCampaigns, memberRelationships, adultDobLookup, specialEventIds, dateRange, searchQuery, eventType, activePlan, dcgMembership]);

  // ───── Trend chart data: weekly unique attendees by category ─────
  const trendChartData = useMemo(() => {
    const attendance = kpis?.filteredAttendance || [];
    if (attendance.length === 0) return [];

    type Bucket = { weekStart: Date; members: Set<string>; visitors: Set<string>; children: Set<string> };
    const buckets = new Map<number, Bucket>();

    attendance.forEach((a: any) => {
      const d = new Date(a.event_date);
      if (isNaN(d.getTime())) return;
      const ws = startOfWeek(d, { weekStartsOn: 1 });
      const key = ws.getTime();
      let b = buckets.get(key);
      if (!b) {
        b = { weekStart: ws, members: new Set(), visitors: new Set(), children: new Set() };
        buckets.set(key, b);
      }
      (a.present_member_ids || []).forEach((id: string) => b!.members.add(id));
      (a.present_visitor_ids || []).forEach((id: string) => b!.visitors.add(id));
      (a.present_children_ids || []).forEach((id: string) => b!.children.add(id));
    });

    return Array.from(buckets.values())
      .sort((a, b) => a.weekStart.getTime() - b.weekStart.getTime())
      .map((b) => ({
        date: format(b.weekStart, "MMM d"),
        Members: b.members.size,
        "Regular Visitors": b.visitors.size,
        Children: b.children.size,
      }));
  }, [kpis?.filteredAttendance]);


  const genderChartData = useMemo(() => {
    if (!kpis) return [];
    const data = [
      { name: "Adult Females", count: kpis.genderCounts.adultFemale, fill: "var(--chart-1)" },
      { name: "Young Females", count: kpis.genderCounts.youngFemale, fill: "var(--chart-4)" },
      { name: "Adult Males", count: kpis.genderCounts.adultMale, fill: "var(--chart-3)" },
      { name: "Young Males", count: kpis.genderCounts.youngMale, fill: "var(--chart-2)" },
    ];
    if (kpis.genderCounts.unknown > 0) {
      data.push({ name: "Unknown", count: kpis.genderCounts.unknown, fill: "var(--chart-5)" });
    }
    return data;
  }, [kpis]);

  // Initial skeleton (only when no data at all)
  if (membersLoading && !members) {
    return (
      <div className="space-y-6 p-6">
        <Skeleton className="h-12 w-full rounded-md" />
        <div className="grid gap-4 grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-32 rounded-md" />)}
        </div>
        <Skeleton className="h-[400px] w-full rounded-md" />
      </div>
    );
  }

  const dataErrorEntries = [
    { error: membersError, hasData: !!members, refetch: refetchMembers },
    { error: eventsError, hasData: !!events, refetch: refetchEvents },
    { error: financialError, hasData: !!financialTransactions, refetch: refetchFinancial },
    { error: discipleshipError, hasData: !!discipleshipRelationships, refetch: refetchDiscipleship },
    { error: attendanceError, hasData: !!attendanceData, refetch: refetchAttendance },
  ].filter((e) => e.error && !e.hasData);
  const dataErrors = dataErrorEntries.map((e: any) => e.error?.message || "A dashboard data request failed.");
  const retryFailedQueries = () => dataErrorEntries.forEach((e) => { try { e.refetch?.(); } catch { /* noop */ } });

  const dataErrorNotice = dataErrors.length > 0 ? (
    <div className="flex items-start gap-3 rounded-md border border-destructive/30 bg-destructive/5 p-4">
      <AlertCircle className="h-4 w-4 mt-0.5 text-destructive shrink-0" />
      <div className="text-sm min-w-0 flex-1">
        <p className="font-medium text-destructive">Some dashboard data could not load.</p>
        <p className="text-xs text-muted-foreground break-words">{dataErrors[0]}</p>
        <p className="text-xs text-muted-foreground mt-1">This is usually a temporary network issue.</p>
      </div>
      <Button size="sm" variant="outline" onClick={retryFailedQueries}>Retry</Button>
    </div>
  ) : null;

  const periodOptions = [
    { value: "1-month", label: "1 month" },
    { value: "3-months", label: "3 months" },
    { value: "6-months", label: "6 months" },
    { value: "1-year", label: "1 year" },
    { value: "custom", label: "Custom" },
  ];

  const selectedRegionName = regionId === "all"
    ? "All regions"
    : (regions || []).find((r) => r.id === regionId)?.name || "Region";

  const isDcg = eventType === "dcg";
  const targetPct = kpis ? (isDcg ? kpis.dcgAttendanceTargetPct : kpis.regionalAttendanceTargetPct) : 0;
  const targetMissing = kpis ? (isDcg ? kpis.dcgAttendanceTargetMissing : kpis.regionalAttendanceTargetMissing) : true;
  const targetSub = kpis ? (isDcg ? kpis.dcgAttendanceTargetSubtitle : kpis.regionalAttendanceTargetSubtitle) : "";
  const totalAttendees = (kpis?.uniqueAdultAttendees ?? 0) + (kpis?.uniqueChildAttendees ?? 0);
  const memberShare = totalAttendees ? Math.round(((kpis?.uniqueMemberAttendees ?? 0) / totalAttendees) * 100) : 0;
  const growth = kpis?.incomeGrowthPct ?? 0;
  const genderTotal = genderChartData.reduce((s, g) => s + g.count, 0);
  const periodLabel = periodOptions.find((p) => p.value === quickPeriod)?.label.toLowerCase();

  const quickLinks = [
    { label: "Members", href: "/admin/super/members", icon: Users, tone: "var(--chart-1)" },
    { label: "Events", href: "/admin/super/events", icon: CalendarDays, tone: "var(--chart-2)" },
    { label: "Regions", href: "/admin/super/regions", icon: Globe, tone: "var(--chart-4)" },
    { label: "Finances", href: "/admin/super/finances", icon: Banknote, tone: "var(--chart-5)" },
  ];

  const Tile = ({ icon: Icon, label, value, sub, tone }: { icon: any; label: string; value: React.ReactNode; sub: string; tone: string }) => (
    <div className="relative min-w-0 overflow-hidden rounded-2xl border border-border bg-card p-4">
      <div className="pointer-events-none absolute -right-10 -top-10 h-24 w-24 rounded-full blur-2xl" style={{ background: `color-mix(in oklab, ${tone} 18%, transparent)` }} />
      <span className="relative grid h-8 w-8 place-items-center rounded-xl" style={{ background: `color-mix(in oklab, ${tone} 15%, transparent)`, color: tone }}><Icon className="h-4 w-4" /></span>
      <p className="relative mt-2 font-heading text-2xl font-bold leading-none text-foreground">{value}</p>
      <p className="relative mt-1 truncate text-xs font-medium text-foreground">{label}</p>
      <p className="relative truncate text-[11px] text-muted-foreground">{sub}</p>
    </div>
  );

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-7xl space-y-5 pb-24 lg:pb-8">
        {dataErrorNotice}

        {/* Filters — apply to the whole page */}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <SearchBar value={searchQuery} onChange={setSearchQuery} placeholder="Search events…" />
            {quickPeriod === "custom" && (
              <Popover>
                <PopoverTrigger asChild>
                  <button type="button" aria-label="Pick dates" className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border bg-card text-foreground hover:bg-muted">
                    <CalendarIcon className="h-5 w-5" />
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="end">
                  <Calendar mode="range" selected={{ from: customRange.from, to: customRange.to }}
                    onSelect={(range) => setCustomRange({ from: range?.from, to: range?.to })}
                    numberOfMonths={1} className="pointer-events-auto" />
                </PopoverContent>
              </Popover>
            )}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Select value={regionId} onValueChange={setRegionId}>
              <SelectTrigger className="h-11 rounded-full border-border bg-card px-4 text-sm font-semibold">
                <span className="flex min-w-0 items-center gap-2"><Globe className="h-4 w-4 shrink-0 text-primary" /><SelectValue /></span>
              </SelectTrigger>
              <SelectContent className="rounded-2xl">
                <SelectItem value="all">All regions</SelectItem>
                {(regions || []).map((r) => (
                  <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="grid grid-cols-2 gap-1 rounded-full border border-border bg-muted/50 p-1">
              {[{ v: "regional", l: "Regional events" }, { v: "dcg", l: "DCG events" }].map((o) => (
                <button key={o.v} type="button" onClick={() => setEventType(o.v)}
                  className={cn("rounded-full py-2 text-sm font-semibold transition",
                    eventType === o.v ? "bg-primary text-primary-foreground shadow" : "text-muted-foreground hover:text-foreground")}>
                  {o.l}
                </button>
              ))}
            </div>
          </div>
          <ChipRow value={quickPeriod} onChange={setQuickPeriod} options={periodOptions} />
          {quickPeriod === "custom" && customRange.from && (
            <p className="px-1 text-xs text-muted-foreground">
              {format(customRange.from, "dd/MM/yyyy")}{customRange.to ? ` – ${format(customRange.to, "dd/MM/yyyy")}` : ""}
            </p>
          )}
        </div>

        {/* Hero + KPIs */}
        <div className="grid gap-3 lg:grid-cols-3">
          <div className="lg:col-span-1">
            <HeroCard
              eyebrow={`${selectedRegionName} · ${isDcg ? "DCG" : "Regional"} reach`}
              value={totalAttendees}
              sub={`${kpis?.uniqueMemberAttendees ?? 0} members · ${kpis?.uniqueVisitorAttendees ?? 0} visitors · ${kpis?.uniqueChildAttendees ?? 0} children`}
              ring={targetMissing ? memberShare : Math.min(targetPct, 100)}
              ringLabel={targetMissing ? "Members" : "Target"}
            >
              <p className="text-xs opacity-85">{targetMissing ? "Unique people who attended in this period" : targetSub}</p>
            </HeroCard>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:col-span-2">
            <Tile icon={isDcg ? UsersRound : CalendarDays} label={isDcg ? "DCG events" : "Regional events"}
              value={isDcg ? kpis?.dcgEventsCount ?? 0 : kpis?.regionalEventsCount ?? 0}
              sub={`Avg ${isDcg ? kpis?.avgDcgAttendees ?? 0 : kpis?.avgRegionalAttendees ?? 0} attending`} tone="var(--chart-2)" />
            <RingTile icon={Target} label="Attendance target" value={targetMissing ? "—" : `${targetPct}%`}
              ring={targetMissing ? undefined : Math.min(targetPct, 100)} tone="var(--chart-1)" />
            <RingTile icon={Heart} label="Discipleship success" value={`${kpis?.successRate ?? 0}%`}
              ring={kpis?.successRate ?? 0} tone="var(--chart-4)" />
            <Tile icon={Baby} label="Children" value={kpis?.uniqueChildAttendees ?? 0} sub="Attended this period" tone="var(--chart-3)" />
          </div>
        </div>

        {/* On-file totals */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tile icon={Users} label="Members on file" value={kpis?.memberCount ?? 0} sub={`${kpis?.adultGrowth ?? 0}% new vs last 30 days`} tone="var(--chart-1)" />
          <Tile icon={Users} label="Visitors on file" value={kpis?.visitorCount ?? 0} sub="Adults not yet members" tone="var(--chart-2)" />
          <Tile icon={Baby} label="Children on file" value={kpis?.totalChildren ?? 0} sub={`${kpis?.childGrowth ?? 0}% new vs last 30 days`} tone="var(--chart-3)" />
          <Tile icon={UsersRound} label="DCG members" value={kpis?.dcgTotalMembers ?? 0} sub={`${kpis?.dcgAdults ?? 0} adults · ${kpis?.dcgChildren ?? 0} children`} tone="var(--chart-4)" />
        </div>

        {/* Quick actions */}
        <div className="grid grid-cols-4 gap-2 sm:gap-3">
          {quickLinks.map((a) => (
            <Link key={a.href} to={a.href} className="group flex flex-col items-center gap-1.5 rounded-2xl border border-border bg-card p-3 text-center transition hover:-translate-y-0.5 hover:shadow-md">
              <span className="grid h-10 w-10 place-items-center rounded-full" style={{ background: `color-mix(in oklab, ${a.tone} 15%, transparent)`, color: a.tone }}>
                <a.icon className="h-5 w-5" />
              </span>
              <span className="truncate text-[11px] font-semibold text-foreground sm:text-xs">{a.label}</span>
            </Link>
          ))}
        </div>

        {/* Trend */}
        <section className="rounded-3xl border border-border bg-card p-4 sm:p-6">
          <div className="mb-3 flex items-end justify-between gap-2">
            <div>
              <h3 className="font-heading text-lg font-semibold text-foreground">Attendance rhythm</h3>
              <p className="text-xs text-muted-foreground">Weekly unique attendees · {selectedRegionName} · last {periodLabel}</p>
            </div>
            {kpis && kpis.targetMembers > 0 && <span className="rounded-full bg-destructive/10 px-2.5 py-1 text-[11px] font-semibold text-destructive">Target {kpis.targetMembers}</span>}
          </div>
          {trendChartData.length > 0 ? (
            <div className="h-[240px] sm:h-[320px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendChartData} margin={{ top: 10, right: 4, left: -20, bottom: 0 }}>
                  <defs>
                    {["1", "2", "3"].map((n) => (
                      <linearGradient key={n} id={`sgrad${n}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={`var(--chart-${n})`} stopOpacity={0.35} />
                        <stop offset="95%" stopColor={`var(--chart-${n})`} stopOpacity={0} />
                      </linearGradient>
                    ))}
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.4} vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} minTickGap={16} />
                  <YAxis tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip content={({ active, payload, label }) => {
                    if (!active || !payload?.length) return null;
                    const total = payload.reduce((s, p: any) => s + (Number(p.value) || 0), 0);
                    return (
                      <div className="rounded-xl border border-border bg-card px-3 py-2 text-xs shadow-lg">
                        <p className="mb-1 font-semibold text-foreground">Week of {label}</p>
                        {payload.map((p: any) => <p key={p.dataKey} style={{ color: p.color }}>{p.dataKey}: {p.value}</p>)}
                        <p className="mt-1 border-t border-border pt-1 font-semibold text-foreground">Total: {total}</p>
                      </div>
                    );
                  }} />
                  {kpis && kpis.targetMembers > 0 && <ReferenceLine y={kpis.targetMembers} stroke="var(--destructive)" strokeDasharray="6 4" />}
                  <Area type="monotone" dataKey="Members" stroke="var(--chart-1)" fill="url(#sgrad1)" strokeWidth={2.5} dot={false} />
                  <Area type="monotone" dataKey="Regular Visitors" stroke="var(--chart-2)" fill="url(#sgrad2)" strokeWidth={2.5} dot={false} />
                  <Area type="monotone" dataKey="Children" stroke="var(--chart-3)" fill="url(#sgrad3)" strokeWidth={2.5} dot={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="grid h-[200px] place-items-center text-sm text-muted-foreground">No attendance in this period</div>
          )}
          <div className="mt-3 flex flex-wrap gap-3 text-[11px] font-medium text-muted-foreground">
            {[["Members", "1"], ["Visitors", "2"], ["Children", "3"]].map(([l, n]) => (
              <span key={l} className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: `var(--chart-${n})` }} />{l}</span>
            ))}
          </div>
        </section>

        <div className="grid gap-3 lg:grid-cols-3">
          <section className="rounded-3xl border border-border bg-card p-4 sm:p-6 lg:col-span-2">
            <h3 className="font-heading text-lg font-semibold text-foreground">People mix</h3>
            <p className="mb-4 text-xs text-muted-foreground">{genderTotal} people on file by gender and age</p>
            <div className="space-y-3">
              {genderChartData.map((g) => {
                const pct = genderTotal ? Math.round((g.count / genderTotal) * 100) : 0;
                return (
                  <div key={g.name}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-medium text-foreground">{g.name}</span>
                      <span className="text-muted-foreground"><b className="text-foreground">{g.count}</b> · {pct}%</span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full transition-all duration-700" style={{ width: `${pct}%`, background: g.fill }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="rounded-3xl border border-border bg-card p-4 sm:p-6">
            <h3 className="font-heading text-lg font-semibold text-foreground">Giving snapshot</h3>
            <p className="mb-4 text-xs text-muted-foreground">{selectedRegionName} · last {periodLabel}</p>
            <div className="flex items-center gap-4">
              <Ring value={kpis?.fundraisingTargetPct ?? 0} size={80} tone="var(--chart-5)" />
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Fundraising</p>
                <p className="text-sm font-semibold text-foreground">of all campaign goals</p>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2">
              <div className="rounded-2xl bg-muted/50 p-3">
                <HandCoins className="h-4 w-4 text-primary" />
                <p className="mt-1 font-heading text-xl font-bold text-foreground">{kpis?.uniqueGivers ?? 0}</p>
                <p className="text-[10px] text-muted-foreground">Givers</p>
              </div>
              <div className="rounded-2xl bg-muted/50 p-3">
                <Banknote className="h-4 w-4 text-primary" />
                <p className="mt-1 font-heading text-xl font-bold text-foreground">{kpis?.uniqueTithers ?? 0}</p>
                <p className="text-[10px] text-muted-foreground">Tithers</p>
              </div>
              <div className="rounded-2xl bg-muted/50 p-3">
                {growth >= 0 ? <TrendingUp className="h-4 w-4 text-primary" /> : <TrendingDown className="h-4 w-4 text-destructive" />}
                <p className={cn("mt-1 font-heading text-xl font-bold", growth >= 0 ? "text-foreground" : "text-destructive")}>{growth > 0 ? "+" : ""}{growth}%</p>
                <p className="text-[10px] text-muted-foreground">Income</p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

export default SuperDashboard;
