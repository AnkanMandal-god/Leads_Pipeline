import React, { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { useListLeads, useUpdateLead, getListLeadsQueryKey, getGetLeadsStatsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { PIPELINE_STATUSES, getStatusLabel, getStatusColor, OUTREACH_MODES, getOutreachModeLabel } from "@/lib/constants";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Search, Loader2, Globe, GlobeLock, ChevronRight } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const STAGE_FLOW = [
  { id: "10_Raw_Scraped", label: "Raw Scraped", desc: "Just scraped from Maps", color: "bg-gray-500" },
  { id: "20_Audit_Passed", label: "Audit Passed", desc: "Slow site confirmed", color: "bg-blue-500" },
  { id: "30_Ready_for_Outreach", label: "Ready for Outreach", desc: "Contact found", color: "bg-orange-500" },
  { id: "00_Discarded", label: "Discarded", desc: "Site too fast / no fit", color: "bg-red-500" },
  { id: "99_Manual_Review", label: "Manual Review", desc: "Needs human action", color: "bg-yellow-500" },
];

type Batch = { id: number; query: string; location: string; scraped_at: string; lead_count: number };

export default function Leads() {
  const searchParams = new URLSearchParams(window.location.search);
  const initialStatus = searchParams.get("status") || "all";

  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [searchQuery, setSearchQuery] = useState("");
  const [websiteFilter, setWebsiteFilter] = useState("all");
  const [contactFilter, setContactFilter] = useState("all");
  const [batchFilter, setBatchFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [outreachModeFilter, setOutreachModeFilter] = useState("all");
  const [batches, setBatches] = useState<Batch[]>([]);

  const queryClient = useQueryClient();
  const { toast } = useToast();

  // Load scrape batches for filter dropdown
  useEffect(() => {
    fetch("/api/batches")
      .then((r) => r.json())
      .then((d) => setBatches(d.batches || []))
      .catch(() => {});
  }, []);

  const queryParams = {
    ...(statusFilter !== "all" && { status: statusFilter }),
    ...(searchQuery && { search: searchQuery }),
    ...(websiteFilter !== "all" && { has_website: websiteFilter as "true" | "false" }),
    ...(contactFilter !== "all" && { has_contact: contactFilter as "true" | "false" }),
    ...(batchFilter !== "all" && { batch_id: parseInt(batchFilter) }),
    ...(categoryFilter.trim() && { business_category: categoryFilter }),
  };

  const { data, isLoading } = useListLeads(queryParams, {
    query: { queryKey: getListLeadsQueryKey(queryParams) },
  });

  const updateLead = useUpdateLead();

  const handleStatusChange = (id: number, newStatus: string) => {
    updateLead.mutate(
      { id, data: { pipeline_status: newStatus } },
      {
        onSuccess: () => {
          toast({ title: "Stage updated", description: `Lead moved to ${getStatusLabel(newStatus)}.` });
          queryClient.invalidateQueries({ queryKey: getListLeadsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetLeadsStatsQueryKey() });
        },
        onError: () => {
          toast({ title: "Error", description: "Failed to update lead status.", variant: "destructive" });
        },
      },
    );
  };

  // Client-side outreach mode filter (API doesn't support it directly)
  const leads = (data?.leads || []).filter((l) => {
    if (outreachModeFilter === "all") return true;
    if (outreachModeFilter === "none") return !l.outreach_mode || l.outreach_mode === "none";
    return l.outreach_mode === outreachModeFilter;
  });

  const hasActiveFilter =
    statusFilter !== "all" ||
    websiteFilter !== "all" ||
    contactFilter !== "all" ||
    batchFilter !== "all" ||
    categoryFilter ||
    outreachModeFilter !== "all" ||
    searchQuery;

  return (
    <div className="p-8 max-w-[1600px] mx-auto w-full space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-border pb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight font-mono uppercase">Leads Database</h1>
          <p className="text-muted-foreground mt-1 font-mono text-sm">Manage and review all prospect records.</p>
        </div>
        <div className="font-mono text-right">
          <div className="text-2xl font-bold text-primary">{data?.total ?? "–"}</div>
          <div className="text-xs text-muted-foreground uppercase tracking-wider">matching records</div>
        </div>
      </div>

      {/* Pipeline stage quick-jump */}
      <div className="flex items-center gap-1 overflow-x-auto pb-1">
        <button
          onClick={() => setStatusFilter("all")}
          className={`flex-shrink-0 px-3 py-1.5 text-xs font-mono font-bold uppercase tracking-wider border transition-colors ${statusFilter === "all" ? "bg-foreground text-background border-foreground" : "border-border text-muted-foreground hover:text-foreground hover:border-foreground"}`}
        >
          All
        </button>
        {STAGE_FLOW.map((s, i) => (
          <React.Fragment key={s.id}>
            {i < 3 && <ChevronRight className="h-3 w-3 text-muted-foreground flex-shrink-0" />}
            <button
              onClick={() => setStatusFilter(s.id)}
              className={`flex-shrink-0 px-3 py-1.5 text-xs font-mono uppercase tracking-wider border transition-colors ${statusFilter === s.id ? "bg-foreground text-background border-foreground" : "border-border text-muted-foreground hover:text-foreground hover:border-foreground"}`}
              title={s.desc}
            >
              {s.label}
            </button>
          </React.Fragment>
        ))}
      </div>

      {/* Website bucket toggles */}
      <div className="flex items-center gap-2">
        <span className="font-mono text-xs text-muted-foreground uppercase tracking-wider mr-1">Website:</span>
        {[
          { id: "all", label: "All" },
          { id: "true", label: "Has Website" },
          { id: "false", label: "No Website" },
        ].map((opt) => (
          <button
            key={opt.id}
            onClick={() => setWebsiteFilter(opt.id)}
            className={`px-3 py-1 text-xs font-mono uppercase tracking-wider border transition-colors ${websiteFilter === opt.id ? "bg-foreground text-background border-foreground" : "border-border text-muted-foreground hover:text-foreground"}`}
          >
            {opt.id === "true" && <Globe className="h-3 w-3 inline mr-1" />}
            {opt.id === "false" && <GlobeLock className="h-3 w-3 inline mr-1" />}
            {opt.label}
          </button>
        ))}
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-64">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search name, domain, email…"
            className="pl-9 font-mono text-sm rounded-none border-border"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <Input
          type="text"
          placeholder="Business type…"
          className="w-[160px] font-mono text-xs rounded-none border-border"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
        />

        <Select value={contactFilter} onValueChange={setContactFilter}>
          <SelectTrigger className="w-[150px] font-mono text-xs rounded-none border-border">
            <SelectValue placeholder="Contact" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="font-mono text-xs">Any Contact</SelectItem>
            <SelectItem value="true" className="font-mono text-xs">Has Email</SelectItem>
            <SelectItem value="false" className="font-mono text-xs">No Email</SelectItem>
          </SelectContent>
        </Select>

        <Select value={outreachModeFilter} onValueChange={setOutreachModeFilter}>
          <SelectTrigger className="w-[160px] font-mono text-xs rounded-none border-border">
            <SelectValue placeholder="Outreach Mode" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="font-mono text-xs">Any Mode</SelectItem>
            {OUTREACH_MODES.map((m) => (
              <SelectItem key={m.id} value={m.id} className="font-mono text-xs">{m.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        {batches.length > 0 && (
          <Select value={batchFilter} onValueChange={setBatchFilter}>
            <SelectTrigger className="w-[200px] font-mono text-xs rounded-none border-border">
              <SelectValue placeholder="All Batches" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="font-mono text-xs">All Batches</SelectItem>
              {batches.map((b) => (
                <SelectItem key={b.id} value={String(b.id)} className="font-mono text-xs">
                  #{b.id} — {b.query} · {b.location}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        {hasActiveFilter && (
          <button
            onClick={() => {
              setStatusFilter("all");
              setWebsiteFilter("all");
              setContactFilter("all");
              setBatchFilter("all");
              setCategoryFilter("");
              setOutreachModeFilter("all");
              setSearchQuery("");
            }}
            className="text-xs font-mono text-muted-foreground hover:text-destructive transition-colors uppercase tracking-wider"
          >
            Clear filters
          </button>
        )}
      </div>

      <div className="border border-border bg-card overflow-hidden">
        <Table>
          <TableHeader className="bg-muted/50">
            <TableRow>
              <TableHead className="font-mono uppercase text-xs">Business</TableHead>
              <TableHead className="font-mono uppercase text-xs w-[80px]">Web</TableHead>
              <TableHead className="font-mono uppercase text-xs">Category</TableHead>
              <TableHead className="font-mono uppercase text-xs">Contact</TableHead>
              <TableHead className="font-mono uppercase text-xs">Outreach</TableHead>
              <TableHead className="font-mono uppercase text-xs w-[160px]">Stage</TableHead>
              <TableHead className="font-mono uppercase text-xs w-[40px]" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={7} className="h-32 text-center">
                  <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto" />
                </TableCell>
              </TableRow>
            ) : leads.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="h-32 text-center font-mono text-muted-foreground text-sm">
                  No leads match the current filters.
                </TableCell>
              </TableRow>
            ) : (
              leads.map((lead) => (
                <TableRow key={lead.id} className="hover:bg-muted/30">
                  <TableCell className="font-mono font-medium">
                    <Link href={`/leads/${lead.id}`} className="hover:text-primary transition-colors">
                      <div className="max-w-[240px] truncate">{lead.business_name}</div>
                      {lead.address && (
                        <div className="text-xs text-muted-foreground truncate max-w-[240px]">{lead.address}</div>
                      )}
                    </Link>
                  </TableCell>
                  <TableCell>
                    {lead.has_website ? (
                      <Globe className="h-4 w-4 text-green-600" />
                    ) : (
                      <GlobeLock className="h-4 w-4 text-muted-foreground" />
                    )}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {lead.business_category || "–"}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {lead.contact_email ? (
                      <div>
                        <div className="text-foreground truncate max-w-[160px]">{lead.contact_name || "—"}</div>
                        <div className="text-muted-foreground truncate max-w-[160px]">{lead.contact_email}</div>
                      </div>
                    ) : (
                      <span className="text-muted-foreground">No contact</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {lead.outreach_mode && lead.outreach_mode !== "none" ? (
                      <Badge variant="outline" className="font-mono text-xs rounded-none px-1.5 py-0">
                        {getOutreachModeLabel(lead.outreach_mode)}
                      </Badge>
                    ) : (
                      <span className="text-xs font-mono text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Select
                      value={lead.pipeline_status}
                      onValueChange={(v) => handleStatusChange(lead.id, v)}
                    >
                      <SelectTrigger
                        className={`h-7 rounded-none font-mono text-xs border px-2 ${getStatusColor(lead.pipeline_status)}`}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PIPELINE_STATUSES.map((s) => (
                          <SelectItem key={s.id} value={s.id} className="font-mono text-xs">
                            {s.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell>
                    <Link href={`/leads/${lead.id}`} className="text-muted-foreground hover:text-primary">
                      <ChevronRight className="h-4 w-4" />
                    </Link>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
