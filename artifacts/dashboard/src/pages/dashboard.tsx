import React from "react";
import { Link } from "wouter";
import { useGetLeadsStats, getGetLeadsStatsQueryKey } from "@workspace/api-client-react";
import { PIPELINE_STATUSES, getStatusLabel } from "@/lib/constants";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowRight, BarChart3, Target } from "lucide-react";

export default function Dashboard() {
  const { data, isLoading } = useGetLeadsStats({
    query: {
      queryKey: getGetLeadsStatsQueryKey()
    }
  });

  const stats = data?.stats || {};
  const totalLeads = Object.values(stats).reduce((a, b) => a + b, 0);

  return (
    <div className="p-8 max-w-7xl mx-auto w-full space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-mono uppercase">Pipeline Overview</h1>
          <p className="text-muted-foreground mt-1 font-mono text-sm">Live monitoring of outbound lead progression.</p>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-right">
            <div className="text-3xl font-bold font-mono text-primary">{isLoading ? "-" : totalLeads}</div>
            <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Total Leads In System</div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        {PIPELINE_STATUSES.map((status) => {
          const count = stats[status.id] || 0;
          return (
            <Card key={status.id} className="border-border rounded-none shadow-none flex flex-col">
              <CardHeader className="p-4 pb-2">
                <CardTitle className="text-xs font-mono uppercase tracking-wider text-muted-foreground truncate" title={status.label}>
                  {status.label}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0 flex-1 flex flex-col justify-between">
                {isLoading ? (
                  <Skeleton className="h-10 w-20 mb-4" />
                ) : (
                  <div className="text-4xl font-bold font-mono tracking-tighter mb-4">{count}</div>
                )}
                <Link 
                  href={`/leads?status=${status.id}`}
                  className="inline-flex items-center text-xs font-mono text-primary hover:underline uppercase"
                >
                  View Leads <ArrowRight className="ml-1 h-3 w-3" />
                </Link>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <Card className="border-border rounded-none shadow-none bg-secondary text-secondary-foreground">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-mono text-sm uppercase tracking-wider">
              <Target className="h-4 w-4 text-primary" />
              Action Required
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-secondary-foreground/80 mb-6 max-w-sm">
              You have leads waiting for manual review or ready for outreach. Action them to keep the pipeline flowing.
            </p>
            <div className="flex gap-4">
              <Link 
                href="/leads?status=30_Ready_for_Outreach" 
                className="bg-primary text-primary-foreground px-4 py-2 text-sm font-mono font-bold uppercase tracking-wider hover:bg-primary/90 transition-colors"
              >
                Start Outreach
              </Link>
              <Link 
                href="/leads?status=99_Manual_Review" 
                className="border border-secondary-foreground/20 px-4 py-2 text-sm font-mono hover:bg-secondary-foreground/10 transition-colors"
              >
                Review Errored
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
