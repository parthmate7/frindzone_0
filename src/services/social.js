import { isBackendConfigured, supabase } from '../lib/supabase'
const demo = () => { throw new Error('This action needs a connected FriendZone account. Configure Supabase to enable it.') }
const profileMediaUrl = async (bucket, path) => {
  if (!path) return null
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 604800)
  if (error) throw error
  return data.signedUrl
}
const signedMediaUrl = async (bucket, legacyBucket, path, expiresIn) => {
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, expiresIn)
  if (!error) return data.signedUrl
  if (!legacyBucket) throw error
  const legacy = await supabase.storage.from(legacyBucket).createSignedUrl(path, expiresIn)
  if (legacy.error) throw error
  return legacy.data.signedUrl
}
const personFromRow = async profile => profile ? ({
  ...profile,
  handle: profile.username,
  name: profile.display_name,
  color: 'lilac',
  emoji: '🌼',
  avatar_path: profile.avatar_url,
  cover_path: profile.cover_url,
  avatar_url: await profileMediaUrl('avatars', profile.avatar_url),
  cover_url: await profileMediaUrl('covers', profile.cover_url),
}) : null
const postFromRow = async post => {
  if (!post) return null
  let image_url = post.image_url
  if (image_url && isBackendConfigured) {
    image_url = await signedMediaUrl('posts', 'post-media', image_url, 604800)
  }
  return {
    ...post,
    image_url,
    user: await personFromRow(post.profiles),
    time: new Date(post.created_at).toLocaleString(),
    likes: post.likes?.[0]?.count || 0,
    comments: post.comments?.[0]?.count || 0,
  }
}

