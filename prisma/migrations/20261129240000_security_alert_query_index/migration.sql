CREATE INDEX "security_alerts_priority_triggered_at_id_idx"
  ON "security_alerts"("priority", "triggered_at", "id");
