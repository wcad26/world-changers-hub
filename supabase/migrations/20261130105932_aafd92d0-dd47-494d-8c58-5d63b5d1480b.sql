CREATE OR REPLACE FUNCTION public.recompute_member_activity()
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_inactive int := 0; v_active int := 0; v_new int := 0;
BEGIN
  WITH ranked AS (
    SELECT ae.id, ae.region_id, ae.event_date,
           row_number() OVER (PARTITION BY ae.region_id ORDER BY ae.event_date DESC, ae.created_at DESC) AS rn
    FROM attendance_events ae
    WHERE ae.region_id IS NOT NULL AND ae.dcg_id IS NULL AND ae.event_date <= current_date
  ),
  last3 AS (SELECT * FROM ranked WHERE rn <= 3),
  totals AS (
    SELECT ar.member_id, count(DISTINCT r.id) AS total_present
    FROM attendance_records ar JOIN ranked r ON r.id = ar.event_id
    WHERE ar.is_present = true GROUP BY ar.member_id
  ),
  stats AS (
    SELECT m.id AS member_id, m.status::text AS status,
      COALESCE(t.total_present, 0) AS total_present,
      count(l.id) FILTER (WHERE l.event_date >= COALESCE(m.join_date, m.created_at::date)) AS eligible3,
      count(l.id) FILTER (WHERE l.event_date >= COALESCE(m.join_date, m.created_at::date) AND ar.id IS NOT NULL) AS present3,
      count(l.id) FILTER (WHERE l.rn <= 2) AS events2,
      count(l.id) FILTER (WHERE l.rn <= 2 AND ar.id IS NOT NULL) AS present2
    FROM members m
    LEFT JOIN last3 l ON l.region_id = m.region_id
    LEFT JOIN attendance_records ar ON ar.event_id = l.id AND ar.member_id = m.id AND ar.is_present = true
    LEFT JOIN totals t ON t.member_id = m.id
    WHERE COALESCE(m.status::text, 'new') <> 'transferred'
    GROUP BY m.id, m.status, t.total_present
  ),
  decided AS (
    SELECT member_id, status,
      CASE
        WHEN eligible3 = 3 AND present3 = 0 THEN 'inactive'
        WHEN events2 = 2 AND present2 = 2 AND total_present >= 2 THEN 'active'
        WHEN total_present <= 1 THEN 'new'
        WHEN COALESCE(status,'new') = 'new' THEN CASE WHEN present3 > 0 THEN 'active' ELSE 'inactive' END
        ELSE status
      END AS target
    FROM stats
  ),
  upd AS (
    UPDATE members m SET status = d.target::member_status, updated_at = now()
    FROM decided d
    WHERE m.id = d.member_id AND d.target IS NOT NULL AND m.status::text IS DISTINCT FROM d.target
    RETURNING d.target
  )
  SELECT count(*) FILTER (WHERE target='inactive'), count(*) FILTER (WHERE target='active'), count(*) FILTER (WHERE target='new')
  INTO v_inactive, v_active, v_new FROM upd;
  RETURN jsonb_build_object('set_inactive', v_inactive, 'set_active', v_active, 'set_new', v_new, 'ran_at', now());
END;
$function$;

CREATE OR REPLACE FUNCTION public.run_member_activity_now()
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT (public.is_super_admin_user(auth.uid()) OR public.has_role(auth.uid(), 'super_admin') OR public.has_role(auth.uid(), 'regional_admin')) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  RETURN public.recompute_member_activity();
END;
$$;
REVOKE EXECUTE ON FUNCTION public.run_member_activity_now() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.run_member_activity_now() TO authenticated;