export const social = {
  async getSession() {
    if (!isBackendConfigured) return null
    const { data, error } = await supabase.auth.getSession()
    if (error) throw error
    return data.session
  },
  onAuthStateChange(callback) {
    if (!isBackendConfigured) return () => {}
    const { data } = supabase.auth.onAuthStateChange((_event, session) => callback(session))
    return () => data.subscription.unsubscribe()
  },
  async updateProfile(changes, media = {}) {
    if (!isBackendConfigured) return demo()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('Please sign in before editing your profile.')
    const updates = { ...changes }
    for (const [field, file] of Object.entries(media)) {
      if (!['avatar_url', 'cover_url'].includes(field)) throw new Error('Choose a valid profile image type.')
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Choose a JPG, PNG, or WebP image.')
      if (file.size > 5 * 1024 * 1024) throw new Error('Profile images need to be smaller than 5 MB.')
      const path = `${user.id}/${(Math.random().toString(36).slice(2)+Date.now().toString(36))}-${file.name.replace(/[^\w.-]/g, '_')}`
      const bucket = field === 'avatar_url' ? 'avatars' : 'covers'
      const { error: uploadError } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type })
      if (uploadError) throw uploadError
      updates[field] = path
    }
    const { error } = await supabase.from('profiles').update(updates).eq('id', user.id)
    if (error) throw error
  },
  async getSettings() {
    if (!isBackendConfigured) return { private_profile: false, email_updates: true }
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('Please sign in to load settings.')
    const { data, error } = await supabase.from('user_settings').select('private_profile,email_updates').eq('user_id', user.id).maybeSingle()
    if (error) throw error
    return data || { private_profile: false, email_updates: true }
  },
  async updateSettings(changes) {
    if (!isBackendConfigured) return demo()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('Please sign in to change settings.')
    const { error } = await supabase.from('user_settings').upsert({ user_id: user.id, ...changes }, { onConflict: 'user_id' })
    if (error) throw error
  },
  async getPosts(followingOnly = false) {
    if (!isBackendConfigured) return []
    let request = supabase.from('posts').select('*, profiles(*), likes(count), comments(count)').order('created_at', { ascending: false })
    if (followingOnly) {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return []
      const { data: follows, error: followsError } = await supabase.from('follows').select('following_id').eq('follower_id', user.id)
      if (followsError) throw followsError
      const ids = [...new Set([user.id, ...(follows || []).map(row => row.following_id)])]
      request = request.in('author_id', ids)
    }
    const { data, error } = await request
    if (error) throw error
    return Promise.all(data.map(postFromRow))
  },
  async getProfile(handle) {
    if (!isBackendConfigured) return null
    const { data, error } = await supabase.from('profiles').select('*').eq('username', handle).single()
    if (error) throw error
    return personFromRow(data)
  },
  async getProfileById(id) {
    if (!isBackendConfigured) return null
    const { data, error } = await supabase.from('profiles').select('*').eq('id', id).single()
    if (error) throw error
    return personFromRow(data)
  },
  async getProfileStats(profileId) {
    if (!isBackendConfigured) return null
    const [posts, friends, followers, following] = await Promise.all([
      supabase.from('posts').select('id', { count: 'exact', head: true }).eq('author_id', profileId),
      supabase.from('friendships').select('id', { count: 'exact', head: true }).eq('status', 'accepted').or(`requester_id.eq.${profileId},addressee_id.eq.${profileId}`),
      supabase.from('follows').select('follower_id', { count: 'exact', head: true }).eq('following_id', profileId),
      supabase.from('follows').select('following_id', { count: 'exact', head: true }).eq('follower_id', profileId),
    ])
    for (const result of [posts, friends, followers, following]) if (result.error) throw result.error
    return { posts: posts.count || 0, friends: friends.count || 0, followers: followers.count || 0, following: following.count || 0 }
  },
  async getFollowingState(targetId) {
    if (!isBackendConfigured) return false
    const { data: { user } } = await supabase.auth.getUser()
    if (!user || user.id === targetId) return false
    const { data, error } = await supabase.from('follows').select('following_id')
      .eq('follower_id', user.id).eq('following_id', targetId).maybeSingle()
    if (error) throw error
    return Boolean(data)
  },
  async searchProfiles(query = '') {
    if (!isBackendConfigured) {
      return []
    }
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return []
    const { data, error } = await supabase.from('profiles').select('*').neq('id', user.id).limit(50)
    if (error) throw error
    const lowered = query.toLowerCase()
    return Promise.all(data.filter(profile => `${profile.display_name} ${profile.username} ${profile.bio}`.toLowerCase().includes(lowered)).map(personFromRow))
  },
  async createPost({ content, image }) {
    if (!isBackendConfigured) return demo()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('Please sign in before sharing a post.')
    let image_url = null
    if (image) {
      const path = `${user.id}/${(Math.random().toString(36).slice(2)+Date.now().toString(36))}-${image.name}`
      const { error: uploadError } = await supabase.storage.from('posts').upload(path, image)
      if (uploadError) throw uploadError
      image_url = path
    }
    const { data, error } = await supabase.from('posts').insert({ author_id: user.id, content, image_url })
      .select('*, profiles(*), likes(count), comments(count)').single()
    if (error) throw error
    return postFromRow(data)
  },
  async deletePost(postId) {
    if (!isBackendConfigured) return
    const { error } = await supabase.from('posts').delete().eq('id', postId)
    if (error) throw error
  },
  async toggleLike(postId, liked) {
    if (!isBackendConfigured) return demo()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('Please sign in to like a post.')
    const request = liked
      ? supabase.from('likes').delete().match({ post_id: postId, user_id: user.id })
      : supabase.from('likes').insert({ post_id: postId, user_id: user.id })
    const { error } = await request
    if (error) throw error
  },
  async addComment(postId, content) {
    if (!isBackendConfigured) return demo()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('Please sign in to comment.')
    const { error } = await supabase.from('comments').insert({ post_id: postId, author_id: user.id, content })
    if (error) throw error
  },
  async getComments(postId) {
    if (!isBackendConfigured) return []
    const { data, error } = await supabase.from('comments')
      .select('*, author:profiles!comments_author_id_fkey(*)')
      .eq('post_id', postId).order('created_at', { ascending: true })
    if (error) throw error
    return Promise.all(data.map(async comment => ({ ...comment, author: await personFromRow(comment.author) })))
  },
  async toggleSave(postId, saved) {
    if (!isBackendConfigured) return demo()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('Please sign in to save a moment.')
    const request = saved
      ? supabase.from('saves').delete().match({ post_id: postId, user_id: user.id })
      : supabase.from('saves').insert({ post_id: postId, user_id: user.id })
    const { error } = await request
    if (error) throw error
  },
  async sendFriendRequest(targetId) {
    if (!isBackendConfigured) return demo()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('Please sign in to connect with friends.')
    const { error } = await supabase.from('friendships').insert({ requester_id: user.id, addressee_id: targetId })
    if (error) throw error
  },
  async getFriendshipState(targetId) {
    if (!isBackendConfigured) return null
    const { data: { user } } = await supabase.auth.getUser()
    if (!user || !targetId || user.id === targetId) return null
    const [outgoing, incoming] = await Promise.all([
      supabase.from('friendships').select('id,requester_id,addressee_id,status')
        .eq('requester_id', user.id).eq('addressee_id', targetId).maybeSingle(),
      supabase.from('friendships').select('id,requester_id,addressee_id,status')
        .eq('requester_id', targetId).eq('addressee_id', user.id).maybeSingle(),
    ])
    if (outgoing.error) throw outgoing.error
    if (incoming.error) throw incoming.error
    const friendship = outgoing.data || incoming.data
    if (!friendship) return null
    return { ...friendship, direction: friendship.requester_id === user.id ? 'outgoing' : 'incoming' }
  },
  async cancelFriendRequest(requestId) {
    if (!isBackendConfigured) return demo()
    const { error } = await supabase.from('friendships').delete().eq('id', requestId)
    if (error) throw error
  },
  async removeFriendship(friendshipId) {
    if (!isBackendConfigured) return demo()
    const { error } = await supabase.from('friendships').delete().eq('id', friendshipId)
    if (error) throw error
  },
  async respondToFriendRequest(requestId, status) {
    if (!isBackendConfigured) return demo()
    if (!['accepted', 'declined'].includes(status)) throw new Error('Choose a valid response.')
    const { error } = await supabase.from('friendships').update({ status }).eq('id', requestId)
    if (error) throw error
  },
  async getFriends() {
    if (!isBackendConfigured) return []
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return []
    const { data, error } = await supabase.from('friendships')
      .select('*, requester:profiles!friendships_requester_id_fkey(*), addressee:profiles!friendships_addressee_id_fkey(*)')
      .eq('status', 'accepted').or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`)
    if (error) throw error
    return Promise.all(data.map(async row => ({ friendshipId: row.id, ...await personFromRow(row.requester_id === user.id ? row.addressee : row.requester) })))
  },
  async getFriendRequests() {
    if (!isBackendConfigured) return []
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return []
    const { data, error } = await supabase.from('friendships')
      .select('id, requester:profiles!friendships_requester_id_fkey(*)')
      .eq('addressee_id', user.id).eq('status', 'pending').order('created_at', { ascending: false })
    if (error) throw error
    return Promise.all(data.map(async row => ({ friendshipId: row.id, ...await personFromRow(row.requester) })))
  },
  async getFollowing() {
    if (!isBackendConfigured) return []
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return []
    const { data, error } = await supabase.from('follows').select('following:profiles!follows_following_id_fkey(*)').eq('follower_id', user.id)
    if (error) throw error
    return (await Promise.all(data.map(row => personFromRow(row.following)))).filter(Boolean)
  },
  async setFollowing(targetId, following) {
    if (!isBackendConfigured) return demo()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('Please sign in to follow someone.')
    const request = following
      ? supabase.from('follows').delete().match({ follower_id: user.id, following_id: targetId })
      : supabase.from('follows').insert({ follower_id: user.id, following_id: targetId })
    const { error } = await request
    if (error) throw error
  },
  async openConversation(otherUserId) {
    if (!isBackendConfigured) return demo()
    const { data, error } = await supabase.rpc('open_direct_conversation', { other_user_id: otherUserId })
    if (error) throw error
    return data
  },
  async watchMessages(conversationId, callback) {
    if (!isBackendConfigured) return () => {}
    const channel = supabase.channel(`messages:${conversationId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` }, callback)
      .subscribe()
    return () => supabase.removeChannel(channel)
  },
  async watchAllMessages(callback) {
    if (!isBackendConfigured) return () => {}
    const channel = supabase.channel('conversation-message-updates')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, callback)
      .subscribe()
    return () => supabase.removeChannel(channel)
  },
  async createStory({ image, text }) {
    if (!isBackendConfigured) return demo()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('Please sign in to share a story.')
    const path = `${user.id}/${(Math.random().toString(36).slice(2)+Date.now().toString(36))}-${image.name}`
    const { error: uploadError } = await supabase.storage.from('stories').upload(path, image)
    if (uploadError) throw uploadError
    const image_url = path
    const { data, error } = await supabase.from('stories').insert({ author_id: user.id, image_url, text })
      .select('*, author:profiles!stories_author_id_fkey(*)').single()
    if (error) throw error
    const signedUrl = await signedMediaUrl('stories', 'story-media', path, 86400)
    return { ...data, image_url: signedUrl, person: await personFromRow(data.author) }
  },
  async getStories() {
    if (!isBackendConfigured) return []
    const { data, error } = await supabase.from('stories').select('*, author:profiles!stories_author_id_fkey(*)').gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false })
    if (error) throw error
    return Promise.all(data.map(async story => {
      const signedUrl = await signedMediaUrl('stories', 'story-media', story.image_url, 86400)
      return { ...story, image_url: signedUrl, person: await personFromRow(story.author) }
    }))
  },
  async viewStory(storyId) {
    if (!isBackendConfigured) return demo()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('Please sign in to view stories.')
    const { error } = await supabase.from('story_views').upsert({ story_id: storyId, viewer_id: user.id }, { onConflict: 'story_id,viewer_id' })
    if (error) throw error
  },
  async getNotifications() {
    if (!isBackendConfigured) return []
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return []
    const { data, error } = await supabase.from('notifications').select('*, actor:profiles!notifications_actor_id_fkey(*)').eq('recipient_id', user.id).order('created_at', { ascending: false })
    if (error) throw error
    return Promise.all(data.map(async item => ({ ...item, actor: await personFromRow(item.actor) })))
  },
  async getSavedPosts() {
    if (!isBackendConfigured) return []
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return []
    const { data, error } = await supabase.from('saves').select('post:posts(*, profiles(*), likes(count), comments(count))').eq('user_id', user.id).order('created_at', { ascending: false })
    if (error) throw error
    return (await Promise.all(data.map(row => postFromRow(row.post)))).filter(Boolean)
  },
  async markNotificationsRead() {
    if (!isBackendConfigured) return demo()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('Please sign in to manage notifications.')
    const { error } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('recipient_id', user.id).is('read_at', null)
    if (error) throw error
  },
  async getConversations() {
    if (!isBackendConfigured) return []
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return []
    const { data, error } = await supabase.from('conversation_members').select('conversation:conversations(id,updated_at,conversation_members(user_id,profile:profiles(*)))').eq('user_id', user.id)
    if (error) throw error
    return Promise.all(data.map(async row => {
      const conversation = row.conversation
      const peer = conversation?.conversation_members?.find(member => member.user_id !== user.id)?.profile
      const [lastMessage, unread] = await Promise.all([
        supabase.from('messages').select('content,created_at').eq('conversation_id', conversation.id).order('created_at', { ascending: false }).limit(1).maybeSingle(),
        supabase.from('messages').select('id', { count: 'exact', head: true }).eq('conversation_id', conversation.id).neq('sender_id', user.id).is('read_at', null),
      ])
      if (lastMessage.error) throw lastMessage.error
      if (unread.error) throw unread.error
      return {
        ...conversation,
        peer: await personFromRow(peer),
        preview: lastMessage.data?.content || '',
        unread_count: unread.count || 0,
      }
    }))
  },
  async markConversationRead(conversationId) {
    if (!isBackendConfigured) return
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('Please sign in to mark messages read.')
    const { error } = await supabase.from('messages').update({ read_at: new Date().toISOString() })
      .eq('conversation_id', conversationId).neq('sender_id', user.id).is('read_at', null)
    if (error) throw error
  },
  async getMessages(conversationId) {
    if (!isBackendConfigured) return []
    const { data, error } = await supabase.from('messages').select('id,sender_id,read_at').eq('conversation_id', conversationId)
    if (error) throw error
    const { data: { user } } = await supabase.auth.getUser()
    if (user && data.some(message => message.sender_id !== user.id && !message.read_at)) await this.markConversationRead(conversationId)
    const { data: messages, error: messagesError } = await supabase.from('messages')
      .select('*, sender:profiles(*)').eq('conversation_id', conversationId).order('created_at')
    if (messagesError) throw messagesError
    return Promise.all(messages.map(async message => ({ ...message, sender: await personFromRow(message.sender) })))
  },
  async sendMessage(conversationId, content) {
    if (!isBackendConfigured) return demo()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('Please sign in to send a message.')
    const { error } = await supabase.from('messages').insert({ conversation_id: conversationId, sender_id: user.id, content })
    if (error) throw error
  },
  async signUp({ email, password, username, displayName }) {
    if (!isBackendConfigured) return demo()
    const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { username, display_name: displayName } } })
    if (error) throw error
    return data
  },
  async signIn({ email, password }) {
    if (!isBackendConfigured) return demo()
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
    return data
  },
  async resetPassword(email) {
    if (!isBackendConfigured) return demo()
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/reset-password` })
    if (error) throw error
  },
  async updatePassword(password) {
    if (!isBackendConfigured) return demo()
    const { error } = await supabase.auth.updateUser({ password })
    if (error) throw error
  },
  async signOut() {
    if (!isBackendConfigured) return
    const { error } = await supabase.auth.signOut()
    if (error) throw error
  },
}
