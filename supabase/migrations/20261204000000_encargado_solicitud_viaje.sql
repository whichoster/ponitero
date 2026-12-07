alter table campo.trip_requests add column encargado_id uuid references auth.users(id) on delete set null;
