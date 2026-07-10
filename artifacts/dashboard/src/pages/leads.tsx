import React, { useState } from "react";
import { Link, useLocation } from "wouter";
import { useListLeads, useUpdateLead, getListLeadsQueryKey, getGetLeadsStatsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { PIPELINE_STATUSES, getStatusLabel, getStatusColor } from "@/lib/constants";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Search, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function Leads() {
  const searchParams = new URLSearchParams(window.location.search);
  const initialStatus = searchParams.get("status") || "all";
  
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [searchQuery, setSearchQuery] = useState("");
  
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const queryParams = {
    ...(statusFilter !== "all" && { status: statusFilter }),
    ...(searchQuery && { search: searchQuery })
  };

  const { data, isLoading } = useListLeads(queryParams, {
    query: {
      queryKey: getListLeadsQueryKey(queryParams)
    }
  });

  const updateLead = useUpdateLead();

  const handleStatusChange = (id: number, newStatus: string) => {
    updateLead.mutate({ id, data: { pipeline_status: newStatus } }, {
      onSuccess: () => {
        toast({ title: "Status updated", description: "Lead pipeline status has been updated." });
        queryClient.invalidateQueries({ queryKey: getListLeadsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetLeadsStatsQueryKey() });
      },
      onError: () => {
        toast({ title: "Error", description: "Failed to update lead status.", variant: "destructive" });
      }
    });
  };

  return (
    <div className="p-8 max-w-[1600px] mx-auto w-full space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-border pb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight font-mono uppercase">Leads Database</h1>
          <p className="text-muted-foreground mt-1 font-mono text-sm">Manage and review all prospect records.</p>
        </div>
        
        <div className="flex items-center gap-4 w-full md:w-auto">
          <div className="relative w-full md:w-64">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Search domains or names..."
              className="pl-9 font-mono text-sm rounded-none border-border focus-visible:ring-primary"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[200px] font-mono text-sm rounded-none border-border">
              <SelectValue placeholder="Filter by status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="font-mono text-sm">All Statuses</SelectItem>
              {PIPELINE_STATUSES.map(s => (
                <SelectItem key={s.id} value={s.id} className="font-mono text-sm">{s.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="border border-border bg-card overflow-hidden">
        <Table>
          <TableHeader className="bg-muted/50">
            <TableRow>
              <TableHead className="font-mono uppercase text-xs">Business</TableHead>
              <TableHead className="font-mono uppercase text-xs">Scores (D/M)</TableHead>
              <TableHead className="font-mono uppercase text-xs">Contact</TableHead>
              <TableHead className="font-mono uppercase text-xs w-[250px]">Status</TableHead>
              <TableHead className="font-mono uppercase text-xs text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={5} className="h-32 text-center text-muted-foreground font-mono">
                  <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2" />
                  LOADING DATA...
                </TableCell>
              </TableRow>
            ) : data?.leads.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="h-32 text-center text-muted-foreground font-mono">
                  NO LEADS FOUND MATCHING CRITERIA
                </TableCell>
              </TableRow>
            ) : (
              data?.leads.map((lead) => (
                <TableRow key={lead.id} className="group">
                  <TableCell>
                    <div className="font-medium text-foreground">{lead.business_name}</div>
                    <a href={lead.website_url || "#"} target="_blank" rel="noreferrer" className="text-xs font-mono text-muted-foreground hover:text-primary transition-colors truncate block max-w-[200px]">
                      {lead.website_url || "No website"}
                    </a>
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-2 font-mono text-sm">
                      <span className={lead.desktop_speed_score && lead.desktop_speed_score < 50 ? "text-destructive font-bold" : ""}>
                        {lead.desktop_speed_score || "--"}
                      </span>
                      <span className="text-muted-foreground">/</span>
                      <span className={lead.mobile_speed_score && lead.mobile_speed_score < 50 ? "text-destructive font-bold" : ""}>
                        {lead.mobile_speed_score || "--"}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="text-sm">{lead.contact_name || "--"}</div>
                    <div className="text-xs font-mono text-muted-foreground truncate max-w-[200px]">{lead.contact_email || "--"}</div>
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
                        {PIPELINE_STATUSES.map(s => (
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
              ))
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
