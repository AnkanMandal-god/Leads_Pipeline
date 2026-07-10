import React, { useState, useEffect } from "react";
import { useRoute, Link, useLocation } from "wouter";
import { useGetLead, useUpdateLead, useDeleteLead, getGetLeadQueryKey, getListLeadsQueryKey, getGetLeadsStatsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { PIPELINE_STATUSES, getStatusColor } from "@/lib/constants";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Loader2, Save, Trash2, ExternalLink } from "lucide-react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

const leadFormSchema = z.object({
  business_name: z.string().min(1, "Required"),
  website_url: z.string().url().or(z.literal("")).nullable(),
  phone: z.string().nullable(),
  pipeline_status: z.string(),
  desktop_speed_score: z.coerce.number().nullable(),
  mobile_speed_score: z.coerce.number().nullable(),
  ai_ux_critique: z.string().nullable(),
  contact_email: z.string().email().or(z.literal("")).nullable(),
  contact_name: z.string().nullable(),
});

type LeadFormValues = z.infer<typeof leadFormSchema>;

export default function LeadDetail() {
  const [, params] = useRoute("/leads/:id");
  const id = parseInt(params?.id || "0", 10);
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data, isLoading } = useGetLead(id, {
    query: {
      enabled: !!id,
      queryKey: getGetLeadQueryKey(id)
    }
  });

  const updateLead = useUpdateLead();
  const deleteLead = useDeleteLead();

  const form = useForm<LeadFormValues>({
    resolver: zodResolver(leadFormSchema),
    defaultValues: {
      business_name: "",
      website_url: "",
      phone: "",
      pipeline_status: "",
      desktop_speed_score: null,
      mobile_speed_score: null,
      ai_ux_critique: "",
      contact_email: "",
      contact_name: "",
    }
  });

  useEffect(() => {
    if (data?.lead) {
      form.reset({
        business_name: data.lead.business_name,
        website_url: data.lead.website_url || "",
        phone: data.lead.phone || "",
        pipeline_status: data.lead.pipeline_status,
        desktop_speed_score: data.lead.desktop_speed_score,
        mobile_speed_score: data.lead.mobile_speed_score,
        ai_ux_critique: data.lead.ai_ux_critique || "",
        contact_email: data.lead.contact_email || "",
        contact_name: data.lead.contact_name || "",
      });
    }
  }, [data, form]);

  const onSubmit = (values: LeadFormValues) => {
    updateLead.mutate({ id, data: values }, {
      onSuccess: () => {
        toast({ title: "Saved", description: "Lead details updated successfully." });
        queryClient.invalidateQueries({ queryKey: getGetLeadQueryKey(id) });
        queryClient.invalidateQueries({ queryKey: getListLeadsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetLeadsStatsQueryKey() });
      },
      onError: () => {
        toast({ title: "Error", description: "Failed to update lead.", variant: "destructive" });
      }
    });
  };

  const handleDelete = () => {
    deleteLead.mutate({ id }, {
      onSuccess: () => {
        toast({ title: "Deleted", description: "Lead removed from system." });
        queryClient.invalidateQueries({ queryKey: getListLeadsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetLeadsStatsQueryKey() });
        setLocation("/leads");
      },
      onError: () => {
        toast({ title: "Error", description: "Failed to delete lead.", variant: "destructive" });
      }
    });
  };

  if (isLoading) {
    return (
      <div className="p-8 flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!data?.lead) {
    return <div className="p-8 font-mono text-destructive">LEAD NOT FOUND</div>;
  }

  return (
    <div className="p-8 max-w-5xl mx-auto w-full space-y-8 pb-20">
      <div className="flex items-center justify-between border-b border-border pb-6">
        <div className="flex items-center gap-4">
          <Link href="/leads" className="text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight font-mono uppercase truncate max-w-lg">
              {data.lead.business_name}
            </h1>
            <div className="text-xs font-mono text-muted-foreground mt-1 tracking-widest">
              ID: {data.lead.id} | ADDED: {new Date(data.lead.created_at).toLocaleDateString()}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" className="rounded-none border-destructive text-destructive hover:bg-destructive hover:text-destructive-foreground font-mono uppercase tracking-wider text-xs">
                <Trash2 className="h-4 w-4 mr-2" /> Delete
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="rounded-none border-border">
              <AlertDialogHeader>
                <AlertDialogTitle className="font-mono uppercase">Delete Lead?</AlertDialogTitle>
                <AlertDialogDescription className="font-mono text-sm">
                  This action cannot be undone. This will permanently delete the lead from the database.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="rounded-none font-mono uppercase text-xs">Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90 rounded-none font-mono uppercase text-xs">
                  Confirm Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="md:col-span-2 space-y-6">
              <div className="bg-card border border-border p-6 space-y-6">
                <h3 className="font-mono text-sm font-bold uppercase tracking-wider text-primary border-b border-border pb-2">Core Info</h3>
                
                <FormField
                  control={form.control}
                  name="business_name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="font-mono text-xs uppercase text-muted-foreground">Business Name</FormLabel>
                      <FormControl>
                        <Input {...field} className="rounded-none font-mono" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="website_url"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="font-mono text-xs uppercase text-muted-foreground flex justify-between">
                          Website
                          {field.value && (
                            <a href={field.value} target="_blank" rel="noreferrer" className="text-primary hover:underline flex items-center">
                              Visit <ExternalLink className="h-3 w-3 ml-1" />
                            </a>
                          )}
                        </FormLabel>
                        <FormControl>
                          <Input {...field} value={field.value || ""} className="rounded-none font-mono" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="phone"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="font-mono text-xs uppercase text-muted-foreground">Phone</FormLabel>
                        <FormControl>
                          <Input {...field} value={field.value || ""} className="rounded-none font-mono" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              <div className="bg-card border border-border p-6 space-y-6">
                <h3 className="font-mono text-sm font-bold uppercase tracking-wider text-primary border-b border-border pb-2">Audit Data</h3>
                
                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="desktop_speed_score"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="font-mono text-xs uppercase text-muted-foreground">Desktop Score (0-100)</FormLabel>
                        <FormControl>
                          <Input type="number" {...field} value={field.value ?? ""} className="rounded-none font-mono text-lg" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="mobile_speed_score"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="font-mono text-xs uppercase text-muted-foreground">Mobile Score (0-100)</FormLabel>
                        <FormControl>
                          <Input type="number" {...field} value={field.value ?? ""} className="rounded-none font-mono text-lg" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="ai_ux_critique"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="font-mono text-xs uppercase text-muted-foreground">AI UX Critique</FormLabel>
                      <FormControl>
                        <Textarea {...field} value={field.value || ""} className="rounded-none font-mono text-sm min-h-[150px] leading-relaxed" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            <div className="space-y-6">
              <div className="bg-card border border-border p-6 space-y-6">
                <h3 className="font-mono text-sm font-bold uppercase tracking-wider text-primary border-b border-border pb-2">Pipeline</h3>
                
                <FormField
                  control={form.control}
                  name="pipeline_status"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="font-mono text-xs uppercase text-muted-foreground">Status</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger className={`rounded-none font-mono font-bold ${getStatusColor(field.value)}`}>
                            <SelectValue placeholder="Select status" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {PIPELINE_STATUSES.map(s => (
                            <SelectItem key={s.id} value={s.id} className="font-mono">{s.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="bg-card border border-border p-6 space-y-6">
                <h3 className="font-mono text-sm font-bold uppercase tracking-wider text-primary border-b border-border pb-2">Outreach</h3>
                
                <FormField
                  control={form.control}
                  name="contact_name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="font-mono text-xs uppercase text-muted-foreground">Contact Name</FormLabel>
                      <FormControl>
                        <Input {...field} value={field.value || ""} className="rounded-none font-mono" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={form.control}
                  name="contact_email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="font-mono text-xs uppercase text-muted-foreground flex justify-between">
                        Email
                        {field.value && (
                          <a href={`mailto:${field.value}`} className="text-primary hover:underline">
                            Send
                          </a>
                        )}
                      </FormLabel>
                      <FormControl>
                        <Input type="email" {...field} value={field.value || ""} className="rounded-none font-mono" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>
          </div>

          <div className="fixed bottom-0 left-0 right-0 p-4 bg-background border-t border-border flex justify-end z-10 lg:pl-[256px]">
            <Button 
              type="submit" 
              disabled={updateLead.isPending}
              className="rounded-none font-mono uppercase tracking-wider font-bold w-full md:w-auto"
            >
              {updateLead.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              Commit Changes
            </Button>
          </div>
        </form>
      </Form>
    </div>
  );
}
