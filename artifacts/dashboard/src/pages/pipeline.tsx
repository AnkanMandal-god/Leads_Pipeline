import React, { useState, useEffect, useCallback, useRef } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Save, Loader2, Zap, RefreshCw, Globe, GlobeLock, Star, ChevronDown, ChevronRight } from "lucide-react";

const API = "";

// ── Types ────────────────────────────────────────────────────────────────────

type PipelineStages = {
  scraper_enabled: boolean;
  auditor_enabled: boolean;
  enricher_enabled: boolean;
  trigger_scrape: boolean;
};

type Runtime = {
  scraper_running: boolean;
  last_scrape_at: string | null;
};

type Batch = {
  id: number;
  query: string;
  location: string;
  limit_count: number;
  scraped_at: string;
  lead_count: number;
};

type Settings = {
  scraper: { query: string; location: string; limit: number };
  auditor: {
    mobile_pass_threshold: number;
    mobile_discard_threshold: number;
    openai_model: string;
    openai_max_tokens: number;
  };
  enricher: { target_titles: string[] };
  pipeline: {
    poll_interval_seconds: number;
    max_audit_concurrency: number;
    auditor_interval_seconds: number;
    enricher_interval_seconds: number;
  };
};

type AuditLead = {
  id: number;
  business_name: string;
  website_url: string | null;
  address: string | null;
  mobile_speed_score: number | null;
  desktop_speed_score: number | null;
  ai_ux_critique: string | null;
  pipeline_status: string;
  rating: number | null;
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-card border border-border p-5 space-y-4">
      <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-primary border-b border-border pb-2">
        {title}
      </h3>
      {children}
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="font-mono text-xs uppercase text-muted-foreground">{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground font-mono">{hint}</p>}
    </div>
  );
}

function StageToggle({
  stage,
  enabled,
  onToggle,
  loading,
}: {
  stage: string;
  enabled: boolean;
  onToggle: (stage: string, enable: boolean) => void;
  loading: boolean;
}) {
  return (
    <div className="flex items-center justify-between p-4 border border-border bg-muted/30">
      <div className="space-y-0.5">
        <div className="font-mono font-bold text-sm uppercase tracking-wider">{stage} Stage</div>
        <div className="font-mono text-xs text-muted-foreground">
          {enabled ? "Active — processing leads automatically" : "Inactive — stage is paused"}
        </div>
      </div>
      <Button
        onClick={() => onToggle(stage.toLowerCase(), !enabled)}
        disabled={loading}
        variant={enabled ? "default" : "outline"}
        className={`rounded-none font-mono uppercase tracking-wider text-xs min-w-[110px] ${
          enabled
            ? "bg-green-600 hover:bg-green-700 text-white border-green-600"
            : "border-border text-muted-foreground"
        }`}
      >
        {loading ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : enabled ? (
          "Active"
        ) : (
          "Inactive"
        )}
      </Button>
    </div>
  );
}

// ── Auditor Lead Row ──────────────────────────────────────────────────────────

