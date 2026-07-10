import React, { useState, useEffect, useCallback, useRef } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Save, Loader2, Play, Square, Zap, RefreshCw, Clock, Database, Timer } from "lucide-react";

const API = "";

// ── types ─────────────────────────────────────────────────────────────────────

type PipelineStages = {
  scraper_enabled: boolean;
  auditor_enabled: boolean;
  enricher_enabled: boolean;
  trigger_scrape: boolean;
};

type Runtime = {
  scraper_running: boolean;
  last_scrape_at: string | null;
  last_audit_at: string | null;
  last_enrich_at: string | null;
};

type Intervals = {
  scraper_interval_seconds: number;
  auditor_interval_seconds: number;
  enricher_interval_seconds: number;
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
    scraper_interval_seconds: number;
    auditor_interval_seconds: number;
    enricher_interval_seconds: number;
  };
};

// ── helpers ───────────────────────────────────────────────────────────────────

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

function useCountdown(lastRunAt: string | null, intervalSeconds: number): number {
  const [secondsLeft, setSecondsLeft] = useState(0);
  useEffect(() => {
    if (!lastRunAt) {
      setSecondsLeft(0);
      return;
    }
    const update = () => {
      const elapsed = (Date.now() - new Date(lastRunAt).getTime()) / 1000;
      setSecondsLeft(Math.max(0, Math.round(intervalSeconds - elapsed)));
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [lastRunAt, intervalSeconds]);
  return secondsLeft;
}

function fmtSeconds(s: number): string {
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m < 60) return rem > 0 ? `${m}m ${rem}s` : `${m}m`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  return rm > 0 ? `${h}h ${rm}m` : `${h}h`;
}

function NextRunBadge({
  lastRunAt,
  intervalSeconds,
  enabled,
}: {
  lastRunAt: string | null;
  intervalSeconds: number;
  enabled: boolean;
}) {
  const s = useCountdown(lastRunAt, intervalSeconds);
  if (!lastRunAt) return <span className="font-mono text-xs text-muted-foreground">Never run</span>;
  if (!enabled) {
    return (
      <span className="font-mono text-xs text-muted-foreground">
        Auto-run paused — last ran {new Date(lastRunAt).toLocaleTimeString()}
      </span>
    );
  }
  return (
    <span className="font-mono text-xs text-muted-foreground flex items-center gap-1">
      <Timer className="h-3 w-3" />
      {s <= 0
        ? <span className="text-primary font-bold">Due — running on next tick</span>
        : <>Next auto-run in <span className="text-foreground font-bold">{fmtSeconds(s)}</span></>
      }
    </span>
  );
}

function StageToggle({
  stage,
  enabled,
  onToggle,
  loading,
  lastRunAt,
  intervalSeconds,
}: {
  stage: string;
  enabled: boolean;
  onToggle: (stage: string, enable: boolean) => void;
  loading: boolean;
  lastRunAt: string | null;
  intervalSeconds: number;
}) {
  return (
    <div className="flex items-center justify-between p-4 border border-border bg-muted/30">
      <div className="space-y-1">
        <div className="font-mono font-bold text-sm uppercase tracking-wider">{stage} Stage</div>
        <NextRunBadge lastRunAt={lastRunAt} intervalSeconds={intervalSeconds} enabled={enabled} />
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
          <><Play className="h-3 w-3 mr-1.5 fill-current" /> Running</>
        ) : (
          <><Square className="h-3 w-3 mr-1.5" /> Stopped</>
        )}
      </Button>
    </div>
  );
}

// ── main component ────────────────────────────────────────────────────────────

