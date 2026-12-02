insert into locations (slug, name, lat, lon) values
  ('roma',    'Roma',    41.8933, 12.4829),
  ('milano',  'Milano',  45.4642,  9.1900),
  ('napoli',  'Napoli',  40.8518, 14.2681),
  ('torino',  'Torino',  45.0703,  7.6869),
  ('palermo', 'Palermo', 38.1157, 13.3615),
  ('bologna', 'Bologna', 44.4949, 11.3426),
  ('firenze', 'Firenze', 43.7696, 11.2558),
  ('bari',    'Bari',    41.1171, 16.8719)
on conflict (slug) do update
  set name = excluded.name, lat = excluded.lat, lon = excluded.lon;