function AuditLeadRow({ lead, pending }: { lead: AuditLead; pending: boolean }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="border border-border bg-muted/10 font-mono text-xs">
      <div
        className="flex items-center gap-3 p-3 cursor-pointer hover:bg-muted/30 transition-colors"
        onClick={() => !pending && setExpanded((x) => !x)}
      >
        <div className="flex-1 min-w-0">
          <div className="font-bold text-sm truncate">{lead.business_name}</div>
          {lead.address && <div className="text-muted-foreground truncate">{lead.address}</div>}
          {lead.website_url && (
            <a
              href={lead.website_url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary hover:underline truncate block"
              onClick={(e) => e.stopPropagation()}
            >
              {lead.website_url}
            </a>
          )}
        </div>
        <div className="flex items-center gap-3 flex-shrink-0">
          {pending ? (
            <Badge variant="outline" className="rounded-none border-orange-300 text-orange-600 bg-orange-50 font-mono text-xs">
              Pending Audit
            </Badge>
          ) : (
            <>
              {lead.mobile_speed_score != null && (
                <div className="text-center">
                  <div className={`text-lg font-bold tabular-nums ${
                    lead.mobile_speed_score < 50 ? "text-red-600" : lead.mobile_speed_score < 70 ? "text-yellow-600" : "text-green-600"
                  }`}>
                    {lead.mobile_speed_score}
                  </div>
                  <div className="text-muted-foreground text-[10px] uppercase">Mobile</div>
                </div>
              )}
              {lead.desktop_speed_score != null && (
                <div className="text-center">
                  <div className={`text-lg font-bold tabular-nums ${
                    lead.desktop_speed_score < 50 ? "text-red-600" : lead.desktop_speed_score < 70 ? "text-yellow-600" : "text-green-600"
                  }`}>
                    {lead.desktop_speed_score}
                  </div>
                  <div className="text-muted-foreground text-[10px] uppercase">Desktop</div>
                </div>
              )}
              <Badge variant="outline" className="rounded-none font-mono text-xs border-green-300 text-green-700 bg-green-50">
                Audited
              </Badge>
              {lead.ai_ux_critique && (
                expanded ? <ChevronDown className="h-3 w-3 text-muted-foreground" /> : <ChevronRight className="h-3 w-3 text-muted-foreground" />
              )}
            </>
          )}
        </div>
      </div>
      {expanded && lead.ai_ux_critique && (
        <div className="px-3 pb-3 border-t border-border">
          <div className="text-[10px] uppercase text-muted-foreground font-bold mt-2 mb-1">AI Critique</div>
          <p className="text-xs text-foreground leading-relaxed whitespace-pre-wrap">{lead.ai_ux_critique}</p>
        </div>
      )}
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function Pipeline() {
  const { toast } = useToast();
  const [stages, setStages] = useState<PipelineStages | null>(null);
  const [runtime, setRuntime] = useState<Runtime>({ scraper_running: false, last_scrape_at: null });
  const [settings, setSettings] = useState<Settings | null>(null);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [stageLoading, setStageLoading] = useState<string | null>(null);
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [triggerLoading, setTriggerLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState("scraper");

  // Auditor queue state
  const [pendingAuditLeads, setPendingAuditLeads] = useState<AuditLead[]>([]);
  const [auditedLeads, setAuditedLeads] = useState<AuditLead[]>([]);
  const [auditorLeadsLoading, setAuditorLeadsLoading] = useState(false);

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPolling = () => {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
  };

  const fetchStatus = useCallback(async () => {
    const res = await fetch(`${API}/api/pipeline/status`);
    if (!res.ok) return;
    const d = await res.json();
    setStages(d.stages);
    if (d.runtime) setRuntime({ scraper_running: d.runtime.scraper_running, last_scrape_at: d.runtime.last_scrape_at });
    return d;
  }, []);

  const fetchBatches = useCallback(async () => {
    const res = await fetch(`${API}/api/batches`);
    if (!res.ok) return [];
    const d = await res.json();
    const b = d.batches || [];
    setBatches(b);
    return b;
  }, []);

  const fetchAuditorLeads = useCallback(async () => {
    setAuditorLeadsLoading(true);
    try {
      const [pendingRes, auditedRes] = await Promise.all([
        fetch(`${API}/api/leads?status=10_Raw_Scraped`),
        fetch(`${API}/api/leads?has_speed_score=true`),
      ]);
      if (pendingRes.ok) setPendingAuditLeads((await pendingRes.json()).leads || []);
      if (auditedRes.ok) setAuditedLeads((await auditedRes.json()).leads || []);
    } finally {
      setAuditorLeadsLoading(false);
    }
  }, []);

  const fetchAll = useCallback(async () => {
    setRefreshing(true);
    try {
      const [, settingsRes] = await Promise.all([
        fetchStatus(),
        fetch(`${API}/api/settings`),
        fetchBatches(),
      ]);
      if (settingsRes.ok) {
        const d = await settingsRes.json();
        setSettings(d.settings);
      }
    } catch {
      toast({ title: "Error", description: "Could not load pipeline data.", variant: "destructive" });
    } finally {
      setRefreshing(false);
    }
  }, [fetchStatus, fetchBatches, toast]);

  useEffect(() => {
    fetchAll();
    return () => stopPolling();
  }, [fetchAll]);

  // Fetch auditor leads when switching to auditor tab
  useEffect(() => {
    if (activeTab === "auditor") fetchAuditorLeads();
  }, [activeTab, fetchAuditorLeads]);

  const handleStageToggle = async (stage: string, enable: boolean) => {
    setStageLoading(stage);
    try {
      const res = await fetch(`${API}/api/pipeline/${stage}/${enable ? "enable" : "disable"}`, { method: "POST" });
      if (!res.ok) throw new Error();
      const d = await res.json();
      setStages(d.stages);
      toast({
        title: `${stage.charAt(0).toUpperCase() + stage.slice(1)} ${enable ? "activated" : "deactivated"}`,
        description: "Takes effect on next pipeline tick.",
      });
    } catch {
      toast({ title: "Error", description: "Failed to toggle stage.", variant: "destructive" });
    } finally {
      setStageLoading(null);
    }
  };

  const handleAddBatch = async () => {
    setTriggerLoading(true);
    try {
      const res = await fetch(`${API}/api/pipeline/scraper/trigger`, { method: "POST" });
      if (!res.ok) throw new Error();
      setStages((prev) => prev ? { ...prev, trigger_scrape: true } : prev);
      toast({ title: "Batch queued", description: "Pipeline will start scraping within 10 seconds." });

      stopPolling();
      let sawRunning = false;
      let ticksSinceConsumed = 0;

      pollRef.current = setInterval(async () => {
        const statusData = await fetchStatus() as { stages?: PipelineStages; runtime?: Runtime } | undefined;
        const currentBatches = await fetchBatches();

        const scraperRunning = statusData?.runtime?.scraper_running ?? false;
        const triggerConsumed = !(statusData?.stages?.trigger_scrape ?? true);

        if (scraperRunning) { sawRunning = true; return; }

        if (sawRunning) {
          stopPolling();
          setTriggerLoading(false);
          toast({ title: "Batch complete", description: `${currentBatches[0]?.lead_count ?? 0} new leads ingested.` });
          return;
        }

        if (triggerConsumed) {
          ticksSinceConsumed++;
          if (ticksSinceConsumed >= 10) {
            stopPolling();
            setTriggerLoading(false);
            toast({ title: "Batch complete", description: `${currentBatches[0]?.lead_count ?? 0} new leads ingested.` });
          }
        }
      }, 3000);

      setTimeout(() => {
        if (pollRef.current) { stopPolling(); setTriggerLoading(false); }
      }, 6 * 60 * 1000);

    } catch {
      toast({ title: "Error", description: "Failed to queue batch.", variant: "destructive" });
      setTriggerLoading(false);
    }
  };

  const setSettingField = <S extends keyof Settings>(section: S, key: keyof Settings[S], value: unknown) => {
    setSettings((prev) => prev ? { ...prev, [section]: { ...prev[section], [key]: value } } : prev);
  };

  const handleSaveSettings = async () => {
    if (!settings) return;
    setSettingsLoading(true);
    try {
      const res = await fetch(`${API}/api/settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      if (!res.ok) throw new Error();
      const d = await res.json();
      setSettings(d.settings);
      await fetchStatus();
      toast({ title: "Settings saved", description: "Changes take effect on the next pipeline tick." });
    } catch {
      toast({ title: "Error", description: "Failed to save settings.", variant: "destructive" });
    } finally {
      setSettingsLoading(false);
    }
  };

  if (!stages || !settings) {
    return (
      <div className="p-8 flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const scrapeButtonLabel = runtime.scraper_running
    ? "Running Apify…"
    : triggerLoading
    ? "Waiting for pipeline…"
    : "Add Batch";

  return (
    <div className="p-8 max-w-4xl mx-auto w-full space-y-6 pb-28">
      <div className="flex items-center justify-between border-b border-border pb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight font-mono uppercase">Pipeline Control</h1>
          <p className="text-muted-foreground mt-1 font-mono text-sm">
            Manage scraping, auditing, and enrichment stages.
          </p>
        </div>
        <button
          onClick={fetchAll}
          disabled={refreshing}
          className="text-muted-foreground hover:text-foreground transition-colors"
          title="Refresh"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
        </button>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="rounded-none border border-border bg-transparent h-auto p-0 gap-0">
          {["Scraper", "Auditor", "Enricher"].map((tab) => (
            <TabsTrigger
              key={tab}
              value={tab.toLowerCase()}
              className="rounded-none font-mono uppercase text-xs tracking-wider px-5 py-2.5 border-r border-border last:border-r-0 data-[state=active]:bg-foreground data-[state=active]:text-background"
            >
              {tab}
              <span
                className={`ml-2 h-1.5 w-1.5 rounded-full inline-block ${
                  stages[`${tab.toLowerCase()}_enabled` as keyof PipelineStages]
                    ? "bg-green-500"
                    : "bg-gray-400"
                }`}
              />
            </TabsTrigger>
          ))}
        </TabsList>

        {/* ── SCRAPER TAB ───────────────────────────────────────────────── */}
        <TabsContent value="scraper" className="mt-6 space-y-4">
          <StageToggle
            stage="Scraper"
            enabled={stages.scraper_enabled}
            onToggle={handleStageToggle}
            loading={stageLoading === "scraper"}
          />

          <Section title="Add Batch">
            <p className="text-xs font-mono text-muted-foreground">
              Pull one batch of results from Google Maps using the settings below and add them to the leads database.
            </p>
            <Button
              onClick={handleAddBatch}
              disabled={triggerLoading || runtime.scraper_running}
              variant="outline"
              className="rounded-none font-mono uppercase tracking-wider text-xs border-primary text-primary hover:bg-primary hover:text-primary-foreground"
            >
              {(triggerLoading || runtime.scraper_running) ? (
                <Loader2 className="h-3 w-3 mr-2 animate-spin" />
              ) : (
                <Zap className="h-3 w-3 mr-2" />
              )}
              {scrapeButtonLabel}
            </Button>
            {runtime.last_scrape_at && (
              <p className="text-xs font-mono text-muted-foreground">
                Last batch: {new Date(runtime.last_scrape_at).toLocaleString()}
              </p>
            )}
          </Section>

          <Section title="Search Parameters">
            <div className="grid grid-cols-2 gap-4">
              <Field label="Search Query" hint="Business type to search for.">
                <Input
                  value={settings.scraper.query}
                  onChange={(e) => setSettingField("scraper", "query", e.target.value)}
                  className="rounded-none font-mono text-sm"
                  placeholder="e.g. gym, dentist"
                />
              </Field>
              <Field label="Location" hint="City or region.">
                <Input
                  value={settings.scraper.location}
                  onChange={(e) => setSettingField("scraper", "location", e.target.value)}
                  className="rounded-none font-mono text-sm"
                  placeholder="e.g. Kharagpur, India"
                />
              </Field>
            </div>
            <Field label="Results per batch" hint="Max businesses per Apify run (up to 500).">
              <Input
                type="number"
                min={1}
                max={500}
                value={settings.scraper.limit}
                onChange={(e) => setSettingField("scraper", "limit", parseInt(e.target.value) || 20)}
                className="rounded-none font-mono text-sm w-40"
              />
            </Field>
          </Section>

          <Section title="Scrape Batches">
            {batches.length === 0 ? (
              <p className="text-xs font-mono text-muted-foreground">No batches yet. Add a batch to begin.</p>
            ) : (
              <div className="space-y-1">
                {batches.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between p-3 border border-border bg-muted/20 font-mono text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-muted-foreground">#{b.id}</span>
                      <span className="font-bold">{b.query}</span>
                      <span className="text-muted-foreground">in {b.location}</span>
                    </div>
                    <div className="flex items-center gap-4 text-muted-foreground">
                      <span>{b.lead_count} leads</span>
                      <span>{new Date(b.scraped_at).toLocaleDateString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Section>
        </TabsContent>

        {/* ── AUDITOR TAB ───────────────────────────────────────────────── */}
        <TabsContent value="auditor" className="mt-6 space-y-4">
          <StageToggle
            stage="Auditor"
            enabled={stages.auditor_enabled}
            onToggle={handleStageToggle}
            loading={stageLoading === "auditor"}
          />

          <Section title="Audit Queue">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-mono text-muted-foreground">
                Leads with websites waiting to be audited. When Auditor is Active, these are processed automatically.
              </p>
              <button
                onClick={fetchAuditorLeads}
                disabled={auditorLeadsLoading}
                className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
              >
                <RefreshCw className={`h-3 w-3 ${auditorLeadsLoading ? "animate-spin" : ""}`} />
                Refresh
              </button>
            </div>
            {auditorLeadsLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
              </div>
            ) : pendingAuditLeads.length === 0 ? (
              <div className="text-xs font-mono text-muted-foreground py-4 text-center">
                No leads pending audit — queue is clear.
              </div>
            ) : (
              <div className="space-y-1.5">
                {pendingAuditLeads.map((lead) => (
                  <AuditLeadRow key={lead.id} lead={lead} pending={true} />
                ))}
              </div>
            )}
          </Section>

          <Section title="Audited Records">
            <p className="text-xs font-mono text-muted-foreground mb-2">
              Leads that have been evaluated. Click a row to expand the AI critique.
            </p>
            {auditorLeadsLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
              </div>
            ) : auditedLeads.length === 0 ? (
              <div className="text-xs font-mono text-muted-foreground py-4 text-center">
                No audited records yet.
              </div>
            ) : (
              <div className="space-y-1.5">
                {auditedLeads.map((lead) => (
                  <AuditLeadRow key={lead.id} lead={lead} pending={false} />
                ))}
              </div>
            )}
          </Section>

          <Section title="Audit Settings">
            <p className="text-xs font-mono text-muted-foreground">
              Mobile score below Pass threshold → sent to Enricher. Above Discard threshold → Manual Review.
            </p>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Pass Threshold" hint="Score below this passes (default 50).">
                <Input
                  type="number" min={0} max={100}
                  value={settings.auditor.mobile_pass_threshold}
                  onChange={(e) => setSettingField("auditor", "mobile_pass_threshold", parseInt(e.target.value) || 50)}
                  className="rounded-none font-mono text-sm"
                />
              </Field>
              <Field label="Discard Threshold" hint="Score at or above this → Manual Review (default 60).">
                <Input
                  type="number" min={0} max={100}
                  value={settings.auditor.mobile_discard_threshold}
                  onChange={(e) => setSettingField("auditor", "mobile_discard_threshold", parseInt(e.target.value) || 60)}
                  className="rounded-none font-mono text-sm"
                />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Field label="OpenAI Model">
                <Input
                  value={settings.auditor.openai_model}
                  onChange={(e) => setSettingField("auditor", "openai_model", e.target.value)}
                  className="rounded-none font-mono text-sm"
                  placeholder="gpt-4o-mini"
                />
              </Field>
              <Field label="Max Tokens">
                <Input
                  type="number" min={50} max={2000}
                  value={settings.auditor.openai_max_tokens}
                  onChange={(e) => setSettingField("auditor", "openai_max_tokens", parseInt(e.target.value) || 300)}
                  className="rounded-none font-mono text-sm"
                />
              </Field>
            </div>
            <Field label="Max Concurrent Audits" hint="How many leads are audited in parallel.">
              <Input
                type="number" min={1} max={20}
                value={settings.pipeline.max_audit_concurrency}
                onChange={(e) => setSettingField("pipeline", "max_audit_concurrency", parseInt(e.target.value) || 5)}
                className="rounded-none font-mono text-sm w-40"
              />
            </Field>
          </Section>
        </TabsContent>

        {/* ── ENRICHER TAB ──────────────────────────────────────────────── */}
        <TabsContent value="enricher" className="mt-6 space-y-4">
          <StageToggle
            stage="Enricher"
            enabled={stages.enricher_enabled}
            onToggle={handleStageToggle}
            loading={stageLoading === "enricher"}
          />

          <Section title="Apollo.io Target Titles">
            <p className="text-xs font-mono text-muted-foreground">
              Apollo searches for contacts with these job titles (in order). First match wins. One per line.
            </p>
            <Field label="Target Titles">
              <textarea
                className="w-full rounded-none font-mono text-sm border border-input bg-background px-3 py-2 min-h-[120px] focus:outline-none focus:ring-1 focus:ring-primary resize-y"
                value={(settings.enricher.target_titles || []).join("\n")}
                onChange={(e) =>
                  setSettingField("enricher", "target_titles",
                    e.target.value.split("\n").map((s) => s.trim()).filter(Boolean))
                }
                placeholder={"Owner\nFounder\nCEO\nDirector"}
              />
            </Field>
          </Section>
        </TabsContent>
      </Tabs>

      {/* Sticky save bar */}
      <div className="fixed bottom-0 left-0 right-0 p-4 bg-background border-t border-border flex justify-between items-center z-10 lg:pl-[256px]">
        <p className="text-xs font-mono text-muted-foreground hidden md:block">
          Settings are saved to <code className="bg-muted px-1">pipeline_settings.json</code> — picked up on next tick.
        </p>
        <Button
          onClick={handleSaveSettings}
          disabled={settingsLoading}
          className="rounded-none font-mono uppercase tracking-wider font-bold w-full md:w-auto"
        >
          {settingsLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Save Settings
        </Button>
      </div>
    </div>
  );
}
