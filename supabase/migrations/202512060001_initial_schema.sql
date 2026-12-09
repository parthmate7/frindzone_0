create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[A-Za-z0-9_]{3,30}$'),
  display_name text not null check (char_length(display_name) between 1 and 60),
  bio text not null default '' check (char_length(bio) <= 160),
  location text not null default '' check (char_length(location) <= 100),
  avatar_url text,
  cover_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.user_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  private_profile boolean not null default false,
  email_updates boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text not null default '' check (char_length(content) <= 1000),
  image_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (char_length(content) > 0 or image_url is not null)
);
create index if not exists posts_author_created_idx on public.posts(author_id, created_at desc);
create index if not exists posts_created_idx on public.posts(created_at desc);

create table if not exists public.likes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index if not exists likes_user_idx on public.likes(user_id);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists comments_post_created_idx on public.comments(post_id, created_at);

create table if not exists public.saves (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (requester_id <> addressee_id),
  unique (requester_id, addressee_id)
);
create index if not exists friendships_addressee_status_idx on public.friendships(addressee_id, status);
create index if not exists friendships_requester_status_idx on public.friendships(requester_id, status);

create table if not exists public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);

create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  image_url text not null,
  text text not null default '' check (char_length(text) <= 240),
  expires_at timestamptz not null default now() + interval '24 hours',
  created_at timestamptz not null default now()
);
create index if not exists stories_author_expiry_idx on public.stories(author_id, expires_at desc);

