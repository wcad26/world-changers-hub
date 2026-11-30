CREATE OR REPLACE FUNCTION public.recompute_member_activity()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_inactive int := 0;
  v_active int := 0;
BEGIN
  WITH ranked AS (
    SELECT ae.id, ae.region_id, ae.event_date,
           row_number() OVER (PARTITION BY ae.region_id ORDER BY ae.event_date DESC, ae.created_at DESC) AS rn
    FROM attendance_events ae
    WHERE ae.region_id IS NOT NULL AND ae.dcg_id IS NULL AND ae.event_date <= current_date
  ),
  last3 AS (SELECT * FROM ranked WHERE rn <= 3),
  stats AS (
    SELECT m.id AS member_id,
      count(l.id) FILTER (WHERE l.event_date >= COALESCE(m.join_date, m.created_at::date)) AS eligible3,
      count(l.id) FILTER (WHERE l.event_date >= COALESCE(m.join_date, m.created_at::date) AND ar.id IS NOT NULL) AS present3,
      count(l.id) FILTER (WHERE l.rn <= 2) AS events2,
      count(l.id) FILTER (WHERE l.rn <= 2 AND ar.id IS NOT NULL) AS present2
    FROM members m
    JOIN last3 l ON l.region_id = m.region_id
    LEFT JOIN attendance_records ar ON ar.event_id = l.id AND ar.member_id = m.id AND ar.is_present = true
    WHERE COALESCE(m.status::text, 'new') <> 'transferred'
    GROUP BY m.id
  ),
  to_inactive AS (
    UPDATE members m SET status = 'inactive', updated_at = now()
    FROM stats s
    WHERE m.id = s.member_id AND s.eligible3 = 3 AND s.present3 = 0
      AND m.status IS DISTINCT FROM 'inactive'
    RETURNING m.id
  ),
  to_active AS (
    UPDATE members m SET status = 'active', updated_at = now()
    FROM stats s
    WHERE m.id = s.member_id AND s.events2 = 2 AND s.present2 = 2
      AND m.status IS DISTINCT FROM 'active'
    RETURNING m.id
  )
  SELECT (SELECT count(*) FROM to_inactive), (SELECT count(*) FROM to_active) INTO v_inactive, v_active;

  RETURN jsonb_build_object('set_inactive', v_inactive, 'set_active', v_active, 'ran_at', now());
END;
$$;

REVOKE EXECUTE ON FUNCTION public.recompute_member_activity() FROM PUBLIC, anon, authenticated;

SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'weekly-member-activity';
SELECT cron.schedule('weekly-member-activity', '0 23 * * 0', $$SELECT public.recompute_member_activity();$$);

SELECT public.recompute_member_activity();