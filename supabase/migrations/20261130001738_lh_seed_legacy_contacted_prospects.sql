-- PROPOSED seed (not in supabase/migrations on purpose). Lead Hunter Phase 1.
-- The 6 businesses from Lead Hunter docs/old-contacted-leads.csv, recorded as ALREADY CONTACTED so they are never
-- listed as new again. They are NOT Do-Not-Contact: nothing here touches do_not_contact.
-- No website is stored (the CSV has none) and no domain is inferred from a business name.
-- Idempotent: source_ref is the CSV row number, and the activity is added only when the prospect has none.
-- Run as the database owner, only on a test database first.

begin;

insert into public.prospects (source, source_ref, business_name, city, phone, email, website, status)
values
  ('legacy_csv', '1', 'Flavours Street Cafe', 'Pune', '9764753355', null, null, 'previously_contacted'),
  ('legacy_csv', '2', 'Kumar Pacific mall', 'Pune', '2067256888', 'info@kumarpacificmall.com', null, 'previously_contacted'),
  ('legacy_csv', '3', 'Punebestdentist.com, Dental Clinic, Kharadi', 'Pune', '9876549110', null, null, 'previously_contacted'),
  ('legacy_csv', '4', 'Rajasthali Indian Souvenirs Art & Crafts', 'Pune', '9822318015', null, null, 'previously_contacted'),
  ('legacy_csv', '5', 'Silkyworld Antiques Store', 'Pune', '9860834454', null, null, 'previously_contacted'),
  ('legacy_csv', '6', 'Teeth', 'Pune', '7770015999', 'teethbythukral@gmail.com', null, 'previously_contacted')
on conflict (source, source_ref) where source_ref is not null do nothing;

insert into public.prospect_activities (prospect_id, kind, channel, note)
select p.id, 'legacy_contacted', v.channel, 'Imported from old-contacted-leads.csv'
  from (values
  ('1', 'whatsapp'),
  ('2', 'email'),
  ('3', 'whatsapp'),
  ('4', 'whatsapp'),
  ('5', 'whatsapp'),
  ('6', 'email')
  ) as v(ref, channel)
  join public.prospects p on p.source = 'legacy_csv' and p.source_ref = v.ref
 where not exists (
   select 1 from public.prospect_activities a where a.prospect_id = p.id and a.kind = 'legacy_contacted');

commit;
