# FriendZone

A responsive React + Vite social app. Without Supabase credentials, it runs in preview mode with optional browser-local signup and login. Local accounts stay on that browser and device; sample people, posts, and social activity are not synced or saved.

## Run locally

1. Install Node.js 20+ and npm.
2. In this directory, run `npm install`.
3. Run `npm run dev`, then open the local URL printed by Vite.
4. To create a production build, run `npm run build`.

## Connect Supabase

1. Create a Supabase project.
2. For a new project, run `supabase/migrations/202512060001_initial_schema.sql`, then `supabase/migrations/202512060002_storage_friendship_message_updates.sql` in the Supabase SQL Editor. For a project where the original initial schema was already applied, run only `202512060002_storage_friendship_message_updates.sql`. The migrations create the private `avatars`, `posts`, `stories`, and `covers` buckets and update friendship/message policies.
3. In **Project Settings → API**, copy the project URL and the **publishable/anon key**. Never use a `service_role` key in this frontend.
4. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
5. Restart Vite. Add your local and deployed URLs to Supabase **Authentication → URL Configuration** (site URL and redirect URLs).
6. Deploy the production build (`npm run build`, output folder `dist`) to a static host. Set the same two public Vite variables in the host's build environment and configure its SPA fallback to `index.html`.

The migration creates the social tables, indexes, constraints, row-level security policies, and four private image buckets. Review and test policies in a staging project before launching to real users. Without Supabase credentials, local signup and login work on the current browser/device, while the app uses sample people and posts and keeps social interactions in memory only. Local accounts are not cloud accounts, do not sync across devices, and can be lost when browser site data is cleared. Passwords are stored locally as salted PBKDF2 hashes; this local mode is for preview use, not production authentication. With credentials configured, auth, profiles, posts, likes, comments, saves, friendship requests (including cancellation, recipient responses, and friend removal), following, stories, notifications, and direct messages use Supabase. Message inserts and read-state updates are subscribed to through Supabase Realtime; unread counts are loaded from the database, and a sent message is marked “Seen” only after the recipient opens that conversation.

Profile avatars and cover photos can be selected, previewed, validated (JPG, PNG, or WebP; up to 5 MB), uploaded, and saved to the signed-in user’s profile. Post and story images use the same formats and size limit. Existing projects that still have objects in the former `post-media` or `story-media` buckets can read those media through a compatibility fallback; new uploads use `posts` and `stories`. No server secret belongs in `.env.local` or frontend code.

The app has not been verified against a live Supabase project in this repository. A project URL/key, migration execution, Auth URL configuration, and policy testing are required before connected persistence or realtime behavior is available.

## Included routes

Landing, sign-in/up and password reset, feed, explore/search, profiles and edit profile, friends/requests/following, notifications, messages, post composer, saved posts, settings, privacy, terms, and not-found.
