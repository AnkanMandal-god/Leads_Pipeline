import React from "react";
import { Link } from "wouter";
import { useGetLeadsStats, getGetLeadsStatsQueryKey } from "@workspace/api-client-react";
import { PIPELINE_STATUSES, getStatusLabel } from "@/lib/constants";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowRight, ChevronRight, Target } from "lucide-react";

const PIPELINE_FLOW = [
  {
    id: "10_Raw_Scraped",
    label: "Raw Scraped",
    desc: "Ingested from Google Maps",
    color: "border-gray-400 text-gray-600",
    dot: "bg-gray-400",
  },
  {
    id: "20_Audit_Passed",
    label: "Audit Passed",
    desc: "Slow mobile site confirmed via PageSpeed",
    color: "border-blue-400 text-blue-600",
    dot: "bg-blue-400",
  },
  {
    id: "30_Ready_for_Outreach",
    label: "Ready for Outreach",
    desc: "Contact enriched via Apollo",
    color: "border-primary text-primary",
    dot: "bg-primary",
  },
];

const SIDE_STAGES = [
  {
    id: "00_Discarded",
    label: "Discarded",
    desc: "Site too fast (score ≥ threshold)",
    color: "border-red-400 text-red-600",
    dot: "bg-red-400",
  },
  {
    id: "99_Manual_Review",
    label: "Manual Review",
    desc: "API error / inconclusive result",
    color: "border-yellow-400 text-yellow-600",
    dot: "bg-yellow-400",
  },
];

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

      {/* Pipeline flow diagram */}
      <div className="border border-border bg-card p-6 space-y-4">
        <h2 className="font-mono text-xs uppercase tracking-wider text-muted-foreground">Pipeline Flow</h2>
        <div className="flex flex-col md:flex-row items-start md:items-center gap-2">
          {PIPELINE_FLOW.map((stage, i) => (
            <React.Fragment key={stage.id}>
              <Link
                href={`/leads?status=${stage.id}`}
                className={`flex-1 min-w-0 border-2 p-3 hover:opacity-80 transition-opacity ${stage.color}`}
              >
                <div className="flex items-center gap-2 mb-1">
                  <div className={`h-2 w-2 rounded-full flex-shrink-0 ${stage.dot}`} />
                  <span className="font-mono text-xs font-bold uppercase tracking-wider truncate">{stage.label}</span>
                  <span className="ml-auto font-mono font-bold text-lg tabular-nums flex-shrink-0">
                    {isLoading ? <Skeleton className="h-5 w-6 inline-block" /> : (stats[stage.id] ?? 0)}
                  </span>
                </div>
                <p className="text-xs font-mono opacity-70 leading-snug pl-4">{stage.desc}</p>
              </Link>
              {i < PIPELINE_FLOW.length - 1 && (
                <ChevronRight className="h-5 w-5 text-muted-foreground flex-shrink-0 hidden md:block" />
              )}
            </React.Fragment>
          ))}

          <div className="hidden md:flex flex-col gap-1 ml-2">
            {SIDE_STAGES.map((stage) => (
              <Link
                key={stage.id}
                href={`/leads?status=${stage.id}`}
                className={`border-2 px-3 py-2 hover:opacity-80 transition-opacity ${stage.color}`}
              >
                <div className="flex items-center gap-2">
                  <div className={`h-2 w-2 rounded-full flex-shrink-0 ${stage.dot}`} />
                  <span className="font-mono text-xs font-bold uppercase tracking-wider">{stage.label}</span>
                  <span className="ml-auto font-mono font-bold text-sm tabular-nums">
                    {isLoading ? "-" : (stats[stage.id] ?? 0)}
                  </span>
                </div>
                <p className="text-xs font-mono opacity-70 leading-snug pl-4">{stage.desc}</p>
              </Link>
            ))}
          </div>
        </div>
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
              Leads waiting for manual review or ready for outreach. Keep the pipeline flowing.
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
