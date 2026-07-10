import React, { useState } from "react";
import { PIPELINE_STATUSES } from "@/lib/constants";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Download } from "lucide-react";

export default function Export() {
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const handleExport = () => {
    const params = new URLSearchParams();
    if (statusFilter !== "all") {
      params.append("status", statusFilter);
    }
    const url = `/api/leads/export${params.toString() ? `?${params.toString()}` : ""}`;
    window.open(url, "_blank");
  };

  return (
    <div className="p-8 max-w-3xl mx-auto w-full space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight font-mono uppercase">Export Data</h1>
        <p className="text-muted-foreground mt-1 font-mono text-sm">Download lead segments for external processing or mail merge.</p>
      </div>

      <Card className="rounded-none border-border shadow-none">
        <CardHeader className="bg-muted/30 border-b border-border">
          <CardTitle className="font-mono text-lg uppercase tracking-wider">CSV Generator</CardTitle>
          <CardDescription className="font-mono text-sm">Select a pipeline stage to export.</CardDescription>
        </CardHeader>
        <CardContent className="p-6 space-y-6">
          <div className="space-y-3">
            <label className="text-xs font-mono font-bold uppercase tracking-widest text-muted-foreground">Pipeline Stage</label>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full rounded-none font-mono border-border h-12">
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="font-mono">ALL STAGES</SelectItem>
                {PIPELINE_STATUSES.map((status) => (
                  <SelectItem key={status.id} value={status.id} className="font-mono">
                    {status.label.toUpperCase()}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="pt-4 border-t border-border">
            <Button 
              onClick={handleExport}
              className="w-full rounded-none h-14 font-mono uppercase font-bold tracking-widest text-base"
            >
              <Download className="mr-2 h-5 w-5" />
              Generate CSV
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