create table if not exists public.story_views (
  story_id uuid not null references public.stories(id) on delete cascade,
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (story_id, viewer_id)
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index if not exists conversation_members_user_idx on public.conversation_members(user_id);
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 4000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists messages_conversation_created_idx on public.messages(conversation_id, created_at);

create or replace function public.open_direct_conversation(other_user_id uuid)
returns uuid language plpgsql security definer set search_path = public
as $$
declare existing_id uuid;
declare new_id uuid;
begin
  if auth.uid() is null or other_user_id is null or other_user_id = auth.uid() then
    raise exception 'A valid signed-in recipient is required.';
  end if;
  select mine.conversation_id into existing_id
  from public.conversation_members mine
  join public.conversation_members theirs on theirs.conversation_id = mine.conversation_id
  where mine.user_id = auth.uid() and theirs.user_id = other_user_id
  group by mine.conversation_id
  having count(*) = 2
  limit 1;
  if existing_id is not null then return existing_id; end if;
  insert into public.conversations default values returning id into new_id;
  insert into public.conversation_members (conversation_id, user_id)
  values (new_id, auth.uid()), (new_id, other_user_id);
  return new_id;
end;
$$;

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  kind text not null check (kind in ('like', 'comment', 'friend_request', 'friend_accepted', 'follow', 'message')),
  post_id uuid references public.posts(id) on delete cascade,
  friendship_id uuid references public.friendships(id) on delete cascade,
  message_id uuid references public.messages(id) on delete cascade,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_recipient_created_idx on public.notifications(recipient_id, created_at desc);

create or replace function public.can_view_profile(target_profile uuid)
returns boolean language plpgsql stable security definer set search_path = public
as $$
declare is_private boolean;
begin
  if auth.uid() is null then return false; end if;
  if target_profile = auth.uid() then return true; end if;
  select private_profile into is_private from public.user_settings where user_id = target_profile;
  if not coalesce(is_private, false) then return true; end if;
  return exists (
    select 1 from public.friendships
    where status = 'accepted'
      and ((requester_id = auth.uid() and addressee_id = target_profile)
        or (addressee_id = auth.uid() and requester_id = target_profile))
  );
end;
$$;

create or replace function public.notify_post_like()
returns trigger language plpgsql security definer set search_path = public
as $$
declare author uuid;
begin
  select author_id into author from public.posts where id = new.post_id;
  if author is not null and author <> new.user_id then
    insert into public.notifications (recipient_id, actor_id, kind, post_id)
    values (author, new.user_id, 'like', new.post_id);
  end if;
  return new;
end;
$$;
create or replace function public.notify_post_comment()
returns trigger language plpgsql security definer set search_path = public
as $$
declare author uuid;
begin
  select author_id into author from public.posts where id = new.post_id;
  if author is not null and author <> new.author_id then
    insert into public.notifications (recipient_id, actor_id, kind, post_id)
    values (author, new.author_id, 'comment', new.post_id);
  end if;
  return new;
end;
$$;
create or replace function public.notify_friendship()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    insert into public.notifications (recipient_id, actor_id, kind, friendship_id)
    values (new.addressee_id, new.requester_id, 'friend_request', new.id);
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'accepted' then
    insert into public.notifications (recipient_id, actor_id, kind, friendship_id)
    values (new.requester_id, new.addressee_id, 'friend_accepted', new.id);
  end if;
  return new;
end;
$$;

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
create or replace function public.notify_follow()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.notifications (recipient_id, actor_id, kind)
  values (new.following_id, new.follower_id, 'follow');
  return new;
end;
$$;
create or replace function public.notify_message()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.notifications (recipient_id, actor_id, kind, message_id)
  select user_id, new.sender_id, 'message', new.id
  from public.conversation_members
  where conversation_id = new.conversation_id and user_id <> new.sender_id;
  update public.conversations set updated_at = new.created_at where id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists likes_create_notification on public.likes;
create trigger likes_create_notification after insert on public.likes for each row execute procedure public.notify_post_like();
drop trigger if exists comments_create_notification on public.comments;
create trigger comments_create_notification after insert on public.comments for each row execute procedure public.notify_post_comment();
drop trigger if exists friendships_create_notification on public.friendships;
create trigger friendships_create_notification after insert or update of status on public.friendships for each row execute procedure public.notify_friendship();
drop trigger if exists follows_create_notification on public.follows;
create trigger follows_create_notification after insert on public.follows for each row execute procedure public.notify_follow();
drop trigger if exists messages_create_notification on public.messages;
create trigger messages_create_notification after insert on public.messages for each row execute procedure public.notify_message();

create or replace function public.is_conversation_member(target_conversation uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (
  select 1 from public.conversation_members
  where conversation_id = target_conversation and user_id = auth.uid()
) $$;

create or replace function public.create_profile_for_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
declare candidate text;
begin
  candidate := coalesce(nullif(new.raw_user_meta_data->>'username', ''), 'friend_' || substr(new.id::text, 1, 8));
  insert into public.profiles (id, username, display_name)
  values (new.id, candidate, coalesce(nullif(new.raw_user_meta_data->>'display_name', ''), 'New friend'))
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile after insert on auth.users
for each row execute procedure public.create_profile_for_new_user();

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public
as $$ begin new.updated_at = now(); return new; end $$;
drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at before update on public.profiles for each row execute procedure public.touch_updated_at();
drop trigger if exists posts_touch_updated_at on public.posts;
create trigger posts_touch_updated_at before update on public.posts for each row execute procedure public.touch_updated_at();

alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.posts enable row level security;
alter table public.likes enable row level security;
alter table public.comments enable row level security;
alter table public.saves enable row level security;
alter table public.friendships enable row level security;
alter table public.follows enable row level security;
alter table public.stories enable row level security;
alter table public.story_views enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;

create policy "Profiles are visible to signed-in users" on public.profiles for select to authenticated using (public.can_view_profile(id));
create policy "Users update their own profile" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "Users can create their profile" on public.profiles for insert to authenticated with check (id = auth.uid());
create policy "Users read own settings" on public.user_settings for select to authenticated using (user_id = auth.uid());
create policy "Users create own settings" on public.user_settings for insert to authenticated with check (user_id = auth.uid());
create policy "Users update own settings" on public.user_settings for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "Posts are visible to signed-in users" on public.posts for select to authenticated using (public.can_view_profile(author_id));
create policy "Users create their own posts" on public.posts for insert to authenticated with check (author_id = auth.uid());
create policy "Users update their own posts" on public.posts for update to authenticated using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy "Users delete their own posts" on public.posts for delete to authenticated using (author_id = auth.uid());

create policy "Likes are visible with their posts" on public.likes for select to authenticated
using (exists (select 1 from public.posts where id = post_id));
create policy "Users like visible posts" on public.likes for insert to authenticated
with check (user_id = auth.uid() and exists (select 1 from public.posts where id = post_id));
create policy "Users remove own likes" on public.likes for delete to authenticated using (user_id = auth.uid());
create policy "Comments are visible with their posts" on public.comments for select to authenticated
using (exists (select 1 from public.posts where id = post_id));
create policy "Users comment on visible posts" on public.comments for insert to authenticated
with check (author_id = auth.uid() and exists (select 1 from public.posts where id = post_id));
create policy "Users remove own comments" on public.comments for delete to authenticated using (author_id = auth.uid());
create policy "Users read own saves" on public.saves for select to authenticated using (user_id = auth.uid());
create policy "Users save own moments" on public.saves for insert to authenticated with check (user_id = auth.uid());
create policy "Users unsave own moments" on public.saves for delete to authenticated using (user_id = auth.uid());

create policy "Users read related friendships" on public.friendships for select to authenticated using (requester_id = auth.uid() or addressee_id = auth.uid());
create policy "Users send friend requests" on public.friendships for insert to authenticated with check (requester_id = auth.uid() and status = 'pending');
create policy "Recipients respond to pending requests" on public.friendships for update to authenticated using (addressee_id = auth.uid() and status = 'pending') with check (addressee_id = auth.uid() and status in ('accepted', 'declined'));
create policy "Participants remove friendships" on public.friendships for delete to authenticated
using ((requester_id = auth.uid() and status in ('pending', 'declined')) or (status = 'accepted' and (requester_id = auth.uid() or addressee_id = auth.uid())));

create policy "Follows are visible to signed-in users" on public.follows for select to authenticated using (true);
create policy "Users follow as themselves" on public.follows for insert to authenticated with check (follower_id = auth.uid());
create policy "Users unfollow as themselves" on public.follows for delete to authenticated using (follower_id = auth.uid());

create policy "Active stories are visible to signed-in users" on public.stories for select to authenticated using (expires_at > now() and public.can_view_profile(author_id));
create policy "Users publish their own stories" on public.stories for insert to authenticated with check (author_id = auth.uid());
create policy "Users delete their own stories" on public.stories for delete to authenticated using (author_id = auth.uid());
create policy "Users create own story views" on public.story_views for insert to authenticated with check (viewer_id = auth.uid());
create policy "Users read story views" on public.story_views for select to authenticated using (viewer_id = auth.uid() or exists (select 1 from public.stories where id = story_id and author_id = auth.uid()));

create policy "Members read conversations" on public.conversations for select to authenticated using (public.is_conversation_member(id));
create policy "Authenticated users create conversations" on public.conversations for insert to authenticated with check (auth.uid() is not null);
create policy "Members read conversation membership" on public.conversation_members for select to authenticated using (public.is_conversation_member(conversation_id));
create policy "Users add themselves to conversations" on public.conversation_members for insert to authenticated with check (user_id = auth.uid());
create policy "Members read messages" on public.messages for select to authenticated using (public.is_conversation_member(conversation_id));
create policy "Members send messages as themselves" on public.messages for insert to authenticated with check (sender_id = auth.uid() and public.is_conversation_member(conversation_id));
create policy "Recipients mark incoming messages read" on public.messages for update to authenticated
using (sender_id <> auth.uid() and read_at is null and public.is_conversation_member(conversation_id))
with check (sender_id <> auth.uid() and read_at is not null and public.is_conversation_member(conversation_id));
revoke update on public.messages from authenticated;
grant update (read_at) on public.messages to authenticated;
create policy "Users read own notifications" on public.notifications for select to authenticated using (recipient_id = auth.uid());
create policy "Users mark own notifications read" on public.notifications for update to authenticated using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
     ) then
    alter publication supabase_realtime add table public.messages;
  end if;
end;
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 5242880, array['image/jpeg','image/png','image/webp']),
       ('posts', 'posts', false, 5242880, array['image/jpeg','image/png','image/webp']),
       ('stories', 'stories', false, 5242880, array['image/jpeg','image/png','image/webp']),
       ('covers', 'covers', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "Visible post media is readable" on storage.objects for select to authenticated
using (bucket_id = 'posts' and public.can_view_profile(((storage.foldername(name))[1])::uuid));
create policy "Visible story media is readable" on storage.objects for select to authenticated
using (bucket_id = 'stories' and public.can_view_profile(((storage.foldername(name))[1])::uuid));
create policy "Visible profile images are readable" on storage.objects for select to authenticated
using (bucket_id in ('avatars', 'covers') and public.can_view_profile(((storage.foldername(name))[1])::uuid));
create policy "Users upload their own post media" on storage.objects for insert to authenticated with check (bucket_id = 'posts' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users update their own post media" on storage.objects for update to authenticated using (bucket_id = 'posts' and (storage.foldername(name))[1] = auth.uid()::text) with check (bucket_id = 'posts' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users delete their own post media" on storage.objects for delete to authenticated using (bucket_id = 'posts' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users upload their own story media" on storage.objects for insert to authenticated with check (bucket_id = 'stories' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users update their own story media" on storage.objects for update to authenticated using (bucket_id = 'stories' and (storage.foldername(name))[1] = auth.uid()::text) with check (bucket_id = 'stories' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users delete their own story media" on storage.objects for delete to authenticated using (bucket_id = 'stories' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users upload own profile images" on storage.objects for insert to authenticated
with check (bucket_id in ('avatars', 'covers') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users update own profile images" on storage.objects for update to authenticated
using (bucket_id in ('avatars', 'covers') and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id in ('avatars', 'covers') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users delete own profile images" on storage.objects for delete to authenticated
using (bucket_id in ('avatars', 'covers') and (storage.foldername(name))[1] = auth.uid()::text);
