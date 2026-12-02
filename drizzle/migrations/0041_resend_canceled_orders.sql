WITH r AS (
  UPDATE public.orders SET provider_order_id = NULL, provider_status = '', status = 'pending', retry_count = 1,
    provider_error = '', api_error = '', remains = NULL
  WHERE status = 'rejected' AND provider_status = 'Canceled' AND created_at > '2026-11-30'::timestamptz
  RETURNING id
)
INSERT INTO public.sync_jobs(kind, payload) SELECT 'submit_order', jsonb_build_object('order_id', id) FROM r;