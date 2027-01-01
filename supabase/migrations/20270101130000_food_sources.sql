-- Foods are now also added by scanning a packet and by logging a meal, not only typed in from a label.

alter table public.foods
  -- 'label' was typed in or checked by the person, 'scan' is from Open Food Facts, 'meal' is an estimate from a logged meal.
  add column source text not null default 'label' check (source in ('label', 'scan', 'meal')),
  add column barcode text check (char_length(barcode) between 8 and 14),
  -- The person's own words for it, so it's still recognised when its name is different.
  add column said text check (char_length(said) between 1 and 100);
