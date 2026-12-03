REVOKE ALL ON public.bets, public.bet_eventos, public.bet_auditoria FROM anon, authenticated;
GRANT SELECT ON public.bets, public.bet_eventos, public.bet_auditoria TO authenticated;
GRANT ALL ON public.bets, public.bet_eventos, public.bet_auditoria TO service_role;