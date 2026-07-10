import React, { useState } from "react";
import { Link, useLocation } from "wouter";
import { useListLeads, useUpdateLead, getListLeadsQueryKey, getGetLeadsStatsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { PIPELINE_STATUSES, getStatusLabel, getStatusColor } from "@/lib/constants";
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

export default function Leads() {
  const searchParams = new URLSearchParams(window.location.search);
  const initialStatus = searchParams.get("status") || "all";

  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [searchQuery, setSearchQuery] = useState("");
  const [websiteFilter, setWebsiteFilter] = useState("all");
  const [contactFilter, setContactFilter] = useState("all");

  const queryClient = useQueryClient();
  const { toast } = useToast();

  const queryParams = {
    ...(statusFilter !== "all" && { status: statusFilter }),
    ...(searchQuery && { search: searchQuery }),
    ...(websiteFilter !== "all" && { has_website: websiteFilter as "true" | "false" }),
    ...(contactFilter !== "all" && { has_contact: contactFilter as "true" | "false" }),
  };

  const { data, isLoading } = useListLeads(queryParams, {
    query: {
      queryKey: getListLeadsQueryKey(queryParams),
    },
  });

  const updateLead = useUpdateLead();

  const handleStatusChange = (id: number, newStatus: string) => {
    updateLead.mutate({ id, data: { pipeline_status: newStatus } }, {
      onSuccess: () => {
        toast({ title: "Stage updated", description: `Lead moved to ${getStatusLabel(newStatus)}.` });
        queryClient.invalidateQueries({ queryKey: getListLeadsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetLeadsStatsQueryKey() });
      },
      onError: () => {
        toast({ title: "Error", description: "Failed to update lead status.", variant: "destructive" });
      },
    });
  };

  const hasActiveFilter = statusFilter !== "all" || websiteFilter !== "all" || contactFilter !== "all" || searchQuery;

  return (
    <div className="p-8 max-w-[1600px] mx-auto w-full space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-border pb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight font-mono uppercase">Leads Database</h1>
          <p className="text-muted-foreground mt-1 font-mono text-sm">Manage and review all prospect records.</p>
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

      {/* Per-field filter bar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-64">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search name, domain, email…"
            className="pl-9 font-mono text-sm rounded-none border-border focus-visible:ring-primary"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <Select value={websiteFilter} onValueChange={setWebsiteFilter}>
          <SelectTrigger className="w-[160px] font-mono text-xs rounded-none border-border">
            <SelectValue placeholder="Website" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="font-mono text-xs">Any Website</SelectItem>
            <SelectItem value="true" className="font-mono text-xs">Has Website</SelectItem>
            <SelectItem value="false" className="font-mono text-xs">No Website</SelectItem>
          </SelectContent>
        </Select>

        <Select value={contactFilter} onValueChange={setContactFilter}>
          <SelectTrigger className="w-[160px] font-mono text-xs rounded-none border-border">
            <SelectValue placeholder="Contact" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="font-mono text-xs">Any Contact</SelectItem>
            <SelectItem value="true" className="font-mono text-xs">Has Email</SelectItem>
            <SelectItem value="false" className="font-mono text-xs">No Email</SelectItem>
          </SelectContent>
        </Select>

        {hasActiveFilter && (
          <button
            onClick={() => {
              setStatusFilter("all");
              setWebsiteFilter("all");
              setContactFilter("all");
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
              <TableHead className="font-mono uppercase text-xs w-[90px]">Website</TableHead>
              <TableHead className="font-mono uppercase text-xs w-[110px]">Scores (D/M)</TableHead>
              <TableHead className="font-mono uppercase text-xs">Contact</TableHead>
              <TableHead className="font-mono uppercase text-xs w-[240px]">Stage</TableHead>
              <TableHead className="font-mono uppercase text-xs text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="h-32 text-center text-muted-foreground font-mono">
                  <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2" />
                  LOADING DATA...
                </TableCell>
              </TableRow>
            ) : data?.leads.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-32 text-center text-muted-foreground font-mono">
                  NO LEADS FOUND MATCHING CRITERIA
                </TableCell>
              </TableRow>
            ) : (
              data?.leads.map((lead) => {
                const hasWebsite = !!(lead.website_url && lead.website_url.trim());
                return (
                  <TableRow key={lead.id} className="group">
                    <TableCell>
                      <div className="font-medium text-foreground">{lead.business_name}</div>
                      {hasWebsite ? (
                        <a
                          href={lead.website_url!}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-mono text-muted-foreground hover:text-primary transition-colors truncate block max-w-[200px]"
                        >
                          {lead.website_url}
                        </a>
                      ) : (
                        <span className="text-xs font-mono text-muted-foreground/50">No website</span>
                      )}
                    </TableCell>

                    {/* Has Website column */}
                    <TableCell>
                      {hasWebsite ? (
                        <span className="inline-flex items-center gap-1 text-xs font-mono text-emerald-600 font-bold">
                          <Globe className="h-3 w-3" /> YES
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-mono text-muted-foreground">
                          <GlobeLock className="h-3 w-3" /> NO
                        </span>
                      )}
                    </TableCell>

                    <TableCell>
                      <div className="flex gap-1.5 font-mono text-sm items-center">
                        <span className={lead.desktop_speed_score != null && lead.desktop_speed_score < 50 ? "text-destructive font-bold" : "text-muted-foreground"}>
                          {lead.desktop_speed_score ?? "--"}
                        </span>
                        <span className="text-muted-foreground/40">/</span>
                        <span className={lead.mobile_speed_score != null && lead.mobile_speed_score < 50 ? "text-destructive font-bold" : "text-muted-foreground"}>
                          {lead.mobile_speed_score ?? "--"}
                        </span>
                      </div>
                    </TableCell>

                    <TableCell>
                      <div className="text-sm">{lead.contact_name || "--"}</div>
                      <div className="text-xs font-mono text-muted-foreground truncate max-w-[180px]">{lead.contact_email || "--"}</div>
                    </TableCell>

                    <TableCell>
                      <Select
                        value={lead.pipeline_status}
                        onValueChange={(val) => handleStatusChange(lead.id, val)}
                      >
                        <SelectTrigger className={`h-8 text-xs font-mono rounded-none border-transparent hover:border-border transition-colors ${getStatusColor(lead.pipeline_status)}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <div className="px-2 py-1 text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Push to stage →</div>
                          {PIPELINE_STATUSES.map((s) => (
                            <SelectItem key={s.id} value={s.id} className="font-mono text-xs">
                              {s.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>

                    <TableCell className="text-right">
                      <Link
                        href={`/leads/${lead.id}`}
                        className="inline-flex items-center justify-center bg-secondary text-secondary-foreground px-3 py-1 text-xs font-mono font-bold uppercase tracking-wider hover:bg-primary hover:text-primary-foreground transition-colors"
                      >
                        Inspect
                      </Link>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {!isLoading && data && (
        <div className="text-xs font-mono text-muted-foreground uppercase text-right">
          Showing {data.leads.length} of {data.total} leads
        </div>
      )}
    </div>
  );
}
