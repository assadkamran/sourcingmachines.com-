-- Features are plain text, one per line. Specifications can carry a section name:
-- [{"section": "Optics", "label": "Camera", "value": "12 MP"}]. Old rows stay valid.

alter table public.listings
  add column features text not null default '' check (char_length(features) <= 10000);

grant insert (features), update (features) on public.listings to authenticated;

create or replace function private.valid_specifications(specs jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(specs) <> 'array' then false else
    jsonb_array_length(specs) <= 200 and not exists (
      select 1 from jsonb_array_elements(specs) as item
      where jsonb_typeof(item) <> 'object'
        or jsonb_typeof(item -> 'label') is distinct from 'string'
        or jsonb_typeof(item -> 'value') is distinct from 'string'
        or char_length(item ->> 'label') not between 1 and 120
        or char_length(item ->> 'value') not between 1 and 500
        or (item ? 'section' and (
          jsonb_typeof(item -> 'section') is distinct from 'string'
          or char_length(item ->> 'section') not between 1 and 120))
    ) end;
$$;
