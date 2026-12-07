-- Extensions, double-booking protection and row level security.
CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint
ALTER TABLE "appointment_resources" ADD CONSTRAINT "no_double_booking" EXCLUDE USING gist ("resource_id" WITH =, "period" WITH &&) WHERE ("active");--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_time_order" CHECK ("ends_at" > "starts_at");--> statement-breakpoint
ALTER TABLE "absences" ADD CONSTRAINT "absences_time_order" CHECK ("ends_at" > "starts_at");--> statement-breakpoint
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_time_order" CHECK ("ends_at" > "starts_at");--> statement-breakpoint
ALTER TABLE "working_hours" ADD CONSTRAINT "working_hours_weekday" CHECK ("weekday" BETWEEN 1 AND 7);--> statement-breakpoint
CREATE OR REPLACE FUNCTION app_practice_visible(pid uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT current_setting('app.system', true) = 'on'
      OR pid = nullif(current_setting('app.practice_id', true), '')::uuid
$$;--> statement-breakpoint
ALTER TABLE "locations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "locations" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "locations" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "audit_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "audit_events" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "audit_events" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "practitioners" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "practitioners" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "practitioners" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "rooms" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "rooms" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "rooms" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "devices" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "devices" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "devices" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "working_hours" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "working_hours" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "working_hours" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "absences" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "absences" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "absences" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "appointment_types" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "appointment_types" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "appointment_types" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "appointment_type_practitioners" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "appointment_type_practitioners" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "appointment_type_practitioners" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "booking_rules" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "booking_rules" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "booking_rules" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "daily_quotas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "daily_quotas" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "daily_quotas" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "patients" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "patients" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "patients" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "patient_contacts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "patient_contacts" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "patient_contacts" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "appointment_series" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "appointment_series" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "appointment_series" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "appointments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "appointments" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "appointments" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "blocks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "blocks" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "blocks" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "appointment_resources" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "appointment_resources" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "appointment_resources" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "appointment_status_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "appointment_status_events" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "appointment_status_events" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "waitlist_entries" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "waitlist_entries" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "waitlist_entries" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "booking_tokens" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "booking_tokens" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "booking_tokens" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "consent_texts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "consent_texts" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "consent_texts" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "consents" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "consents" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "consents" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "patient_notes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "patient_notes" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "patient_notes" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "check_ins" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "check_ins" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "check_ins" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "call_numbers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "call_numbers" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "call_numbers" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "queue_entries" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "queue_entries" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "queue_entries" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "display_screens" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "display_screens" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "display_screens" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "notification_templates" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "notification_templates" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "notification_templates" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "notifications" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "notifications" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "notifications" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "reminder_rules" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "reminder_rules" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "reminder_rules" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "recall_campaigns" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "recall_campaigns" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "recall_campaigns" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "recall_targets" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "recall_targets" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "recall_targets" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "recall_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "recall_events" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "recall_events" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "retention_rules" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "retention_rules" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "retention_rules" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "data_requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "data_requests" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "data_requests" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "deletion_runs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "deletion_runs" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "deletion_runs" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));--> statement-breakpoint
ALTER TABLE "daily_stats" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "daily_stats" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "daily_stats" USING (app_practice_visible("practice_id")) WITH CHECK (app_practice_visible("practice_id"));
