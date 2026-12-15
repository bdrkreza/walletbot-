-- A photo of the receipt, kept with its entry (a warranty, a return, a claim at the office).
-- The picture lives in a private storage bucket, in a folder named after its owner; the entry
-- remembers where. Only the owner can read, add or remove what is in their own folder.
alter table public.transactions add column if not exists receipt_path text check (char_length(receipt_path) <= 200);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 2097152, array['image/jpeg'])
on conflict (id) do nothing;

drop policy if exists "own receipt photos" on storage.objects;
create policy "own receipt photos" on storage.objects
  for all to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);
