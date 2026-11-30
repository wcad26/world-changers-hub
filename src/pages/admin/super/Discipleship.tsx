import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Globe, Heart, Clock, CheckCircle, UserPlus, ArrowRight } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { useAllRegions } from "@/hooks/useAllRegions";
import { HeroCard, RingTile, SearchBar, ChipRow, Initials, StatusPill } from "@/components/admin/regional/RegionalUI";
import { EmptyState } from "@/components/member/MemberUI";
import { format } from "date-fns";

type StatusFilter = "all" | "active" | "completed" | "transferred" | "inactive";

const SuperDiscipleship: React.FC = () => {
  const { data: regions } = useAllRegions();
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [regionFilter, setRegionFilter] = useState("all");

  // Global view: every discipleship relationship across all regions
  const { data: relationships, isLoading } = useQuery({
    queryKey: ["discipleship-relationships", "all"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("discipleship_relationships")
        .select(`
          *,
          mentor:mentor_id (
            id,
            member_id,
            profiles (first_name, last_name)
          ),
          disciple:disciple_id (
            id,
            member_id,
            profiles (first_name, last_name)
          )
        `)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as any[];
    },
  });

  const regionName = regionFilter === "all" ? "All regions" : ((regions || []).find((r: any) => r.id === regionFilter)?.name || "Region");
  const regionNameById = useMemo(
    () => new Map((regions || []).map((r: any) => [r.id, r.name] as const)),
    [regions],
  );

  const scopedRelationships = useMemo(
    () => (relationships || []).filter((r: any) => regionFilter === "all" || r.region_id === regionFilter),
    [relationships, regionFilter],
  );

  const relationshipIds = useMemo(() => scopedRelationships.map((r: any) => r.id).sort(), [scopedRelationships]);
  const { data: progressData } = useQuery({
    queryKey: ["discipleship-progress-kpi", relationshipIds.join(",")],
    queryFn: async () => {
      if (relationshipIds.length === 0) return [];
      const { data } = await supabase
        .from("discipleship_progress")
        .select("relationship_id, milestone")
        .in("relationship_id", relationshipIds);
      return data || [];
    },
    enabled: relationshipIds.length > 0,
  });

  const stats = useMemo(() => {
    const total = scopedRelationships.length;
    const active = scopedRelationships.filter((r: any) => r.status === "active").length;
    const completed = scopedRelationships.filter((r: any) => r.status === "completed").length;
    const successRelationships = new Set(
      (progressData || []).filter((p: any) => p.milestone === "became_member").map((p: any) => p.relationship_id),
    );
    const successRate = total > 0 ? Math.round((successRelationships.size / total) * 100) : 0;
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const recentCount = scopedRelationships.filter((r: any) => r.created_at && new Date(r.created_at) > thirtyDaysAgo).length;
    return { total, active, completed, successRate, recentCount };
  }, [scopedRelationships, progressData]);

  const filteredRelationships = useMemo(() => {
    const q = searchTerm.toLowerCase();
    return scopedRelationships.filter((r: any) => {
      const mentorName = `${r.mentor?.profiles?.last_name || ""} ${r.mentor?.profiles?.first_name || ""}`.toLowerCase();
      const discipleName = `${r.disciple?.profiles?.last_name || ""} ${r.disciple?.profiles?.first_name || ""}`.toLowerCase();
      const searchMatch = mentorName.includes(q) || discipleName.includes(q);
      const statusMatch = statusFilter === "all" || (r.status || "active") === statusFilter;
      return searchMatch && statusMatch;
    });
  }, [scopedRelationships, searchTerm, statusFilter]);

  const name = (p?: { last_name?: string | null; first_name?: string | null } | null) =>
    `${p?.last_name || ""} ${p?.first_name || ""}`.trim() || "Unknown";

  const activeRate = stats.total ? Math.round((stats.active / stats.total) * 100) : 0;
  const completedRate = stats.total ? Math.round((stats.completed / stats.total) * 100) : 0;
  const countBy = (s: string) => scopedRelationships.filter((r: any) => (r.status || "active") === s).length;

  return (
    <div className="h-full overflow-x-hidden">
      <div className="mx-auto min-w-0 max-w-7xl space-y-5 pb-24 lg:pb-8">
        {/* Multi-region filters */}
        <div className="space-y-2">
          <Select value={regionFilter} onValueChange={setRegionFilter}>
            <SelectTrigger className="h-11 rounded-full border-border bg-card px-4 text-sm font-semibold">
              <div className="flex min-w-0 items-center gap-2"><Globe className="h-4 w-4 shrink-0 text-primary" /><span className="truncate"><SelectValue placeholder="All regions" /></span></div>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All regions</SelectItem>
              {(regions || []).map((r: any) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {/* Hero + KPI tiles */}
        <div className="grid gap-3 lg:grid-cols-3">
          <div className="lg:col-span-1">
            <HeroCard eyebrow={`${regionName} · Discipleship`} value={isLoading ? "…" : stats.total}
              sub={`+${stats.recentCount} in the last 30 days`}
              ring={stats.successRate} ringLabel="Success" />
          </div>
          <div className="grid grid-cols-2 gap-3 lg:col-span-2">
            <RingTile icon={Clock} label="Active" value={stats.active} ring={activeRate} ringLabel="of all" tone="var(--chart-2)"
              active={statusFilter === "active"} onClick={() => setStatusFilter(statusFilter === "active" ? "all" : "active")} />
            <RingTile icon={CheckCircle} label="Completed" value={stats.completed} ring={completedRate} ringLabel="of all" tone="var(--chart-3)"
              active={statusFilter === "completed"} onClick={() => setStatusFilter(statusFilter === "completed" ? "all" : "completed")} />
          </div>
        </div>

        <SearchBar value={searchTerm} onChange={setSearchTerm} placeholder="Search mentors or disciples" />

        <ChipRow<StatusFilter> value={statusFilter} onChange={setStatusFilter} options={[
          { value: "all", label: "All", count: stats.total },
          { value: "active", label: "Active", count: countBy("active") },
          { value: "completed", label: "Completed", count: countBy("completed") },
          { value: "transferred", label: "Transferred", count: countBy("transferred") },
          { value: "inactive", label: "Inactive", count: countBy("inactive") },
        ]} />

        <p className="px-1 text-xs font-medium text-muted-foreground">Showing {filteredRelationships.length} relationships · {regionName}</p>

        {isLoading ? (
          <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-20 animate-pulse rounded-2xl bg-muted" />)}</div>
        ) : filteredRelationships.length === 0 ? (
          <EmptyState icon={Heart} title="No relationships found" hint="Try another region, status or search." />
        ) : (
          <>
            {/* Mobile / tablet cards */}
            <ul className="space-y-2 lg:hidden">
              {filteredRelationships.map((r: any) => (
                <li key={r.id}>
                  <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-border bg-card p-3">
                    <div className="relative shrink-0">
                      <Initials first={r.disciple?.profiles?.first_name} last={r.disciple?.profiles?.last_name} />
                      <span className="absolute -bottom-1 -right-1 rounded-full border-2 border-card">
                        <Initials size="sm" first={r.mentor?.profiles?.first_name} last={r.mentor?.profiles?.last_name} />
                      </span>
                    </div>
                    <div className="min-w-0 flex-1 pl-1">
                      <p className="truncate font-semibold text-foreground">{name(r.disciple?.profiles)}</p>
                      <p className="flex min-w-0 items-center gap-1 truncate text-xs text-muted-foreground">
                        <span className="shrink-0">Mentor</span><ArrowRight className="h-3 w-3 shrink-0" /><span className="truncate">{name(r.mentor?.profiles)}</span>
                      </p>
                      <div className="mt-1 flex items-center gap-2">
                        <StatusPill status={r.status || "active"} />
                        <span className="truncate text-[11px] text-muted-foreground">{regionNameById.get(r.region_id) || "No region"}</span>
                        {r.start_date && <span className="text-[11px] text-muted-foreground">Since {format(new Date(r.start_date), "dd/MM/yyyy")}</span>}
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            {/* Desktop table */}
            <div className="hidden overflow-hidden rounded-2xl border border-border bg-card lg:block">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead>Disciple</TableHead>
                    <TableHead>Mentor</TableHead>
                    <TableHead>Region</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Start date</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRelationships.map((r: any) => (
                    <TableRow key={r.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Initials size="sm" first={r.disciple?.profiles?.first_name} last={r.disciple?.profiles?.last_name} />
                          <span className="font-medium">{name(r.disciple?.profiles)}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Initials size="sm" first={r.mentor?.profiles?.first_name} last={r.mentor?.profiles?.last_name} />
                          <span>{name(r.mentor?.profiles)}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{regionNameById.get(r.region_id) || "—"}</TableCell>
                      <TableCell><StatusPill status={r.status || "active"} /></TableCell>
                      <TableCell className="text-muted-foreground">{r.start_date ? format(new Date(r.start_date), "dd/MM/yyyy") : "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default SuperDiscipleship;