export default function Pipeline() {
  const { toast } = useToast();
  const [stages, setStages] = useState<PipelineStages | null>(null);
  const [runtime, setRuntime] = useState<Runtime>({ scraper_running: false, last_scrape_at: null, last_audit_at: null, last_enrich_at: null });
  const [intervals, setIntervals] = useState<Intervals>({ scraper_interval_seconds: 3600, auditor_interval_seconds: 120, enricher_interval_seconds: 120 });
  const [settings, setSettings] = useState<Settings | null>(null);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [stageLoading, setStageLoading] = useState<string | null>(null);
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [triggerLoading, setTriggerLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Polling ref — used to watch for scrape completion after triggering
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const prevBatchCount = useRef<number>(0);

  const stopPolling = () => {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
  };

  const fetchStatus = useCallback(async () => {
    const res = await fetch(`${API}/api/pipeline/status`);
    if (!res.ok) return;
    const d = await res.json();
    setStages(d.stages);
    if (d.runtime) setRuntime(d.runtime);
    if (d.intervals) setIntervals(d.intervals);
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

  // Sync interval settings into the Settings object whenever pipeline status returns them
  useEffect(() => {
    if (!settings) return;
    setSettings((prev) =>
      prev ? { ...prev, pipeline: { ...prev.pipeline, ...intervals } } : prev
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intervals]);

  const handleStageToggle = async (stage: string, enable: boolean) => {
    setStageLoading(stage);
    try {
      const res = await fetch(`${API}/api/pipeline/${stage}/${enable ? "enable" : "disable"}`, { method: "POST" });
      if (!res.ok) throw new Error();
      const d = await res.json();
      setStages(d.stages);
      toast({
        title: `${stage.charAt(0).toUpperCase() + stage.slice(1)} ${enable ? "enabled" : "disabled"}`,
        description: "Takes effect on next pipeline tick.",
      });
    } catch {
      toast({ title: "Error", description: "Failed to toggle stage.", variant: "destructive" });
    } finally {
      setStageLoading(null);
    }
  };

  const handleTrigger = async () => {
    setTriggerLoading(true);
    try {
      const res = await fetch(`${API}/api/pipeline/scraper/trigger`, { method: "POST" });
      if (!res.ok) throw new Error();
      setStages((prev) => prev ? { ...prev, trigger_scrape: true } : prev);
      toast({ title: "Scrape triggered", description: "Pipeline will pick it up within 10 seconds." });

      // Poll every 3 s. We go through three phases:
      //   1. Waiting  — trigger_scrape still true (pipeline hasn't picked it up yet)
      //   2. Running  — scraper_running is true (Apify is live)
      //   3. Done     — scraper_running just went false → complete
      // We exit as soon as scraper_running returns to false after having been true,
      // OR if trigger_scrape is consumed and scraper_running was never seen true within
      // 30 s (pipeline picked it up and ran too fast to catch the flag).
      stopPolling();
      let sawRunning = false;
      let ticksSinceConsumed = 0;

      pollRef.current = setInterval(async () => {
        const statusData = await fetchStatus() as { stages?: PipelineStages; runtime?: Runtime } | undefined;
        const currentBatches = await fetchBatches();

        const scraperRunning = statusData?.runtime?.scraper_running ?? false;
        const triggerConsumed = !(statusData?.stages?.trigger_scrape ?? true);

        if (scraperRunning) {
          sawRunning = true;
          return; // still going — keep waiting
        }

        if (sawRunning) {
          // scraper_running just dropped to false — run is done
          stopPolling();
          setTriggerLoading(false);
          toast({ title: "Scrape complete", description: `${currentBatches[0]?.lead_count ?? 0} new leads ingested.` });
          return;
        }

        if (triggerConsumed) {
          // Trigger was consumed but we never saw scraper_running=true.
          // Give it up to 10 more ticks (30 s) in case the run was very fast.
          ticksSinceConsumed++;
          if (ticksSinceConsumed >= 10) {
            stopPolling();
            setTriggerLoading(false);
            toast({ title: "Scrape complete", description: `${currentBatches[0]?.lead_count ?? 0} new leads ingested.` });
          }
        }
      }, 3000);

      // Hard safety timeout — 6 minutes
      setTimeout(() => {
        if (pollRef.current) {
          stopPolling();
          setTriggerLoading(false);
        }
      }, 6 * 60 * 1000);

    } catch {
      toast({ title: "Error", description: "Failed to trigger scrape.", variant: "destructive" });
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
      // Re-fetch status so intervals update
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
    : "Run Scrape Now";

  return (
    <div className="p-8 max-w-4xl mx-auto w-full space-y-6 pb-28">
      <div className="flex items-center justify-between border-b border-border pb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight font-mono uppercase">Pipeline Control</h1>
          <p className="text-muted-foreground mt-1 font-mono text-sm">
            Each stage runs on its own schedule. Adjust intervals independently.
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

      <Tabs defaultValue="scraper">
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
            lastRunAt={runtime.last_scrape_at}
            intervalSeconds={settings.pipeline.scraper_interval_seconds}
          />

          <Section title="Run Now">
            <p className="text-xs font-mono text-muted-foreground">
              Immediately trigger a scrape using the settings below. The pipeline picks it up within 10 seconds.
            </p>
            <Button
              onClick={handleTrigger}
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
          </Section>

          <Section title="Scraper Settings">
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
                  placeholder="e.g. New York, NY"
                />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Results per scrape" hint="Max businesses per Maps session.">
                <Input
                  type="number"
                  min={1}
                  max={500}
                  value={settings.scraper.limit}
                  onChange={(e) => setSettingField("scraper", "limit", parseInt(e.target.value) || 20)}
                  className="rounded-none font-mono text-sm"
                />
              </Field>
              <Field label="Auto-run interval (seconds)" hint="How often the scraper runs automatically. 3600 = 1 hour.">
                <Input
                  type="number"
                  min={60}
                  value={settings.pipeline.scraper_interval_seconds}
                  onChange={(e) => setSettingField("pipeline", "scraper_interval_seconds", parseInt(e.target.value) || 3600)}
                  className="rounded-none font-mono text-sm"
                />
              </Field>
            </div>
          </Section>

          <Section title="Scrape Batches">
            {batches.length === 0 ? (
              <p className="text-xs font-mono text-muted-foreground">No batches yet. Run a scrape to begin.</p>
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
                      <span className="flex items-center gap-1">
                        <Database className="h-3 w-3" /> {b.lead_count} leads
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3" />{" "}
                        {new Date(b.scraped_at).toLocaleDateString()}
                      </span>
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
            lastRunAt={runtime.last_audit_at}
            intervalSeconds={settings.pipeline.auditor_interval_seconds}
          />

          <Section title="Run Schedule">
            <Field label="Auto-run interval (seconds)" hint="How often pending leads are audited. 120 = every 2 min.">
              <Input
                type="number"
                min={10}
                value={settings.pipeline.auditor_interval_seconds}
                onChange={(e) => setSettingField("pipeline", "auditor_interval_seconds", parseInt(e.target.value) || 120)}
                className="rounded-none font-mono text-sm w-40"
              />
            </Field>
          </Section>

          <Section title="Speed Thresholds">
            <p className="text-xs font-mono text-muted-foreground">
              Mobile score &lt; Pass → sent to Enricher. Score ≥ Discard or between thresholds → Manual Review.
            </p>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Pass Threshold" hint="Score below this passes (default 50).">
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={settings.auditor.mobile_pass_threshold}
                  onChange={(e) => setSettingField("auditor", "mobile_pass_threshold", parseInt(e.target.value) || 50)}
                  className="rounded-none font-mono text-sm"
                />
              </Field>
              <Field label="Discard Threshold" hint="Score at or above this → Manual Review (default 60).">
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={settings.auditor.mobile_discard_threshold}
                  onChange={(e) => setSettingField("auditor", "mobile_discard_threshold", parseInt(e.target.value) || 60)}
                  className="rounded-none font-mono text-sm"
                />
              </Field>
            </div>
          </Section>

          <Section title="AI Critique">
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
                  type="number"
                  min={50}
                  max={2000}
                  value={settings.auditor.openai_max_tokens}
                  onChange={(e) => setSettingField("auditor", "openai_max_tokens", parseInt(e.target.value) || 300)}
                  className="rounded-none font-mono text-sm"
                />
              </Field>
            </div>
          </Section>

          <Section title="Loop Settings">
            <div className="grid grid-cols-2 gap-4">
              <Field label="Base tick (seconds)" hint="How fast the pipeline checks for work. Keep at 10.">
                <Input
                  type="number"
                  min={5}
                  max={3600}
                  value={settings.pipeline.poll_interval_seconds}
                  onChange={(e) => setSettingField("pipeline", "poll_interval_seconds", parseInt(e.target.value) || 10)}
                  className="rounded-none font-mono text-sm"
                />
              </Field>
              <Field label="Max Concurrency" hint="Parallel audits per run.">
                <Input
                  type="number"
                  min={1}
                  max={20}
                  value={settings.pipeline.max_audit_concurrency}
                  onChange={(e) => setSettingField("pipeline", "max_audit_concurrency", parseInt(e.target.value) || 5)}
                  className="rounded-none font-mono text-sm"
                />
              </Field>
            </div>
          </Section>
        </TabsContent>

        {/* ── ENRICHER TAB ──────────────────────────────────────────────── */}
        <TabsContent value="enricher" className="mt-6 space-y-4">
          <StageToggle
            stage="Enricher"
            enabled={stages.enricher_enabled}
            onToggle={handleStageToggle}
            loading={stageLoading === "enricher"}
            lastRunAt={runtime.last_enrich_at}
            intervalSeconds={settings.pipeline.enricher_interval_seconds}
          />

          <Section title="Run Schedule">
            <Field label="Auto-run interval (seconds)" hint="How often pending leads are enriched. 120 = every 2 min.">
              <Input
                type="number"
                min={10}
                value={settings.pipeline.enricher_interval_seconds}
                onChange={(e) => setSettingField("pipeline", "enricher_interval_seconds", parseInt(e.target.value) || 120)}
                className="rounded-none font-mono text-sm w-40"
              />
            </Field>
          </Section>

          <Section title="Apollo.io Target Titles">
            <p className="text-xs font-mono text-muted-foreground">
              Apollo searches for contacts with these job titles (in order). First match wins. One per line.
            </p>
            <Field label="Target Titles">
              <textarea
                className="w-full rounded-none font-mono text-sm border border-input bg-background px-3 py-2 min-h-[120px] focus:outline-none focus:ring-1 focus:ring-primary resize-y"
                value={(settings.enricher.target_titles || []).join("\n")}
                onChange={(e) =>
                  setSettingField(
                    "enricher",
                    "target_titles",
                    e.target.value.split("\n").map((s) => s.trim()).filter(Boolean),
                  )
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
          Settings save to <code className="bg-muted px-1">pipeline_settings.json</code> — picked up on next tick.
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
