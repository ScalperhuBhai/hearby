-- 009_demand_cell_trigger.sql: increment demand_cell.job_count when a job reaches 'done'
CREATE OR REPLACE FUNCTION upsert_demand_cell()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  -- Only fire when state changes TO 'done'
  IF NEW.state = 'done' AND (OLD.state IS DISTINCT FROM 'done') THEN
    INSERT INTO demand_cell (geohash7, trade, job_count, last_job_at)
    VALUES (NEW.geohash7, NEW.trade, 1, now())
    ON CONFLICT (geohash7, trade) DO UPDATE
      SET job_count  = demand_cell.job_count + 1,
          last_job_at = now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_demand_cell ON job;
CREATE TRIGGER trg_demand_cell
  AFTER UPDATE OF state ON job
  FOR EACH ROW
  EXECUTE FUNCTION upsert_demand_cell();
