create or replace function public.guard_friendship_change()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if exists (
      select 1 from public.friendships
      where status in ('pending', 'accepted')
        and ((requester_id = new.requester_id and addressee_id = new.addressee_id)
          or (requester_id = new.addressee_id and addressee_id = new.requester_id))
    ) then
      raise exception 'A friendship request or connection already exists.';
    end if;
    return new;
  end if;
  if new.id <> old.id or new.requester_id <> old.requester_id
     or new.addressee_id <> old.addressee_id or new.created_at <> old.created_at then
    raise exception 'Friendship identity and participants cannot be changed.';
  end if;
  if old.status <> 'pending' or new.status not in ('accepted', 'declined')
     or auth.uid() is distinct from old.addressee_id then
    raise exception 'Only the recipient can accept or decline a pending request.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists friendships_guard_change on public.friendships;
create trigger friendships_guard_change before insert or update on public.friendships
for each row execute procedure public.guard_friendship_change();

drop policy if exists "Recipients respond to requests" on public.friendships;
drop policy if exists "Recipients respond to pending requests" on public.friendships;
drop policy if exists "Requesters cancel requests" on public.friendships;
drop policy if exists "Participants remove friendships" on public.friendships;
create policy "Recipients respond to pending requests" on public.friendships for update to authenticated
using (addressee_id = auth.uid() and status = 'pending')
with check (addressee_id = auth.uid() and status in ('accepted', 'declined'));
create policy "Participants remove friendships" on public.friendships for delete to authenticated
using ((requester_id = auth.uid() and status in ('pending', 'declined'))
  or (status = 'accepted' and (requester_id = auth.uid() or addressee_id = auth.uid())));

create or replace function public.guard_message_read_update()
returns trigger language plpgsql set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.read_at is not null then
      raise exception 'New messages cannot be marked read.';
    end if;
    new.created_at := now();
    return new;
  end if;
  if new.id <> old.id or new.conversation_id <> old.conversation_id
     or new.sender_id <> old.sender_id or new.content <> old.content
     or new.created_at <> old.created_at then
    raise exception 'Messages cannot be edited.';
  end if;
  new.read_at := coalesce(old.read_at, now());
  return new;
end;
$$;
drop trigger if exists messages_guard_read_update on public.messages;
create trigger messages_guard_read_update before insert or update on public.messages
for each row execute procedure public.guard_message_read_update();
drop policy if exists "Recipients mark incoming messages read" on public.messages;
create policy "Recipients mark incoming messages read" on public.messages for update to authenticated
using (sender_id <> auth.uid() and read_at is null and public.is_conversation_member(conversation_id))
with check (sender_id <> auth.uid() and read_at is not null and public.is_conversation_member(conversation_id));
revoke update on public.messages from authenticated;
grant update (read_at) on public.messages to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 5242880, array['image/jpeg','image/png','image/webp']),
       ('posts', 'posts', false, 5242880, array['image/jpeg','image/png','image/webp']),
       ('stories', 'stories', false, 5242880, array['image/jpeg','image/png','image/webp']),
       ('covers', 'covers', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Visible post media is readable" on storage.objects;
drop policy if exists "Visible story media is readable" on storage.objects;
drop policy if exists "Visible profile images are readable" on storage.objects;
drop policy if exists "Users upload their own post media" on storage.objects;
drop policy if exists "Users update their own post media" on storage.objects;
drop policy if exists "Users delete their own post media" on storage.objects;
drop policy if exists "Users upload their own story media" on storage.objects;
drop policy if exists "Users update their own story media" on storage.objects;
drop policy if exists "Users delete their own story media" on storage.objects;
drop policy if exists "Users upload own profile images" on storage.objects;
drop policy if exists "Users update own profile images" on storage.objects;
drop policy if exists "Users delete own profile images" on storage.objects;
create policy "Visible post media is readable" on storage.objects for select to authenticated
using (bucket_id in ('posts', 'post-media') and public.can_view_profile(((storage.foldername(name))[1])::uuid));
create policy "Visible story media is readable" on storage.objects for select to authenticated
using (bucket_id in ('stories', 'story-media') and public.can_view_profile(((storage.foldername(name))[1])::uuid));
create policy "Visible profile images are readable" on storage.objects for select to authenticated
using (bucket_id in ('avatars', 'covers') and public.can_view_profile(((storage.foldername(name))[1])::uuid));
create policy "Users upload their own post media" on storage.objects for insert to authenticated
with check (bucket_id in ('posts', 'post-media') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users update their own post media" on storage.objects for update to authenticated
using (bucket_id in ('posts', 'post-media') and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id in ('posts', 'post-media') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users delete their own post media" on storage.objects for delete to authenticated
using (bucket_id in ('posts', 'post-media') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users upload their own story media" on storage.objects for insert to authenticated
with check (bucket_id in ('stories', 'story-media') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users update their own story media" on storage.objects for update to authenticated
using (bucket_id in ('stories', 'story-media') and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id in ('stories', 'story-media') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users delete their own story media" on storage.objects for delete to authenticated
using (bucket_id in ('stories', 'story-media') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users upload own profile images" on storage.objects for insert to authenticated
with check (bucket_id in ('avatars', 'covers') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users update own profile images" on storage.objects for update to authenticated
using (bucket_id in ('avatars', 'covers') and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id in ('avatars', 'covers') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users delete own profile images" on storage.objects for delete to authenticated
using (bucket_id in ('avatars', 'covers') and (storage.foldername(name))[1] = auth.uid()::text);
