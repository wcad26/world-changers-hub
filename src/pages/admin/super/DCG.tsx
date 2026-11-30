import React, { useMemo, useState } from "react";
import { Globe, MapPin, Clock, Users, CheckCircle, XCircle, Search } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAllDcgs, DcgWithRegionAndLeader } from "@/hooks/useAllDcgs";
import { useAllRegions } from "@/hooks/useAllRegions";
import { HeroCard, RingTile, SearchBar, ChipRow, StatusPill } from "@/components/admin/regional/RegionalUI";
import { EmptyState } from "@/components/member/MemberUI";

type StatusFilter = "all" | "active" | "inactive";

const formatMeetingTime = (time: string | null) => {
  if (!time) return "N/A";
  const [hour, minute] = time.split(":");
  const date = new Date();
  date.setHours(parseInt(hour, 10));
  date.setMinutes(parseInt(minute, 10));
  return date.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
};

const SuperDCG: React.FC = () => {
  const { data: dcgs, isLoading } = useAllDcgs();
  const { data: regions } = useAllRegions();

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [regionFilter, setRegionFilter] = useState("all");

  const regionName = regionFilter === "all" ? "All regions" : ((regions || []).find((r: any) => r.id === regionFilter)?.name || "Region");

  const filteredDcgs = useMemo(() => {
    const q = searchTerm.toLowerCase();
    return (dcgs || []).filter((dcg: DcgWithRegionAndLeader) => {
      if (regionFilter !== "all" && dcg.region_id !== regionFilter) return false;
      const leader = dcg.leader?.profiles;
      const leaderName = leader ? `${(leader.last_name || "")} ${(leader.first_name || "")}`.toLowerCase() : "";
      const searchMatch = !q ||
        dcg.name.toLowerCase().includes(q) ||
        leaderName.includes(q) ||
        (dcg.location || "").toLowerCase().includes(q);
      const statusMatch = statusFilter === "all" || (statusFilter === "active" ? dcg.is_active : !dcg.is_active);
      return searchMatch && statusMatch;
    });
  }, [dcgs, searchTerm, statusFilter, regionFilter]);

  const scopedDcgs = useMemo(
    () => (dcgs || []).filter((d: DcgWithRegionAndLeader) => regionFilter === "all" || d.region_id === regionFilter),
    [dcgs, regionFilter],
  );

  const totalDcgs = scopedDcgs.length;
  const activeDcgs = scopedDcgs.filter((d: DcgWithRegionAndLeader) => d.is_active).length;
  const totalMembers = scopedDcgs.reduce((sum: number, d: DcgWithRegionAndLeader) => sum + (d.member_count || 0), 0);
  const avgMembersPerDcg = totalDcgs > 0 ? Math.round(totalMembers / totalDcgs) : 0;

  const getLeaderName = (dcg: DcgWithRegionAndLeader) => {
    const p = dcg.leader?.profiles;
    if (!p) return "N/A";
    return `${p.last_name || ""} ${p.first_name || ""}`.trim() || "N/A";
  };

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
          <ChipRow<StatusFilter> value={statusFilter} onChange={setStatusFilter} options={[
            { value: "all", label: "All", count: totalDcgs },
            { value: "active", label: "Active", count: activeDcgs },
            { value: "inactive", label: "Inactive", count: totalDcgs - activeDcgs },
          ]} />
        </div>

        <HeroCard
          eyebrow={`${regionName} · DCG network`}
          value={isLoading ? "…" : totalDcgs.toLocaleString()}
          sub={`${activeDcgs} active · ${totalMembers.toLocaleString()} members · avg ${avgMembersPerDcg} per group`}
          ring={totalDcgs > 0 ? Math.min(100, Math.round((activeDcgs / totalDcgs) * 100)) : undefined}
          ringLabel="Active"
        />
        <div className="grid grid-cols-2 gap-3">
          <RingTile icon={CheckCircle} label="Active groups" value={activeDcgs} tone="var(--chart-2)"
            active={statusFilter === "active"} onClick={() => setStatusFilter(statusFilter === "active" ? "all" : "active")} />
          <RingTile icon={XCircle} label="Inactive groups" value={totalDcgs - activeDcgs} tone="var(--chart-4)"
            active={statusFilter === "inactive"} onClick={() => setStatusFilter(statusFilter === "inactive" ? "all" : "inactive")} />
        </div>

        <SearchBar value={searchTerm} onChange={setSearchTerm} placeholder="Search DCGs by name, leader, or location" />

        <p className="px-1 text-xs font-medium text-muted-foreground">Showing {filteredDcgs.length} DCGs · {regionName}</p>

        {isLoading ? (
          <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-20 animate-pulse rounded-2xl bg-muted" />)}</div>
        ) : filteredDcgs.length === 0 ? (
          <EmptyState icon={Search} title="No DCGs found" hint="Try another region, status or search." />
        ) : (
          <>
            {/* Mobile / tablet card list */}
            <ul className="space-y-2 lg:hidden">
              {filteredDcgs.map((dcg: DcgWithRegionAndLeader) => (
                <li key={dcg.id}>
                  <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-border bg-card p-4">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-primary/20 to-secondary/30 font-heading text-sm font-bold text-primary">
                      {dcg.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-semibold text-foreground">{dcg.name}</p>
                        <StatusPill status={dcg.is_active ? "active" : "inactive"} />
                      </div>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {getLeaderName(dcg)} · {dcg.member_count || 0} members · {dcg.regions?.name || "No region"}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
                        {dcg.location && <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" />{dcg.location}</span>}
                        <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" />{dcg.meeting_day || "N/A"}, {formatMeetingTime(dcg.meeting_time)}</span>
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
                    <TableHead>Name</TableHead>
                    <TableHead>Region</TableHead>
                    <TableHead>Leader</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead>Members</TableHead>
                    <TableHead>Meeting Schedule</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredDcgs.map((dcg: DcgWithRegionAndLeader) => (
                    <TableRow key={dcg.id}>
                      <TableCell className="font-medium">{dcg.name}</TableCell>
                      <TableCell className="text-muted-foreground">{dcg.regions?.name || "—"}</TableCell>
                      <TableCell>{getLeaderName(dcg)}</TableCell>
                      <TableCell>{dcg.location || "N/A"}</TableCell>
                      <TableCell>{dcg.member_count || 0}</TableCell>
                      <TableCell className="text-muted-foreground">{dcg.meeting_day || "N/A"}, {formatMeetingTime(dcg.meeting_time)}</TableCell>
                      <TableCell><StatusPill status={dcg.is_active ? "active" : "inactive"} /></TableCell>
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

export default SuperDCG;
